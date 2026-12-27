import * as THREE from 'three';

/**
 * Real-time multiplayer subsystem (`net`):
 * - Connects via WebSocket (`/ow-mp` hosted inside Vite dev or `server/ws-relay.mjs`),
 *   with automatic `BroadcastChannel` fallback for offline multi-tab play.
 * - Tracks server browser rooms, RTT ping (`pingMs`), text/quick chat, 3D world pings,
 *   party invites, and renders live 3D remote player avatars in the arena.
 */
export class NetworkSystem {
  static id = 'net';
  static deps = ['world', 'ai', 'weapons', 'player', 'ui'];

  constructor() {
    this.ws = null;
    this.bc = null;
    this.transport = 'offline';
    this.connected = false;
    this.clientId = `loc_${Math.random().toString(36).slice(2, 7)}`;
    this.pingMs = 12;
    this.rooms = [
      { id: 'pub-na-market', name: 'NA-EAST // KARKH TDM', region: 'NA-EAST', map: 'market', mode: 'tdm', players: 3, maxPlayers: 16, private: false, dedicated: true },
      { id: 'pub-eu-shipment', name: 'EU-WEST // CARGO 24/7', region: 'EU-WEST', map: 'shipment', mode: 'domination', players: 5, maxPlayers: 12, private: false, dedicated: true },
      { id: 'pub-me-rust', name: 'ME-CENTRAL // RUST BR', region: 'ME-CENTRAL', map: 'rust', mode: 'br', players: 7, maxPlayers: 20, private: false, dedicated: true },
      { id: 'pub-ap-killhouse', name: 'APAC // SHOOTHOUSE PRO', region: 'APAC', map: 'shoothouse', mode: 'tdm', players: 4, maxPlayers: 12, private: false, dedicated: true },
    ];
    this.room = null;
    this.peers = new Map();
    this.chat = [];
    this.worldPings = [];
    this._listeners = new Set();
    this._sendAccum = 0;
    this._pingAccum = 0;
    this._lastPingSent = 0;
    this._bcTimer = 0;
    this._avatarProto = null;
  }

  init(ctx) {
    this.ctx = ctx;
    this.root = new THREE.Group();
    this.root.name = 'mp_avatars';
    ctx.scene.add(this.root);

    const modes = ctx.peek('modes');
    if (modes?.profile?.onChange) {
      this._profUnsub = modes.profile.onChange((d) => {
        if (this.connected) {
          this._sendWs({
            type: 'identity',
            name: d?.callsign ?? 'OPERATOR',
            clan: d?.clan?.tag ?? '',
            rank: modes.profile.getRank().cur.short,
          });
        }
      });
    }

    this._connect();
  }

  onChange(fn) {
    this._listeners.add(fn);
    return () => this._listeners.delete(fn);
  }

  _notify() {
    for (const fn of this._listeners) fn(this);
  }

  _connect() {
    const profile = this.ctx.peek('modes')?.profile?.data;
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${location.host}/ow-mp`;
    try {
      const ws = new WebSocket(url);
      this.ws = ws;
      ws.onopen = () => {
        this.connected = true;
        this.transport = 'websocket';
        this._sendWs({
          type: 'identity',
          name: profile?.callsign ?? 'OPERATOR',
          clan: profile?.clan?.tag ?? '',
          rank: 'PVT',
        });
        this._sendWs({ type: 'list_rooms' });
        this._notify();
      };
      ws.onmessage = (ev) => this._onMsg(ev.data);
      ws.onclose = () => {
        if (this.ws === ws) {
          this.connected = false;
          this.ws = null;
          this._enableBroadcastFallback();
          this._notify();
        }
      };
      ws.onerror = () => {
        this._enableBroadcastFallback();
      };
    } catch {
      this._enableBroadcastFallback();
    }
  }

  _enableBroadcastFallback() {
    if (this.bc || typeof BroadcastChannel === 'undefined') return;
    this.transport = 'broadcast';
    this.connected = true;
    this.bc = new BroadcastChannel('ow-mp-local');
    this.bc.onmessage = (ev) => {
      const msg = ev.data;
      if (!msg || msg.from === this.clientId) return;
      this._handleParsed(msg);
    };
  }

  _sendWs(obj) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(obj));
      return true;
    }
    if (this.bc) {
      this.bc.postMessage({ ...obj, from: this.clientId });
      return true;
    }
    return false;
  }

  _onMsg(raw) {
    try {
      const msg = JSON.parse(raw);
      this._handleParsed(msg);
    } catch {
      /* ignore malformed packet */
    }
  }

  _handleParsed(msg) {
    if (msg.type === 'welcome') {
      this.clientId = msg.id;
      if (Array.isArray(msg.rooms)) this.rooms = msg.rooms;
      this._notify();
    } else if (msg.type === 'rooms') {
      this.rooms = msg.rooms ?? this.rooms;
      this._notify();
    } else if (msg.type === 'joined') {
      this.room = msg.room;
      this.clearPeers();
      for (const p of msg.peers ?? []) this._upsertPeer(p.id, p.name, p.clan, p.state);
      this._pushChat({ name: 'SYSTEM', text: `Joined ${msg.room.name} (${msg.room.map.toUpperCase()} · ${msg.room.mode.toUpperCase()})` });
      this._applyRoomSettings(msg.room);
      this._notify();
    } else if (msg.type === 'peer_joined') {
      this._upsertPeer(msg.peer.id, msg.peer.name, msg.peer.clan, null);
      this._pushChat({ name: 'SYSTEM', text: `${msg.peer.name} joined the match` });
      this._notify();
    } else if (msg.type === 'peer_left') {
      this._removePeer(msg.id);
      this._notify();
    } else if (msg.type === 'peer_state') {
      this._upsertPeer(msg.id, msg.name, msg.clan, msg.state);
    } else if (msg.type === 'chat') {
      const prof = this.ctx.peek('modes')?.profile;
      if (prof?.data?.muted?.includes(msg.id)) return;
      const clean = prof ? prof.filterChat(msg.text) : msg.text;
      this._pushChat({
        id: msg.id,
        name: msg.clan ? `[${msg.clan}] ${msg.name}` : msg.name,
        channel: msg.channel,
        text: clean,
        quick: !!msg.quick,
      });
    } else if (msg.type === 'world_ping') {
      this.worldPings.push({
        position: new THREE.Vector3(msg.x, msg.y, msg.z),
        label: msg.label,
        life: 6.0,
      });
      this.ctx.peek('ui')?.banner?.show?.(`PING // ${msg.label}`, `MARKED BY ${msg.name}`, 1.8);
    } else if (msg.type === 'pong') {
      this.pingMs = Math.max(1, Math.round(performance.now() - msg.ts));
      this._notify();
    } else if (msg.type === 'report_ack') {
      this._pushChat({ name: 'MODERATION', text: `Report logged against ${msg.target} (${msg.reason})` });
    }
  }

  async _applyRoomSettings(room) {
    const world = this.ctx.peek('world');
    const modes = this.ctx.peek('modes');
    if (room.map && world && world.mapId !== room.map) {
      await world.loadMap(room.map);
    }
    if (room.mode && modes) modes.setMode(room.mode);
  }

  _pushChat(entry) {
    this.chat.push({ ...entry, ts: Date.now() });
    if (this.chat.length > 40) this.chat.shift();
    this.ctx.events.emit('net:chat', entry);
    this._notify();
  }

  _ensureAvatarGeo() {
    if (this._avatarGeo) return this._avatarGeo;
    const ai = this.ctx.peek('ai');
    const built = ai?.buildVariant?.('vanguard');
    if (built) {
      this._avatarGeo = built.geometry;
      this._avatarMats = built.materials;
      return this._avatarGeo;
    }
    return null;
  }

  _upsertPeer(id, name, clan, state) {
    if (!id || id === this.clientId) return;
    let p = this.peers.get(id);
    if (!p) {
      p = {
        id,
        name: name || id,
        clan: clan || '',
        pos: new THREE.Vector3(0, 0, 0),
        targetPos: new THREE.Vector3(0, 0, 0),
        yaw: 0,
        targetYaw: 0,
        hp: 100,
        weaponId: 'rifle',
        mesh: null,
        lastSeen: performance.now(),
      };
      const ai = this.ctx.peek('ai');
      if (ai?.getVariant && typeof THREE.SkinnedMesh === 'function') {
        const g = ai.materials ? null : null;
        void g;
      }
      // Lightweight clean 3D tactical proxy mesh built once using existing standard materials
      const grp = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.24, 0.95, 4, 8),
        new THREE.MeshStandardMaterial({ color: 0x3b6e9c, roughness: 0.7 })
      );
      body.position.y = 0.85;
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 8, 6),
        new THREE.MeshStandardMaterial({ color: 0xd2a886, roughness: 0.65 })
      );
      head.position.y = 1.56;
      const visor = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.08, 0.14),
        new THREE.MeshStandardMaterial({ color: 0x222a33, roughness: 0.3, metalness: 0.6 })
      );
      visor.position.set(0, 1.58, -0.1);
      grp.add(body, head, visor);
      this.root.add(grp);
      p.mesh = grp;
      this.peers.set(id, p);
    }
    if (name) p.name = name;
    if (clan !== undefined) p.clan = clan;
    if (state) {
      p.targetPos.set(state.x ?? 0, state.y ?? 0, state.z ?? 0);
      p.targetYaw = state.yaw ?? 0;
      p.hp = state.hp ?? 100;
      p.weaponId = state.weaponId ?? 'rifle';
      if (p.pos.lengthSq() === 0) p.pos.copy(p.targetPos);
    }
    p.lastSeen = performance.now();
  }

  _removePeer(id) {
    const p = this.peers.get(id);
    if (!p) return;
    p.mesh?.parent?.remove(p.mesh);
    this.peers.delete(id);
  }

  clearPeers() {
    for (const id of [...this.peers.keys()]) this._removePeer(id);
  }

  refreshRooms() {
    this._sendWs({ type: 'list_rooms' });
  }

  createRoom({ name, region, map, mode, maxPlayers = 12, isPrivate = false, password = '' }) {
    this._sendWs({ type: 'create_room', name, region, map, mode, maxPlayers, private: isPrivate, password });
  }

  joinRoom(roomId, password = '') {
    this._sendWs({ type: 'join_room', roomId, password });
  }

  leaveRoom() {
    this.room = null;
    this.clearPeers();
    this._sendWs({ type: 'leave_room' });
    this._notify();
  }

  sendChat(text, channel = 'all') {
    const clean = String(text || '').trim().slice(0, 140);
    if (!clean) return;
    if (!this.room) {
      const prof = this.ctx.peek('modes')?.profile;
      this._pushChat({
        id: this.clientId,
        name: prof?.data?.callsign ?? 'YOU',
        channel,
        text: prof ? prof.filterChat(clean) : clean,
      });
      return;
    }
    this._sendWs({ type: 'chat', channel, text: clean });
  }

  sendQuickChat(text) {
    this.sendChat(text, 'team');
    if (this.room) this._sendWs({ type: 'quick_chat', text });
  }

  pingAhead(label = 'ENEMY') {
    const cam = this.ctx.camera;
    const phys = this.ctx.peek('physics');
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    let pos = cam.position.clone().addScaledVector(dir, 14);
    if (phys?.raycast) {
      const h = phys.raycast(cam.position, dir, 90);
      if (h?.hit) pos.copy(h.point);
    }
    this.worldPings.push({ position: pos, label, life: 6.0 });
    this.ctx.peek('modes')?.profile?.addProgress?.({ social: 1, xp: 15 });
    if (this.room) {
      this._sendWs({ type: 'world_ping', x: pos.x, y: pos.y, z: pos.z, label });
    }
    this.ctx.peek('ui')?.banner?.show?.(`PING // ${label}`, 'SQUAD WAYPOINT MARKED', 1.5);
  }

  reportPlayer(target, reason = 'Unsportsmanlike conduct') {
    this._sendWs({ type: 'report', target, reason });
    this._pushChat({ name: 'SAFETY', text: `Submitted report for ${target} (${reason})` });
  }

  update(dt) {
    this._pingAccum += dt;
    if (this._pingAccum >= 2.0) {
      this._pingAccum = 0;
      if (this.connected && this.ws?.readyState === WebSocket.OPEN) {
        this._sendWs({ type: 'ping', ts: performance.now() });
      }
    }

    // Expire 3D world pings
    for (let i = this.worldPings.length - 1; i >= 0; i--) {
      this.worldPings[i].life -= dt;
      if (this.worldPings[i].life <= 0) this.worldPings.splice(i, 1);
    }

    // Broadcast local transform at ~20Hz when in a room
    if (this.room) {
      this._sendAccum += dt;
      if (this._sendAccum >= 0.05) {
        this._sendAccum = 0;
        const pl = this.ctx.peek('player');
        const wp = this.ctx.peek('weapons');
        if (pl) {
          this._sendWs({
            type: 'state',
            state: {
              x: +pl.feetPosition.x.toFixed(2),
              y: +pl.feetPosition.y.toFixed(2),
              z: +pl.feetPosition.z.toFixed(2),
              yaw: +pl.yaw.toFixed(3),
              hp: Math.round(pl.health?.value ?? 100),
              weaponId: wp?.activeId ?? 'rifle',
            },
          });
        }
      }
    }

    // Interpolate remote player avatars smoothly
    const alpha = Math.min(1, dt * 14);
    const now = performance.now();
    for (const [id, p] of this.peers) {
      if (now - p.lastSeen > 12000 && this.transport === 'broadcast') {
        this._removePeer(id);
        continue;
      }
      p.pos.lerp(p.targetPos, alpha);
      p.yaw += (p.targetYaw - p.yaw) * alpha;
      if (p.mesh) {
        p.mesh.position.copy(p.pos);
        p.mesh.rotation.y = p.yaw;
      }
    }
  }

  dispose() {
    this._profUnsub?.();
    this.ws?.close?.();
    this.bc?.close?.();
    this.clearPeers();
    this.root?.parent?.remove(this.root);
  }
}

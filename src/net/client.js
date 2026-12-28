import * as THREE from 'three';
import { Peer } from './peers.js';

/** The modes a room can play; the rules for them are in server/match.mjs. */
export const ONLINE_MODES = ['tdm', 'ffa', 'gungame'];
const SERVER_KEY = 'cod.server';

/**
 * Online play (`net`). The server (server/ws-relay.mjs) keeps the rooms, and the
 * health, sides and score inside them. This system sends where we are and what
 * we hit, draws the others, and applies what the server says happened to us.
 */
export class NetworkSystem {
  static id = 'net';
  static deps = ['world', 'ai', 'weapons', 'player', 'ui'];

  constructor() {
    this.ws = null;
    this.connected = false;
    this.clientId = null;
    this.pingMs = 0;
    this.rooms = []; // the server's own list; nothing is made up here
    this.lastError = null;
    this.room = null;
    this.game = null; // the last word on the match: phase, score, players
    this.fighting = false; // in the match, not only in the room
    this.peers = new Map();
    this.chat = [];
    this.worldPings = [];
    this._listeners = new Set();
    this._send20 = 0;
    this._ping = 0;
    this._offs = [];
  }

  init(ctx) {
    this.ctx = ctx;
    const profile = ctx.peek('modes')?.profile;
    this._offs.push(profile?.onChange?.(() => this._identity()));
    const on = (t, fn) => this._offs.push(ctx.events.on(t, fn));
    on('weapon:fire', (e) => {
      if (!this.fighting || !e?.weapon?.id || !e.origin) return;
      this._say({ type: 'shot', w: e.weapon.id, o: e.origin.toArray().map((n) => +n.toFixed(2)), d: e.dir.toArray().map((n) => +n.toFixed(4)) });
    });
    on('weapon:strike', () => { if (this.fighting) this._say({ type: 'shot', w: 'strike', o: this.ctx.camera.position.toArray(), d: [0, 0, 1] }); });
    on('damage:dealt', (e) => this._dealt(e));
    on('explosion', (e) => this._blast(e));
    on('player:respawn', () => { if (this.fighting) this._say({ type: 'spawn' }); });
    on('ui:lobby', (e) => { if (e?.open) this.stopFighting(); });
    this.connect();
  }

  onChange(fn) {
    this._listeners.add(fn);
    return () => this._listeners.delete(fn);
  }

  _notify() { for (const fn of this._listeners) fn(this); }

  /** The people we may shoot: what the soldiers' list is offline. */
  get foes() { return this.fighting ? [...this.peers.values()].filter((p) => p.alive && p.team !== 0) : []; }

  /* ---------------------------------------------------------- the line -- */

  /** Where the server is: the one typed in, or the one that served this page. */
  get address() { try { return localStorage.getItem(SERVER_KEY) ?? ''; } catch { return ''; } }

  setAddress(text) {
    const clean = String(text ?? '').trim().replace(/^\w+:\/\//, '').replace(/\/.*$/, '');
    if (clean && !/^[\w.-]+(:\d{1,5})?$/.test(clean)) return false;
    try { if (clean) localStorage.setItem(SERVER_KEY, clean); else localStorage.removeItem(SERVER_KEY); } catch { /* private window */ }
    this.connect();
    return true;
  }

  connect() {
    this._drop();
    const host = this.address || location.host;
    if (!host) return;
    let ws;
    try { ws = new WebSocket(`${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${host}/ow-mp`); } catch { return; }
    this.ws = ws;
    ws.onopen = () => {
      this.connected = true;
      this._identity();
      this._say({ type: 'list_rooms' });
      this._notify();
    };
    ws.onmessage = (ev) => {
      if (this.ws !== ws) return;
      let m;
      try { m = JSON.parse(ev.data); } catch { return; }
      this._on[m?.type]?.call(this, m);
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      const was = this.room;
      this._drop();
      if (was) this.lastError = 'Lost the connection to the server';
      this.ctx.events.emit('net:lost', {});
      this._notify();
    };
  }

  _drop() {
    const { ws } = this;
    this.ws = null;
    this.connected = false;
    this.stopFighting();
    this.room = this.game = null;
    this.rooms = [];
    this.clearPeers();
    ws?.close();
  }

  _say(o) { if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(o)); }

  _identity() {
    const p = this.ctx.peek('modes')?.profile;
    if (this.connected && p) this._say({ type: 'identity', name: p.data.callsign, clan: p.data.clan?.tag ?? '', rank: p.getRank().cur.short });
  }

  /* -------------------------------------------------- what the server says -- */

  _on = {
    welcome(m) { this.clientId = m.id; this.rooms = m.rooms ?? []; this._notify(); },
    rooms(m) { this.rooms = m.rooms ?? []; this._notify(); },
    joined(m) {
      this.clearPeers();
      this.room = m.room;
      this.game = null;
      this.chat.length = 0;
      for (const p of m.peers ?? []) this._peer(p.id, p.name, p.clan);
      this._chat({ name: 'SERVER', text: `You are in ${m.room.name}` });
    },
    peer_joined(m) { this._peer(m.peer.id, m.peer.name, m.peer.clan); this._chat({ name: 'SERVER', text: `${m.peer.name} joined` }); },
    peer_left(m) {
      const p = this.peers.get(m.id);
      if (!p) return;
      p.away();
      this.peers.delete(m.id);
      this._chat({ name: 'SERVER', text: `${p.name} left` });
    },
    peer_state(m) {
      const p = this._peer(m.id, m.name, m.clan);
      if (!p || !this.fighting) return;
      // someone who was already fighting when we came in
      if (!p.body && this.game?.players.some((q) => q.id === m.id && q.alive)) p.spawn(this._side(m.id));
      if (p.alive) p.set(m.state);
    },
    chat(m) {
      const prof = this.ctx.peek('modes')?.profile;
      this._chat({ id: m.id, name: m.clan ? `[${m.clan}] ${m.name}` : m.name, channel: m.channel, text: prof ? prof.filterChat(m.text) : m.text });
    },
    world_ping(m) {
      this.worldPings.push({ position: new THREE.Vector3(m.x, m.y, m.z), label: m.label, life: 6 });
    },
    pong(m) { this.pingMs = Math.max(1, Math.round(performance.now() - m.ts)); },
    error(m) { this.lastError = m.reason; this._notify(); },

    match(m) {
      this.game = m;
      for (const q of m.players) { const p = this.peers.get(q.id); if (p?.body) p.team = this._side(q.id); }
      this.ctx.events.emit('net:match', m);
    },
    round_over(m) { this.ctx.events.emit('net:wait', m); },
    spawned(m) {
      if (m.id === this.clientId) {
        this.team = m.team;
        // everyone comes in somewhere else; the numbers go round the start points
        const n = this.ctx.get('world').spawnPoints?.length;
        if (m.slot !== undefined && this.fighting && n) this.ctx.get('player').respawn((m.slot * 3) % n);
        return;
      }
      if (this.fighting) this.peers.get(m.id)?.spawn(this._side(m.id, m.team));
    },
    undeployed(m) { this.peers.get(m.id)?.away(); },
    hurt(m) { if (this.fighting) this._hurt(m); },
    died(m) { if (this.fighting) this._died(m); },
    shot(m) { if (this.fighting) this._shot(m); },
    boom(m) {
      if (this.fighting) this.ctx.events.emit('explosion', { position: new THREE.Vector3(...m.o), radius: m.r, damage: 0, source: 'peer' });
    },
  };

  /** 0 for our own side. In a free-for-all nobody is. */
  _side(id, team) {
    if (this.room?.mode !== 'tdm') return 1;
    const t = team ?? this.game?.players.find((q) => q.id === id)?.team;
    const mine = this.team ?? this.game?.players.find((q) => q.id === this.clientId)?.team;
    return t === mine ? 0 : 1;
  }

  _peer(id, name, clan) {
    if (!id || id === this.clientId) return null;
    let p = this.peers.get(id);
    if (!p) this.peers.set(id, (p = new Peer(this.ctx, id, name, clan)));
    if (name) p.name = name;
    p.clan = clan ?? p.clan;
    return p;
  }

  clearPeers() {
    for (const p of this.peers.values()) p.away();
    this.peers.clear();
  }

  /* -------------------------------------------------------------- the fight -- */

  /** Called by the match once the map is up. */
  startFighting(perks) {
    this.fighting = true;
    this.team = undefined;
    const pl = this.ctx.get('player');
    pl.online = (amount, type) => this._say({ type: 'self', amount, kind: type ?? 'fall' });
    this._say({ type: 'deploy', perks });
  }

  stopFighting() {
    if (!this.fighting) return;
    this.fighting = false;
    this.ctx.get('player').online = null;
    this._say({ type: 'undeploy' });
    for (const p of this.peers.values()) p.away();
  }

  heal() { if (this.fighting) this._say({ type: 'heal' }); }

  _dealt(e) {
    if (!this.fighting || !e?.target?.isPeer || e.confirmed || e.by) return;
    const melee = e.weapon === 'STRIKE', blast = e.weapon === 'FRAG GRENADE';
    const amount = melee || blast ? e.amount : e.amount * this.ctx.get('ai')._falloff(e.point);
    this._say({ type: 'hit', target: e.target.id, amount: +amount.toFixed(1), head: !!e.headshot, kind: melee ? 'melee' : blast ? 'blast' : 'gun', w: this.ctx.get('weapons').activeId });
  }

  /** Our own grenade: the others are told, and whoever is in reach is hit. */
  _blast(e) {
    if (!this.fighting || e?.source !== 'player' || !e.position) return;
    const r = e.radius ?? 8.5, base = e.damage ?? 185, phys = this.ctx.peek('physics');
    this._say({ type: 'boom', o: e.position.toArray(), r });
    const from = e.position.clone().setY(e.position.y + 0.5);
    for (const p of this.foes) {
      const d = Math.hypot(p.position.x - e.position.x, p.position.y + 0.9 - e.position.y, p.position.z - e.position.z);
      if (d > r || (d > 2.2 && !phys.lineOfSight(from, p.eye, phys.MASK.EXPLOSION))) continue;
      const k = 1 - d / r; // as the soldiers take it
      const amount = d <= r * 0.42 ? Math.max(125, base * (0.72 + 0.28 * k)) : base * k ** 1.35;
      this.ctx.events.emit('damage:dealt', { target: p, amount, headshot: false, killed: false, point: p.eye.clone(), from: e.position, weapon: 'FRAG GRENADE' });
    }
  }

  _hurt(m) {
    const pl = this.ctx.get('player');
    const by = this.peers.get(m.by);
    this.ctx.get('ai').lastAttacker = by ?? null;
    if (pl.armour > 0 && m.armour <= 0) this.ctx.events.emit('player:armourbreak', {});
    pl.armour = m.armour;
    if (pl.health.dead) return;
    // the server's figure wins: start from what it says we had, and take the hit from there
    pl.health.value = m.hp > 0 ? m.hp + Math.max(m.amount, 0.01) : Math.max(m.amount, 0.01);
    pl.health.damage(m.hp > 0 ? Math.max(m.amount, 0.01) : pl.health.value + 1, m.from ? new THREE.Vector3(...m.from) : null, { yaw: pl.movement.yaw, type: 'bullet' });
  }

  _died(m) {
    const { events } = this.ctx;
    const victim = this.peers.get(m.id);
    if (victim) {
      victim.die(m.by === this.clientId ? this.ctx.get('player').position : this.peers.get(m.by)?.position);
      if (m.by === this.clientId) {
        const w = m.w === 'blast' ? 'FRAG GRENADE' : m.w === 'melee' ? 'STRIKE' : undefined;
        events.emit('damage:dealt', { target: victim, amount: 0, headshot: m.head, killed: true, weapon: w, confirmed: true });
      } else events.emit('actor:death', { actor: { name: victim.name, team: victim.team, killer: this.peers.get(m.by) ?? { name: 'FALL' } }, online: true });
    }
    events.emit('net:died', m);
  }

  /** Someone else's round: flash, sound, tracer, and the crack if it was close. */
  _shot(m) {
    const p = this.peers.get(m.id);
    if (!p?.alive) return;
    if (m.w === 'strike') return void p.body?.animator.strike();
    const { events, time } = this.ctx;
    const phys = this.ctx.peek('physics'), pl = this.ctx.get('player');
    p.lastShot = time.elapsed;
    const origin = new THREE.Vector3(...m.o), dir = new THREE.Vector3(...m.d).normalize();
    const an = p.body?.animator;
    if (an?.muzzleWorld && an.muzzleWorld.distanceTo(origin) < 3) origin.copy(an.muzzleWorld);
    events.emit('weapon:fire', { origin, dir, weapon: 'ai_rifle', intensity: 0.3, light: 0.02, flashScale: 0.8, seed: (time.frame * 7919) >>> 0, world: true });
    const h = phys.raycast(origin, dir, 200, phys.MASK.BULLET);
    const end = h.hit ? h.point.clone() : origin.clone().addScaledVector(dir, 120);
    if (h.hit) phys.emitImpact(end.x, end.y, end.z, h.normal.x, h.normal.y, h.normal.z, dir.x, dir.y, dir.z, h.surfaceIndex ?? 0, 0, false, null);
    events.emit('bullet:tracer', { from: origin, to: end, speed: 800 });
    const to = this.ctx.camera.position.clone().sub(origin), t = to.dot(dir);
    if (t > 0.5 && t < origin.distanceTo(end)) { const miss = to.addScaledVector(dir, -t).length(); if (miss < 1.6) pl.onNearMiss?.(miss); }
  }

  /* --------------------------------------------------------- rooms and talk -- */

  refreshRooms() { if (this.connected) this._say({ type: 'list_rooms' }); else this.connect(); }
  createRoom({ name, map, mode, maxPlayers = 8, password = '' }) { this._say({ type: 'create_room', name, map, mode, maxPlayers, private: !!password, password }); }
  joinRoom(roomId, password = '') { this._say({ type: 'join_room', roomId, password }); }

  leaveRoom() {
    this.stopFighting();
    this.room = this.game = null;
    this.clearPeers();
    this._say({ type: 'leave_room' });
    this._notify();
  }

  _chat(entry) {
    this.chat.push({ ...entry, ts: Date.now() });
    if (this.chat.length > 40) this.chat.shift();
    this.ctx.events.emit('net:chat', entry);
    this._notify();
  }

  sendChat(text, channel = 'all') {
    const clean = String(text || '').trim().slice(0, 140);
    if (clean && this.room) this._say({ type: 'chat', channel, text: clean });
  }
  sendQuickChat(text) { this.sendChat(text, 'team'); }

  pingAhead(label = 'ENEMY') {
    const cam = this.ctx.camera;
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    const h = this.ctx.peek('physics')?.raycast(cam.position, dir, 90);
    const pos = h?.hit ? h.point.clone() : cam.position.clone().addScaledVector(dir, 14);
    this.worldPings.push({ position: pos, label, life: 6 });
    if (this.room) this._say({ type: 'world_ping', x: pos.x, y: pos.y, z: pos.z, label });
    this.ctx.peek('ui')?.banner?.show?.('SPOT MARKED', this.room ? 'YOUR ROOM CAN SEE IT' : '', 1.2);
  }

  update(dt) {
    this._ping += dt;
    if (this._ping >= 2) { this._ping = 0; this._say({ type: 'ping', ts: performance.now() }); }
    for (let i = this.worldPings.length - 1; i >= 0; i--) if ((this.worldPings[i].life -= dt) <= 0) this.worldPings.splice(i, 1);
    if (!this.fighting) return;
    this._send20 += dt;
    if (this._send20 >= 0.05) {
      this._send20 = 0;
      const pl = this.ctx.get('player'), w = this.ctx.get('weapons'), av = this.ctx.peek('avatar'), f = pl.feetPosition;
      if (!pl.dead) {
        const r = (n, k = 100) => Math.round(n * k) / k;
        this._say({ type: 'state', state: {
          x: r(f.x), y: r(f.y), z: r(f.z), yaw: r(pl.yaw, 1000), pitch: r(pl.movement.pitch, 1000), speed: r(pl.horizontalSpeed ?? 0, 10), stance: pl.stance,
          slide: pl.sliding, air: pl.airborne, ads: r(w.adsProgress ?? 0, 10), reload: w.reloading, lean: r(pl.movement.leanAmount ?? 0, 10), swim: !!pl.swimming, dive: pl.diving,
          weaponId: w.activeId, op: av?.operator, fit: av?.outfit,
        } });
      }
    }
    for (const p of this.peers.values()) p.update(dt);
  }

  dispose() {
    for (const off of this._offs) off?.();
    this._drop();
  }
}

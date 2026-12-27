import crypto from 'node:crypto';
import http from 'node:http';

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

function encodeFrame(text) {
  const payload = Buffer.from(text, 'utf8');
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.allocUnsafe(2);
    header[0] = 0x81;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.allocUnsafe(4);
    header[0] = 0x81;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.allocUnsafe(10);
    header[0] = 0x81;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

function decodeFrames(buf, onMessage, onClose) {
  let offset = 0;
  while (offset + 2 <= buf.length) {
    const b0 = buf[offset];
    const b1 = buf[offset + 1];
    const opcode = b0 & 0x0f;
    const masked = (b1 & 0x80) !== 0;
    let len = b1 & 0x7f;
    let pos = offset + 2;
    if (len === 126) {
      if (pos + 2 > buf.length) break;
      len = buf.readUInt16BE(pos);
      pos += 2;
    } else if (len === 127) {
      if (pos + 8 > buf.length) break;
      len = Number(buf.readBigUInt64BE(pos));
      pos += 8;
    }
    const maskLen = masked ? 4 : 0;
    if (pos + maskLen + len > buf.length) break;
    const data = Buffer.allocUnsafe(len);
    if (masked) {
      const mask = buf.subarray(pos, pos + 4);
      pos += 4;
      for (let i = 0; i < len; i++) data[i] = buf[pos + i] ^ mask[i & 3];
    } else {
      buf.copy(data, 0, pos, pos + len);
    }
    offset = pos + len;
    if (opcode === 0x8) {
      onClose();
      return Buffer.alloc(0);
    }
    if (opcode === 0x9) continue; // ping
    if (opcode === 0x1 || opcode === 0x0) {
      onMessage(data.toString('utf8'));
    }
  }
  return buf.subarray(offset);
}

export function attachMultiplayerServer(httpServer, path = '/ow-mp') {
  if (!httpServer || httpServer.__owMpAttached) return;
  httpServer.__owMpAttached = true;

  const rooms = new Map([
    ['pub-na-market', { id: 'pub-na-market', name: 'NA-EAST // KARKH TDM', region: 'NA-EAST', map: 'market', mode: 'tdm', maxPlayers: 16, private: false, hostId: null, clients: new Map() }],
    ['pub-eu-shipment', { id: 'pub-eu-shipment', name: 'EU-WEST // CARGO 24/7', region: 'EU-WEST', map: 'shipment', mode: 'domination', maxPlayers: 12, private: false, hostId: null, clients: new Map() }],
    ['pub-me-rust', { id: 'pub-me-rust', name: 'ME-CENTRAL // RUST BR', region: 'ME-CENTRAL', map: 'rust', mode: 'br', maxPlayers: 20, private: false, hostId: null, clients: new Map() }],
    ['pub-ap-killhouse', { id: 'pub-ap-killhouse', name: 'APAC // SHOOTHOUSE PRO', region: 'APAC', map: 'shoothouse', mode: 'tdm', maxPlayers: 12, private: false, hostId: null, clients: new Map() }],
  ]);

  const clients = new Map();
  let nextSeq = 1;

  const roomList = () => {
    const out = [];
    for (const r of rooms.values()) {
      out.push({
        id: r.id,
        name: r.name,
        region: r.region,
        map: r.map,
        mode: r.mode,
        players: r.clients.size,
        maxPlayers: r.maxPlayers,
        private: !!r.private,
        dedicated: r.id.startsWith('pub-'),
      });
    }
    return out;
  };

  const send = (c, obj) => {
    if (!c.alive || c.socket.destroyed) return;
    try {
      c.socket.write(encodeFrame(JSON.stringify(obj)));
    } catch {
      c.alive = false;
    }
  };

  const broadcastRoom = (room, obj, exceptId = null) => {
    if (!room) return;
    const frame = encodeFrame(JSON.stringify(obj));
    for (const [id, peer] of room.clients) {
      if (id === exceptId || !peer.alive || peer.socket.destroyed) continue;
      try {
        peer.socket.write(frame);
      } catch {
        peer.alive = false;
      }
    }
  };

  const leaveRoom = (c) => {
    if (!c.roomId) return;
    const room = rooms.get(c.roomId);
    if (room) {
      room.clients.delete(c.id);
      broadcastRoom(room, { type: 'peer_left', id: c.id }, c.id);
      if (!room.id.startsWith('pub-') && room.clients.size === 0) {
        rooms.delete(room.id);
      }
    }
    c.roomId = null;
  };

  httpServer.on('upgrade', (req, socket) => {
    const urlPath = (req.url || '').split('?')[0];
    if (urlPath !== path) return;
    const key = req.headers['sec-websocket-key'];
    if (!key) {
      socket.destroy();
      return;
    }
    const accept = crypto.createHash('sha1').update(key + GUID).digest('base64');
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\n' +
        'Upgrade: websocket\r\n' +
        'Connection: Upgrade\r\n' +
        `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
    );

    const id = `p_${nextSeq++}`;
    const client = {
      id,
      socket,
      alive: true,
      roomId: null,
      name: `OPERATOR-${id.slice(2)}`,
      clan: '',
      rank: 'PVT',
      state: null,
    };
    clients.set(id, client);
    send(client, { type: 'welcome', id, rooms: roomList() });

    let pending = Buffer.alloc(0);
    const cleanup = () => {
      if (!client.alive) return;
      client.alive = false;
      leaveRoom(client);
      clients.delete(id);
      if (!socket.destroyed) socket.destroy();
    };

    socket.on('data', (chunk) => {
      pending = Buffer.concat([pending, chunk]);
      pending = decodeFrames(
        pending,
        (raw) => {
          let msg;
          try {
            msg = JSON.parse(raw);
          } catch {
            return;
          }
          if (!msg || typeof msg !== 'object') return;
          if (msg.type === 'ping') {
            send(client, { type: 'pong', ts: msg.ts });
            return;
          }
          if (msg.type === 'list_rooms') {
            send(client, { type: 'rooms', rooms: roomList() });
            return;
          }
          if (msg.type === 'identity') {
            if (typeof msg.name === 'string') client.name = msg.name.slice(0, 18);
            if (typeof msg.clan === 'string') client.clan = msg.clan.slice(0, 6);
            if (typeof msg.rank === 'string') client.rank = msg.rank.slice(0, 12);
            return;
          }
          if (msg.type === 'create_room') {
            leaveRoom(client);
            const rid = `room-${crypto.randomBytes(2).toString('hex')}`;
            const room = {
              id: rid,
              name: String(msg.name || `${client.name}'S SQUAD`).slice(0, 30),
              region: String(msg.region || 'LOCAL').slice(0, 12),
              map: String(msg.map || 'market'),
              mode: String(msg.mode || 'tdm'),
              maxPlayers: Math.max(2, Math.min(24, Number(msg.maxPlayers) || 12)),
              private: !!msg.private,
              password: msg.password ? String(msg.password) : '',
              hostId: id,
              clients: new Map(),
            };
            rooms.set(rid, room);
            room.clients.set(id, client);
            client.roomId = rid;
            send(client, { type: 'joined', room: { ...room, players: 1, clients: undefined }, peers: [] });
            return;
          }
          if (msg.type === 'join_room') {
            const room = rooms.get(msg.roomId);
            if (!room) {
              send(client, { type: 'error', reason: 'Room not found' });
              return;
            }
            if (room.password && room.password !== msg.password) {
              send(client, { type: 'error', reason: 'Wrong room password' });
              return;
            }
            if (room.clients.size >= room.maxPlayers) {
              send(client, { type: 'error', reason: 'Room full' });
              return;
            }
            leaveRoom(client);
            room.clients.set(id, client);
            client.roomId = room.id;
            const peers = [];
            for (const [pid, p] of room.clients) {
              if (pid !== id) peers.push({ id: pid, name: p.name, clan: p.clan, rank: p.rank, state: p.state });
            }
            send(client, {
              type: 'joined',
              room: { id: room.id, name: room.name, region: room.region, map: room.map, mode: room.mode, maxPlayers: room.maxPlayers, private: !!room.private },
              peers,
            });
            broadcastRoom(room, { type: 'peer_joined', peer: { id, name: client.name, clan: client.clan, rank: client.rank } }, id);
            return;
          }
          if (msg.type === 'leave_room') {
            leaveRoom(client);
            send(client, { type: 'rooms', rooms: roomList() });
            return;
          }
          const room = client.roomId ? rooms.get(client.roomId) : null;
          if (!room) return;
          if (msg.type === 'state') {
            client.state = msg.state;
            broadcastRoom(room, { type: 'peer_state', id, name: client.name, clan: client.clan, state: msg.state }, id);
          } else if (msg.type === 'chat' || msg.type === 'quick_chat') {
            const text = String(msg.text || '').slice(0, 140);
            if (!text) return;
            broadcastRoom(room, {
              type: 'chat',
              id,
              name: client.name,
              clan: client.clan,
              channel: msg.channel || 'all',
              text,
              quick: msg.type === 'quick_chat',
            });
          } else if (msg.type === 'world_ping') {
            broadcastRoom(room, {
              type: 'world_ping',
              id,
              name: client.name,
              x: Number(msg.x) || 0,
              y: Number(msg.y) || 0,
              z: Number(msg.z) || 0,
              label: String(msg.label || 'ENEMY').slice(0, 16),
            });
          } else if (msg.type === 'report') {
            send(client, { type: 'report_ack', target: msg.target, reason: msg.reason });
          }
        },
        cleanup
      );
    });
    socket.on('close', cleanup);
    socket.on('error', cleanup);
  });
}

// Standalone entry point (`node server/ws-relay.mjs`)
if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}`) {
  const port = Number(process.env.PORT) || 5174;
  const server = http.createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/plain' });
    res.end('Overwatch Multiplayer Relay OK');
  });
  attachMultiplayerServer(server, '/ow-mp');
  server.listen(port, '0.0.0.0', () => console.log(`[mp] WebSocket relay listening on :${port}/ow-mp`));
}

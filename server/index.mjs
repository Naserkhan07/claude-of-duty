/**
 * The whole game on one address: the built files and the online rooms.
 *
 *   npm run build
 *   npm start                 everyone on the same network can join
 *   PORT=80 HOST=127.0.0.1    to change where it listens
 */
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { attachMultiplayerServer } from './ws-relay.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const PORT = Number(process.env.PORT) || 8080, HOST = process.env.HOST || '0.0.0.0';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };

const server = http.createServer((req, res) => {
  let name;
  try { name = decodeURIComponent((req.url || '/').split('?')[0]); } catch { res.writeHead(400).end(); return; }
  const file = path.resolve(ROOT, `.${name.endsWith('/') ? `${name}index.html` : name}`);
  if ((req.method !== 'GET' && req.method !== 'HEAD') || !file.startsWith(ROOT + path.sep)) { res.writeHead(404).end(); return; }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404).end('Not found'); return; }
    const kept = file.includes(`${path.sep}assets${path.sep}`); // those names change with their contents
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'content-length': st.size, 'cache-control': kept ? 'public, max-age=31536000, immutable' : 'no-cache' });
    if (req.method === 'HEAD') res.end(); else fs.createReadStream(file).pipe(res);
  });
});
if (!fs.existsSync(path.join(ROOT, 'index.html'))) { console.error('Build the game first: npm run build'); process.exit(1); }
attachMultiplayerServer(server);
server.listen(PORT, HOST, () => {
  console.log(`Claude of Duty is running.\n  On this computer:  http://localhost:${PORT}`);
  if (HOST === '0.0.0.0') for (const list of Object.values(os.networkInterfaces())) for (const n of list ?? []) if (n.family === 'IPv4' && !n.internal) console.log(`  On your network:   http://${n.address}:${PORT}`);
});

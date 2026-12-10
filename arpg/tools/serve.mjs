// Tiny static server for local play: node tools/serve.mjs [port]  →  http://localhost:8080
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url)), port = +process.argv[2] || 8080;
const MT = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.bin': 'application/octet-stream', '.css': 'text/css', '.png': 'image/png', '.md': 'text/plain' };
http.createServer(async (q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = normalize(join(root, p)); if (!f.startsWith(normalize(root))) { r.writeHead(403); return r.end(); }
  try { const d = await readFile(f); r.writeHead(200, { 'content-type': MT[extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(d); }
  catch { r.writeHead(404); r.end(); }
}).listen(port, () => console.log(`Riftwalk: http://localhost:${port}`));

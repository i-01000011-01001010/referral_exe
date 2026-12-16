// Local preview of the whole site: the static page, the Worker (/api, /admin) on an in-memory SQLite database, and a fake
// Cloudflare Access (it signs the keeper token itself). For testing only. Nothing here talks to Cloudflare or the internet.
//   node test/dev-server.mjs [port]        then open http://localhost:8787/ and http://localhost:8787/admin
//   add  --no-login  to see the keeper's page refuse (no token sent)
//   add  --config path/to/site.config.json  to preview with your own name and wording (default: site.config.json, else the example)
import http from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname, dirname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { handle } from '../src/app.js';
import { makeD1, makeAccess } from './d1-shim.mjs';
import { build } from '../scripts/build.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), cfgAt = process.argv.indexOf('--config');
const pub = build(cfgAt > 0 ? process.argv[cfgAt + 1] : undefined).out;   // the page as it would be deployed (.site/)
const adminHtml = readFileSync(join(root, 'src', 'admin.html'), 'utf8');
const port = Number(process.argv.find((a) => /^\d+$/.test(a)) || 8787), login = !process.argv.includes('--no-login');
const db = makeD1(), acc = await makeAccess();
const env = { DB: db, ADMIN_TZ: 'America/New_York', ACCESS_TEAM_DOMAIN: acc.team, ACCESS_AUD: acc.aud, ADMIN_EMAILS: 'owner@example.test',
  ASSETS: { fetch: async (req) => { const u = new URL(req.url); let f = join(pub, normalize(u.pathname === '/' ? 'index.html' : u.pathname)); if (!f.startsWith(pub) || !existsSync(f) || statSync(f).isDirectory()) return new Response('Not found', { status: 404 });
    const type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' }[extname(f)] || 'application/octet-stream'; return new Response(readFileSync(f), { headers: { 'Content-Type': type + '; charset=utf-8' } }); } } };
const places = [['Chicago', 'IL', 'US'], ['London', 'England', 'GB'], ['Toronto', 'ON', 'CA'], ['Austin', 'TX', 'US']];
let n = 0;
http.createServer(async (rq, rs) => {
  const chunks = []; for await (const c of rq) chunks.push(c);
  const body = chunks.length ? Buffer.concat(chunks) : undefined, url = 'http://' + rq.headers.host + rq.url;
  const headers = new Headers(rq.headers);
  if (login && (rq.url.startsWith('/admin') || rq.url.startsWith('/api/admin'))) headers.set('Cf-Access-Jwt-Assertion', await acc.sign());
  const req = new Request(url, { method: rq.method, headers, body: rq.method === 'GET' || rq.method === 'HEAD' ? undefined : body });
  const p = places[n++ % places.length]; Object.defineProperty(req, 'cf', { value: { city: p[0], region: p[1], country: p[2] } });
  const res = await handle(req, env, { waitUntil() {} }, { adminHtml, getJwks: acc.getJwks });
  rs.writeHead(res.status, Object.fromEntries(res.headers)); rs.end(Buffer.from(await res.arrayBuffer()));
}).listen(port, () => console.log('REFERRAL.EXE preview on http://localhost:' + port + '/  (keeper: /admin, login ' + (login ? 'faked' : 'withheld') + ')'));

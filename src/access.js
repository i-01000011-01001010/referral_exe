// Cloudflare Access check for the keeper's page (WebCrypto only, no dependencies).
// Cloudflare Access sits in front of /admin and /api/admin/*, and puts a signed token on every request it lets through.
// The Worker checks that token itself too, so the keeper's data cannot be reached by another address (like the workers.dev one).
// Fails closed: any missing setting or any doubt means "no".
//
// Settings (Worker secrets, set with `wrangler secret put NAME`):
//   ACCESS_TEAM_DOMAIN   e.g. yourteam.cloudflareaccess.com
//   ACCESS_AUD           the Access application's AUD tag
//   ADMIN_EMAILS         comma separated emails allowed in (a second lock, required)

const enc = new TextEncoder();

function b64urlBytes(s) {
  if (typeof s !== 'string' || /[^A-Za-z0-9_-]/.test(s)) throw new Error('bad base64url');
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
const parse = (bytes) => JSON.parse(new TextDecoder().decode(bytes));

/** @returns {Promise<{ok:true,email:string}|{ok:false,status:number,reason:string}>} */
export async function checkAccess(request, env, getJwks) {
  const team = String(env.ACCESS_TEAM_DOMAIN || '').replace(/^https?:\/\//, '').replace(/\/+$/, '');
  const aud = String(env.ACCESS_AUD || '');
  const allow = String(env.ADMIN_EMAILS || '').toLowerCase().split(',').map((s) => s.trim()).filter(Boolean);
  if (!team || !aud || !allow.length) return { ok: false, status: 503, reason: 'The keeper login is not set up yet.' };
  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!token) return { ok: false, status: 401, reason: 'Sign in required.' };
  try {
    const parts = token.split('.');
    if (parts.length !== 3) throw new Error('malformed');
    const [h, p, s] = parts;
    const header = parse(b64urlBytes(h));
    if (header.alg !== 'RS256' || !header.kid) throw new Error('alg');   // the algorithm is pinned, never taken from the token
    const find = (set) => (set.keys || []).find((k) => k.kid === header.kid && k.kty === 'RSA');
    let jwk = find(await getJwks(team, env));
    if (!jwk) jwk = find(await getJwks(team, env, true));   // Cloudflare rotates keys: look once more, fresh
    if (!jwk) throw new Error('kid');
    const key = await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    if (!(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64urlBytes(s), enc.encode(h + '.' + p)))) throw new Error('sig');
    const c = parse(b64urlBytes(p)), now = Math.floor(Date.now() / 1000), leeway = 30;
    if (typeof c.exp !== 'number' || now > c.exp + leeway) throw new Error('exp');
    if (typeof c.nbf === 'number' && now + leeway < c.nbf) throw new Error('nbf');
    if (c.iss !== 'https://' + team) throw new Error('iss');
    if (!(Array.isArray(c.aud) ? c.aud : [c.aud]).includes(aud)) throw new Error('aud');
    const email = String(c.email || '').toLowerCase();
    if (!email || !allow.includes(email)) throw new Error('who');
    return { ok: true, email };
  } catch (e) {
    return { ok: false, status: 401, reason: 'Sign in required.' };
  }
}

let cache = { at: 0, team: '', keys: [] };
/** Cloudflare's public keys for the team, kept for an hour (and fetched again once if a key id is unknown) */
export async function fetchJwks(team, env, force) {
  const url = env.ACCESS_CERTS_URL || 'https://' + team + '/cdn-cgi/access/certs';
  if (force || cache.team !== team || Date.now() - cache.at > 3600_000) {
    const r = await fetch(url);
    if (!r.ok) throw new Error('certs');
    cache = { at: Date.now(), team, keys: (await r.json()).keys || [] };
  }
  return { keys: cache.keys };
}

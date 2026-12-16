// A stand-in for Cloudflare D1 built on Node's own SQLite (node:sqlite), so the Worker's SQL runs for real in tests.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';

export function makeD1() {
  const db = new DatabaseSync(':memory:');
  const mk = (st, args) => ({
    bind: (...a) => mk(st, a),
    first: async () => st.get(...args) ?? null,
    all: async () => ({ results: st.all(...args) }),
    run: async () => ({ meta: { changes: Number(st.run(...args).changes) } }),
    _run: () => st.run(...args)
  });
  const d1 = {
    prepare: (sql) => mk(db.prepare(sql), []),
    batch: async (stmts) => { db.exec('BEGIN'); try { stmts.forEach((s) => s._run()); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; } return stmts.map(() => ({})); },
    raw: db
  };
  const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'migrations');
  readdirSync(dir).filter((f) => f.endsWith('.sql')).sort().forEach((f) => db.exec(readFileSync(join(dir, f), 'utf8')));
  return d1;
}

/** an RSA key pair, and a function that signs Cloudflare Access style tokens with it */
export async function makeAccess({ team = 'test.cloudflareaccess.com', aud = 'aud-123' } = {}) {
  const { publicKey, privateKey } = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const jwk = { ...(await crypto.subtle.exportKey('jwk', publicKey)), kid: 'k1', alg: 'RS256', use: 'sig' };
  const b64 = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
  const sign = async (claims = {}, header = {}) => {
    const h = b64({ alg: 'RS256', kid: 'k1', typ: 'JWT', ...header });
    const p = b64({ iss: 'https://' + team, aud: [aud], email: 'owner@example.test', exp: Math.floor(Date.now() / 1000) + 600, iat: Math.floor(Date.now() / 1000) - 5, ...claims });
    const sig = Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', privateKey, new TextEncoder().encode(h + '.' + p))).toString('base64url');
    return h + '.' + p + '.' + sig;
  };
  return { team, aud, sign, getJwks: async () => ({ keys: [jwk] }) };
}

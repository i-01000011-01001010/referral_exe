// Run with:  node --test test/        (from the repo folder; needs Node 22 or newer)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { handle, cleanContent, housekeeping } from '../src/app.js';
import { makeD1, makeAccess } from './d1-shim.mjs';

const BASE = 'https://referral.test';
const SHARE_N = (() => { const ctx = { window: { PERSON: {} } }; vm.createContext(ctx); vm.runInContext(readFileSync(new URL('../public/content.js', import.meta.url), 'utf8'), ctx); return ctx.window.REFERRAL.questions.filter((q) => q.share).length; })();
const load = () => { const ctx = { window: { PERSON: { name: 'Test Person', short: 'Test', resumeUrl: '', folioUrl: '' } } }; vm.createContext(ctx); vm.runInContext(readFileSync(new URL('../public/content.js', import.meta.url), 'utf8'), ctx); return ctx.window; };
const rid = () => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');
function req(path, { method = 'GET', body, headers = {}, cf = { city: 'Chicago', region: 'IL', country: 'US' }, ua = 'Mozilla/5.0 (iPhone) Mobile Safari' } = {}) {
  const r = new Request(BASE + path, { method, headers: { 'User-Agent': ua, ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  Object.defineProperty(r, 'cf', { value: cf }); return r;
}
async function setup() {
  const acc = await makeAccess(), db = makeD1();
  const env = { DB: db, ADMIN_TZ: 'UTC', ACCESS_TEAM_DOMAIN: acc.team, ACCESS_AUD: acc.aud, ADMIN_EMAILS: 'owner@example.test, other@example.test', ASSETS: { fetch: async () => new Response('asset') } };
  const deps = { getJwks: acc.getJwks, adminHtml: '<script nonce="__NONCE__"></script>' };
  const call = (r) => handle(r, env, { waitUntil() {} }, deps);
  const keeper = async (path, o = {}) => call(req(path, { ...o, headers: { 'Cf-Access-Jwt-Assertion': await acc.sign(o.claims || {}), ...(o.method === 'POST' ? { 'X-Keeper': '1', Origin: BASE } : {}), ...(o.headers || {}) } }));
  const hit = (v, u, k, d, extra = {}) => call(req('/api/hit', { method: 'POST', headers: { Origin: BASE }, body: { v, u, k, d, ...extra }, ...extra.req }));
  return { acc, db, env, call, keeper, hit };
}

test('built-in wording passes its own checks, and no dashes slipped in', () => {
  const w = load(), c = w.REFERRAL;
  const res = cleanContent(JSON.parse(JSON.stringify(c)));
  assert.equal(res.ok, true, res.errors.join(' | '));
  assert.ok(c.questions.length >= 12); assert.ok(c.questions.filter((q) => q.share).length >= 3);
  assert.ok(!/[–—]/.test(readFileSync(new URL('../public/content.js', import.meta.url), 'utf8')));
  c.questions.forEach((q) => { assert.ok(q.tag.length <= 8, q.id); assert.ok(q.b.length <= 260, q.id + ' ' + q.b.length); });
});

test('cleanContent rejects bad edits', () => {
  const base = () => JSON.parse(JSON.stringify(load().REFERRAL));
  let c = base(); c.questions[0].h = 'Yes — always.'; assert.equal(cleanContent(c).ok, false);
  c = base(); c.questions[0].tag = 'WAYTOOLONGTAG'; assert.equal(cleanContent(c).ok, false);
  c = base(); c.questions[1].id = c.questions[0].id; assert.equal(cleanContent(c).ok, false);
  c = base(); c.crashUnasked = ['no number here']; assert.equal(cleanContent(c).ok, false);
  c = base(); c.oracleAnswers[0][2] = 'x'; assert.equal(cleanContent(c).ok, false);
  c = base(); c.fallSeconds = 5; assert.equal(cleanContent(c).ok, false);
  c = base(); c.questions[0].b = 'x'.repeat(300); assert.equal(cleanContent(c).ok, false);
  assert.equal(cleanContent(null).ok, false);
  const ok = cleanContent({ opening: '  Hello   there.  ', evil: '<script>' });
  assert.deepEqual(ok.content, { opening: 'Hello there.' });
});

test('a visit is recorded: open, questions, oracle, landing, resume', async () => {
  const { call, hit, keeper, db } = await setup(), v = rid(), u = rid();
  assert.equal((await hit(v, u, 'open', '', { r: 'mail.example.com' })).status, 200);
  for (const q of ['q01', 'q02', 'q03']) assert.equal((await hit(v, u, 'ask', q)).status, 200);
  await hit(v, u, 'oracle'); await hit(v, u, 'tap'); await hit(v, u, 'land', '0'); await hit(v, u, 'again'); await hit(v, u, 'land', '5'); await hit(v, u, 'resume');
  const row = db.raw.prepare('SELECT * FROM visits WHERE id = ?').get(v);
  assert.equal(row.questions, 3); assert.equal(row.oracle, 1); assert.equal(row.oracle_taps, 1); assert.equal(row.landed, 2); assert.equal(row.landed_all, 1);
  assert.equal(row.unasked_last, 5); assert.equal(row.falls, 2); assert.equal(row.resume_clicks, 1);
  assert.equal(row.country, 'US'); assert.equal(row.city, 'Chicago'); assert.equal(row.device, 'phone'); assert.equal(row.referrer, 'mail.example.com'); assert.equal(row.came_back, 0);
  // a second visit from the same browser is "came_back"
  const v2 = rid(); await hit(v2, u, 'open');
  assert.equal(db.raw.prepare('SELECT came_back FROM visits WHERE id = ?').get(v2).came_back, 1);
  assert.equal(db.raw.prepare('SELECT visits FROM visitors WHERE id = ?').get(u).visits, 2);
  // nothing in the tables looks like an address
  const dump = JSON.stringify(db.raw.prepare('SELECT * FROM visits').all()) + JSON.stringify(db.raw.prepare('SELECT * FROM visitors').all());
  assert.ok(!/\d+\.\d+\.\d+\.\d+/.test(dump));
});

test('the visit endpoint refuses junk, other sites and bots, and caps a flood', async () => {
  const { call, hit, db } = await setup(), v = rid(), u = rid();
  assert.equal((await hit('short', u, 'open')).status, 400);
  assert.equal((await hit(v, u, 'delete')).status, 400);
  assert.equal((await hit(v, u, 'ask', 'bogus')).status, 400);
  assert.equal((await call(req('/api/hit', { method: 'POST', headers: { Origin: 'https://evil.test' }, body: { v, u, k: 'open' } }))).status, 403);
  assert.equal((await call(req('/api/hit', { method: 'POST', body: { v, u, k: 'open' } }))).status, 403);
  const bot = await call(req('/api/hit', { method: 'POST', headers: { Origin: BASE }, body: { v, u, k: 'open' }, ua: 'Slackbot-LinkExpanding 1.0' }));
  assert.equal((await bot.json()).skipped, true);
  assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM visits').get().n, 0);
  await hit(v, u, 'open'); let last = 200;
  for (let i = 0; i < 420 && last === 200; i++) last = (await hit(v, u, 'tap')).status;
  assert.equal(last, 429);
});

test('the keeper area refuses everyone without a valid Access token', async () => {
  const { acc, call, keeper, env } = await setup();
  assert.equal((await call(req('/admin'))).status, 401);
  assert.equal((await call(req('/api/admin/me'))).status, 401);
  assert.equal((await keeper('/api/admin/me', { claims: { aud: ['someone-else'] } })).status, 401);
  assert.equal((await keeper('/api/admin/me', { claims: { iss: 'https://evil.cloudflareaccess.com' } })).status, 401);
  assert.equal((await keeper('/api/admin/me', { claims: { exp: Math.floor(Date.now() / 1000) - 3600 } })).status, 401);
  assert.equal((await keeper('/api/admin/me', { claims: { email: 'stranger@example.test' } })).status, 401);
  assert.equal((await keeper('/api/admin/me', { claims: { email: '' } })).status, 401);
  const good = await keeper('/api/admin/me'); assert.equal(good.status, 200); assert.equal((await good.json()).email, 'owner@example.test');
  // a token signed by some other key, and a "none" token
  const forged = (await acc.sign({})).split('.'); forged[2] = forged[2].slice(0, 20) + (forged[2][20] === 'A' ? 'B' : 'A') + forged[2].slice(21);
  assert.equal((await call(req('/api/admin/me', { headers: { 'Cf-Access-Jwt-Assertion': forged.join('.') } }))).status, 401);
  const none = Buffer.from('{"alg":"none","kid":"k1"}').toString('base64url') + '.' + Buffer.from('{"aud":["aud-123"],"email":"owner@example.test"}').toString('base64url') + '.';
  assert.equal((await call(req('/api/admin/me', { headers: { 'Cf-Access-Jwt-Assertion': none } }))).status, 401);
  // not configured: closed, not open
  for (const k of ['ACCESS_TEAM_DOMAIN', 'ACCESS_AUD', 'ADMIN_EMAILS']) {
    const e2 = { ...env, [k]: '' };
    const r = await handle(req('/api/admin/me', { headers: { 'Cf-Access-Jwt-Assertion': await acc.sign() } }), e2, {}, { getJwks: acc.getJwks, adminHtml: '' });
    assert.equal(r.status, 503, k);
  }
});

test('keeper writes need the keeper header and the same origin', async () => {
  const { keeper, acc, call } = await setup();
  const noHeader = await call(req('/api/admin/content/reset', { method: 'POST', headers: { 'Cf-Access-Jwt-Assertion': await acc.sign(), Origin: BASE }, body: {} }));
  assert.equal(noHeader.status, 403);
  const wrongOrigin = await call(req('/api/admin/content/reset', { method: 'POST', headers: { 'Cf-Access-Jwt-Assertion': await acc.sign(), 'X-Keeper': '1', Origin: 'https://evil.test' }, body: {} }));
  assert.equal(wrongOrigin.status, 403);
  assert.equal((await keeper('/api/admin/content/reset', { method: 'POST', body: {} })).status, 200);
});

test('the keeper page is served with a nonce and a strict policy, only after sign-in', async () => {
  const { keeper } = await setup();
  const r = await keeper('/admin'); assert.equal(r.status, 200);
  const csp = r.headers.get('Content-Security-Policy'), html = await r.text(), nonce = /nonce="([^"]+)"/.exec(html)[1];
  assert.ok(csp.includes("'nonce-" + nonce + "'")); assert.ok(csp.includes("default-src 'none'")); assert.ok(csp.includes("frame-ancestors 'none'"));
  assert.equal(r.headers.get('Cache-Control'), 'no-store');
});

test('saving, serving, restoring and resetting the wording', async () => {
  const { keeper, call, db } = await setup();
  assert.equal((await (await call(req('/api/content'))).json()).content, null);
  const c = JSON.parse(JSON.stringify(load().REFERRAL)); c.questions[0].h = 'Yes. Every time.'; c.fallSeconds = 240;
  const bad = await keeper('/api/admin/content', { method: 'POST', body: { content: { ...c, opening: 'Wait – what?' } } }); assert.equal(bad.status, 400);
  const ok = await keeper('/api/admin/content', { method: 'POST', body: { content: c, note: 'first edit' } }); assert.equal(ok.status, 200);
  const live = (await (await call(req('/api/content'))).json()).content; assert.equal(live.questions[0].h, 'Yes. Every time.'); assert.equal(live.fallSeconds, 240);
  c.questions[0].h = 'Yes.'; await keeper('/api/admin/content', { method: 'POST', body: { content: c, note: 'second edit' } });
  const info = await (await keeper('/api/admin/content')).json(); assert.equal(info.versions.length, 2);
  const first = info.versions.find((v) => v.note === 'first edit');
  await keeper('/api/admin/content/restore', { method: 'POST', body: { id: first.id } });
  assert.equal((await (await call(req('/api/content'))).json()).content.questions[0].h, 'Yes. Every time.');
  await keeper('/api/admin/content/reset', { method: 'POST', body: {} });
  assert.equal((await (await call(req('/api/content'))).json()).content, null);
  assert.ok(db.raw.prepare('SELECT COUNT(*) AS n FROM admin_log').get().n >= 4);
  for (let i = 0; i < 45; i++) await keeper('/api/admin/content', { method: 'POST', body: { content: { opening: 'Line ' + i + '.' } } });
  assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM content_versions').get().n, 40);
});

test('activity numbers: days, people, ended, countries, popular questions', async () => {
  const { keeper, hit } = await setup();
  const A = rid(), B = rid();
  let v = rid(); await hit(v, A, 'open'); await hit(v, A, 'ask', 'q01'); await hit(v, A, 'ask', 'q02'); await hit(v, A, 'land', '11');
  v = rid(); await hit(v, A, 'open'); await hit(v, A, 'ask', 'q01');
  v = rid(); await hit(v, B, 'open', '', { req: { cf: { city: 'London', region: 'England', country: 'GB' } } }); await hit(v, B, 'resume');
  const d = await (await keeper('/api/admin/overview?days=7')).json();
  assert.equal(d.totals.visits, 3); assert.equal(d.totals.people, 2); assert.equal(d.totals.questions, 3); assert.equal(d.totals.asked, 2); assert.equal(d.totals.ended, 1); assert.equal(d.totals.resumed, 1); assert.equal(d.totals.came_back, 1);
  assert.equal(d.daily.length, 1); assert.equal(d.daily[0].people, 2);
  assert.deepEqual(d.popular.map((p) => [p.id, p.n]), [['q01', 2], ['q02', 1]]);
  assert.equal(d.countries.find((c) => c.country === 'GB').visits, 1);
  const list = await (await keeper('/api/admin/visits?ended=1')).json(); assert.equal(list.visits.length, 1); assert.equal(list.visits[0].unasked_last, 11);
  const one = await (await keeper('/api/admin/visit?id=' + list.visits[0].id)).json(); assert.deepEqual(one.events.map((e) => e.kind), ['open', 'ask', 'ask', 'land']);
  const people = await (await keeper('/api/admin/visitors')).json(); assert.equal(people.visitors.length, 2);
  assert.equal((await keeper('/api/admin/visits?day=2020-01-01')).status, 200);
  assert.equal((await keeper('/api/admin/visit?id=nope')).status, 400);
  await keeper('/api/admin/visitor/note', { method: 'POST', body: { id: A, note: 'Recruiter, first call' } });
  assert.equal((await (await keeper('/api/admin/visits?visitor=' + A)).json()).visits[0].note, 'Recruiter, first call');
  await keeper('/api/admin/visitor/delete', { method: 'POST', body: { id: A } });
  assert.equal((await (await keeper('/api/admin/visitors')).json()).visitors.length, 1);
});

test('housekeeping drops old visits only', async () => {
  const { hit, db, env } = await setup(), old = rid(), fresh = rid(), u = rid();
  await hit(old, u, 'open'); await hit(fresh, u, 'open');
  db.raw.prepare('UPDATE visits SET started_at = ? WHERE id = ?').run(Date.now() - 400 * 86400000, old);
  await housekeeping({ ...env, RETENTION_DAYS: '365' });
  assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM visits').get().n, 1);
  assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM events WHERE visit_id = ?').get(old).n, 0);
});

test('other paths go to the static site', async () => {
  const { call } = await setup();
  assert.equal(await (await call(req('/index.html'))).text(), 'asset');
  assert.equal((await call(req('/api/nothing'))).status, 404);
});

test('Discord notice: once per visit for the end and for the resume, no personal data, only a real webhook address', async () => {
  const { hit, env, call } = await setup(), sent = [], real = globalThis.fetch;
  globalThis.fetch = async (u, o) => { sent.push([u, JSON.parse(o.body)]); return new Response('', { status: 204 }); };
  try {
    const hook = 'https://discord.com/api/webhooks/123456/abc-DEF_1';
    const e2 = { ...env, DISCORD_WEBHOOK_URL: hook }, v = rid(), u = rid();
    const h2 = (k, d) => handle(req('/api/hit', { method: 'POST', headers: { Origin: BASE }, body: { v, u, k, d } }), e2, { waitUntil() {} }, { getJwks: async () => ({ keys: [] }) });
    await h2('open'); await h2('ask', 'q01'); await h2('land', '12'); await h2('again'); await h2('land', '3'); await h2('resume'); await h2('resume');
    assert.equal(sent.length, 2);
    assert.equal(sent[0][0], hook); assert.match(sent[0][1].content, /Chicago, IL, US reached the end.*1 question, 12 left unasked/); assert.match(sent[0][1].content, /referral\.test\/admin/);
    assert.match(sent[1][1].content, /opened the resume/); assert.deepEqual(sent[0][1].allowed_mentions, { parse: [] });
    const v3 = rid(); await handle(req('/api/hit', { method: 'POST', headers: { Origin: BASE }, body: { v: v3, u, k: 'land', d: '0' } }), { ...env, DISCORD_WEBHOOK_URL: 'https://evil.test/x' }, { waitUntil() {} }, {});
    assert.equal(sent.length, 2);
  } finally { globalThis.fetch = real; }
});

test('share links: made by the keeper, company name checked, share-only lines never go to plain visitors, visits counted per link', async () => {
  const { keeper, call, hit, db, env } = await setup();
  const post = (path, body) => keeper(path, { method: 'POST', body });
  // keeper makes links; bad names are refused
  assert.equal((await post('/api/admin/share', { company: 'Apple\u2014Inc' })).status, 400);
  assert.equal((await post('/api/admin/share', { company: '<b>x</b>' })).status, 400);
  assert.equal((await post('/api/admin/share', { company: '' })).status, 400);
  assert.equal((await post('/api/admin/share', { company: 'x'.repeat(31) })).status, 400);
  const made = await (await post('/api/admin/share', { company: '  Apple   Inc.  ' })).json();
  assert.equal(made.ok, true); assert.match(made.code, /^[abcdefghjkmnpqrstuvwxyz23456789]{5}$/); assert.equal(made.company, 'Apple Inc.');
  const other = await (await post('/api/admin/share', { company: 'Globex' })).json();
  // keeper saves wording that has a share question and a share greeting
  const w = load().REFERRAL, content = JSON.parse(JSON.stringify(w)); content.shareGreeting = 'Hello, hiring team at {company-name}.';
  assert.equal((await post('/api/admin/content', { content })).status, 200);
  // placeholder rules
  const bad = JSON.parse(JSON.stringify(w)); bad.questions[2].h = 'Hello {company-name}.';
  assert.equal((await post('/api/admin/content', { content: bad })).status, 400);
  const typo = JSON.parse(JSON.stringify(w)); typo.questions[0].b = 'x'; typo.questions[0].share = true; typo.questions[0].h = 'About {company}.';
  assert.equal((await post('/api/admin/content', { content: typo })).status, 400);
  assert.equal(cleanContent({ shareGreeting: 'Hello there.' }).ok, false);
  // a plain visitor gets no share lines and no company
  let j = await (await call(req('/api/content'))).json();
  assert.equal(j.share, null); assert.ok(!j.content.shareGreeting); assert.ok(j.content.questions.length && j.content.questions.every((q) => !q.share));
  assert.ok(!JSON.stringify(j).includes('company-name'));
  // a wrong or revoked code is plain too
  j = await (await call(req('/api/content?s=zzzzz'))).json(); assert.equal(j.share, null); assert.ok(!JSON.stringify(j).includes('company-name'));
  // a real code gets the company and the share lines
  j = await (await call(req('/api/content?s=' + made.code.toUpperCase()))).json();
  assert.deepEqual(j.share, { company: 'Apple Inc.' }); assert.equal(j.content.shareGreeting, 'Hello, hiring team at {company-name}.'); assert.equal(j.content.questions.filter((q) => q.share).length, SHARE_N);
  // visits through the link are counted against it, and only a real code counts
  const v = rid(), u = rid(), v2 = rid(), v3 = rid();
  await hit(v, u, 'open', '', { s: made.code }); await hit(v, u, 'ask', 'q14'); await hit(v, u, 'land', '0');
  await hit(v2, rid(), 'open', '', { s: 'zzzzz' }); await hit(v3, rid(), 'open');
  assert.equal(db.raw.prepare('SELECT share_code FROM visits WHERE id = ?').get(v).share_code, made.code);
  assert.equal(db.raw.prepare('SELECT share_code FROM visits WHERE id = ?').get(v2).share_code, null);
  const list = (await (await keeper('/api/admin/shares')).json()).shares, ap = list.find((x) => x.code === made.code), gx = list.find((x) => x.code === other.code);
  assert.equal(ap.visits, 1); assert.equal(ap.questions, 1); assert.equal(ap.ended, 1); assert.equal(gx.visits, 0);
  const vs = (await (await keeper('/api/admin/visits?share=' + made.code)).json()).visits; assert.equal(vs.length, 1); assert.equal(vs[0].company, 'Apple Inc.');
  // the Discord notice names the link, not the visitor
  const sent = [], real = globalThis.fetch; globalThis.fetch = async (url, o) => { sent.push(JSON.parse(o.body)); return new Response('', { status: 204 }); };
  try {
    const e2 = { ...env, DISCORD_WEBHOOK_URL: 'https://discord.com/api/webhooks/123456/abc' }, v4 = rid(), u4 = rid();
    const h2 = (k, d, s) => handle(req('/api/hit', { method: 'POST', headers: { Origin: BASE }, body: { v: v4, u: u4, k, d, s } }), e2, { waitUntil() {} }, {});
    await h2('open', '', made.code); await h2('land', '2');
    assert.match(sent[0].content, /someone on the Apple Inc\. link \(Chicago, IL, US\) reached the end/);
  } finally { globalThis.fetch = real; }
  // revoking turns the link back into the plain site; restoring brings it back
  assert.equal((await post('/api/admin/share/revoke', { code: made.code })).status, 200);
  j = await (await call(req('/api/content?s=' + made.code))).json(); assert.equal(j.share, null); assert.ok(!JSON.stringify(j).includes('company-name'));
  assert.equal((await post('/api/admin/share/revoke', { code: made.code, revoked: false })).status, 200);
  j = await (await call(req('/api/content?s=' + made.code))).json(); assert.equal(j.share.company, 'Apple Inc.');
  assert.equal((await post('/api/admin/share/revoke', { code: 'nope' })).status, 400);
  // the keeper's own reads still show everything
  const adm = await (await keeper('/api/admin/content')).json(); assert.equal(adm.content.questions.filter((q) => q.share).length, SHARE_N);
});

test('the pause-on-questions setting is saved as on or off only', () => {
  assert.equal(cleanContent({ pauseOnQuestions: false }).content.pauseOnQuestions, false);
  assert.equal(cleanContent({ pauseOnQuestions: 'no' }).ok, false);
  assert.equal(load().REFERRAL.pauseOnQuestions, true);
});

test('a share line may use the company placeholder more than once', () => {
  const ok = cleanContent({ questions: [{ id: 'q01', q: 'Fit?', tag: 'FIT', h: 'Hello {company-name}.', b: 'Good for {company-name}, really {company-name}.', share: true }] });
  assert.equal(ok.ok, true, (ok.errors || []).join(' '));
});

test('the visit log switch: off records nothing and tells the page to stop, on brings it back, wrangler setting overrides', async () => {
  const { keeper, call, hit, db, env } = await setup(), post = (path, body) => keeper(path, { method: 'POST', body });
  let j = await (await keeper('/api/admin/settings')).json(); assert.equal(j.tracking, true); assert.equal(j.forced, false);
  assert.equal((await post('/api/admin/settings/tracking', { on: 'no' })).status, 400);
  assert.equal((await post('/api/admin/settings/tracking', { on: false })).status, 200);
  const v = rid(), u = rid(), r = await (await hit(v, u, 'open')).json();
  assert.equal(r.off, true); assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM visits').get().n, 0); assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM visitors').get().n, 0);
  assert.equal((await (await call(req('/api/content'))).json()).tracking, false);
  assert.equal((await (await keeper('/api/admin/settings')).json()).tracking, false);
  assert.equal((await post('/api/admin/settings/tracking', { on: true })).status, 200);
  assert.equal((await (await hit(v, u, 'open')).json()).ok, true); assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM visits').get().n, 1);
  assert.equal((await (await call(req('/api/content'))).json()).tracking, true);
  // the wrangler setting wins, and the keeper's button cannot override it
  const forced = { ...env, TRACKING: 'off' };
  const r2 = await (await handle(req('/api/hit', { method: 'POST', headers: { Origin: BASE }, body: { v: rid(), u, k: 'open' } }), forced, { waitUntil() {} }, {})).json();
  assert.equal(r2.off, true); assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM visits').get().n, 1);
  assert.ok(db.raw.prepare("SELECT 1 AS x FROM admin_log WHERE action = 'visit log turned off'").get());
});

test('visit limits: a daily limit refuses new visits for the rest of the day, a total limit switches the log off, running visits are not cut short', async () => {
  const { keeper, hit, db, env } = await setup(), post = (path, body) => keeper(path, { method: 'POST', body }), count = () => db.raw.prepare('SELECT COUNT(*) AS n FROM visits').get().n;
  assert.equal((await post('/api/admin/settings/limit', { n: 0.5, per: 'day' })).status, 400);
  assert.equal((await post('/api/admin/settings/limit', { n: 5, per: 'week' })).status, 400);
  assert.equal((await post('/api/admin/settings/limit', { n: 2, per: 'day' })).status, 200);
  const sent = [], real = globalThis.fetch; globalThis.fetch = async (u, o) => { sent.push(JSON.parse(o.body).content); return new Response('', { status: 204 }); };
  try {
    const hooked = { ...env, DISCORD_WEBHOOK_URL: 'https://discord.com/api/webhooks/123456/abc' }, u = rid(), v1 = rid(), v2 = rid(), v3 = rid(), v4 = rid();
    const go = (v, k, d, e = env) => handle(req('/api/hit', { method: 'POST', headers: { Origin: BASE }, body: { v, u, k, d } }), e, { waitUntil() {} }, {});
    assert.equal((await (await go(v1, 'open')).json()).ok, true); assert.equal((await (await go(v2, 'open')).json()).ok, true);
    assert.equal((await (await go(v3, 'open', '', hooked)).json()).off, true); assert.equal(count(), 2);
    assert.equal((await (await go(v4, 'open', '', hooked)).json()).off, true); assert.equal(count(), 2);
    assert.equal((await (await go(v1, 'ask', 'q01')).json()).ok, true); assert.equal(db.raw.prepare('SELECT questions FROM visits WHERE id = ?').get(v1).questions, 1);   // a running visit continues
    assert.equal(sent.length, 1); assert.match(sent[0], /daily limit of 2 visits was reached/);
    let st = await (await keeper('/api/admin/settings')).json(); assert.equal(st.limit.n, 2); assert.equal(st.count, 2); assert.equal(st.reached, true); assert.equal(st.tracking, true);
    // raising the limit lets visits in again (the count carries on from what is recorded today)
    assert.equal((await post('/api/admin/settings/limit', { n: 3, per: 'day' })).status, 200);
    assert.equal((await (await go(v3, 'open')).json()).ok, true); assert.equal(count(), 3);
    // a total limit: reaching it switches the log off, and turning it on again is refused until the limit is raised or cleared
    assert.equal((await post('/api/admin/settings/limit', { n: 3, per: 'total' })).status, 200);
    assert.equal((await (await go(v4, 'open', '', hooked)).json()).off, true); assert.equal(count(), 3);
    st = await (await keeper('/api/admin/settings')).json(); assert.equal(st.switch, false); assert.equal(st.tracking, false); assert.equal(st.reached, true);
    assert.match(sent[sent.length - 1], /total limit of 3 visits was reached, so the visit log is now off/);
    assert.equal((await post('/api/admin/settings/tracking', { on: true })).status, 400);
    assert.equal((await post('/api/admin/settings/limit', { n: 10, per: 'total' })).status, 200);
    assert.equal((await post('/api/admin/settings/tracking', { on: true })).status, 200);
    assert.equal((await (await go(v4, 'open')).json()).ok, true); assert.equal(count(), 4);
    assert.equal((await post('/api/admin/settings/limit', { n: 0 })).status, 200);
    st = await (await keeper('/api/admin/settings')).json(); assert.equal(st.limit, null);
    assert.ok(db.raw.prepare("SELECT 1 AS x FROM admin_log WHERE action = 'visit limit reached'").get());
  } finally { globalThis.fetch = real; }
});

test('the shuffle setting is saved as on or off only, and is off by default', () => {
  assert.equal(cleanContent({ shuffleQuestions: true }).content.shuffleQuestions, true);
  assert.equal(cleanContent({ shuffleQuestions: 1 }).ok, false);
  assert.equal(load().REFERRAL.shuffleQuestions, false);
});

test('{name} and {short} are allowed in any line, other placeholders are not', () => {
  const base = () => JSON.parse(JSON.stringify(load().REFERRAL));
  let c = base(); c.intro = 'A reference for {name}.'; c.questions[0].q = 'Would you hire {short}?'; assert.equal(cleanContent(c).ok, true);
  const s = c.questions.find((q) => q.share); s.h = 'Hello {company-name}, meet {short}.'; assert.equal(cleanContent(c).ok, true);
  s.h = 'Hello {bogus}.'; assert.equal(cleanContent(c).ok, false);
});

test('the keeper page script is valid JavaScript', () => {
  const html = readFileSync(new URL('../src/admin.html', import.meta.url), 'utf8');
  const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.ok(scripts.length > 0);
  scripts.forEach((code) => assert.doesNotThrow(() => new vm.Script(code)));
});

// REFERRAL.EXE Worker logic (no bundler needed; index.js wires in the keeper's page and Cloudflare's runtime).
//
//   Public (same site only):
//     GET  /api/content     the keeper's saved wording, or {content:null}; with ?s=code also {share:{company}} and the share-only lines
//     POST /api/hit         { v, u, k, d, r, s }  one visit event (see public/track.js); s is the share code, if any
//   Keeper only (Cloudflare Access in front, and the token checked here too):
//     GET  /admin           the keeper's page
//     GET  /api/admin/me | overview | visits | visit | visitors | content | log | shares | settings
//     POST /api/admin/content | content/reset | content/restore | visitor/delete | visitor/note | share | share/revoke | settings/tracking | settings/limit
//   Everything else is the static site (env.ASSETS).
//
// What is kept about a visitor: a random browser id, an approximate city, region and country (from Cloudflare's own request data),
// the device type, the host of the linking page, and what they did on the page. No IP address, no cookie, no name.

import { checkAccess, fetchJwks } from './access.js';

const KINDS = new Set(['open', 'ask', 'oracle', 'tap', 'land', 'again', 'resume', 'folio']);
const ID = /^[a-f0-9]{24}$/;
const QID = /^q\d{2,4}$/;
const PH = '{company-name}';                          // where a share-only line puts the company name
const SHARE_CODE = /^[a-z2-9]{5}$/;
const CODE_CHARS = 'abcdefghjkmnpqrstuvwxyz23456789';   // no i, l, o, 0, 1
const COMPANY = /^[\p{L}\p{N} .,&'+!()-]{1,30}$/u;
const MAX_SHARES = 500;

/* the visit log switch and limit. The log is on unless the keeper turned it off (settings table) or wrangler.toml says TRACKING = "off".
   The keeper can also set a limit on new visits, per day (starts again tomorrow) or in total (switches the log off for good until turned on).
   Remembered for 30 seconds so a busy day does not cost a database read per event. */
let flag = { at: 0, on: true, limit: null, blockedDay: null };
const forcedOff = (env) => String(env.TRACKING || '').toLowerCase() === 'off';
async function loadState(env, fresh = false) {
  const now = Date.now();
  if (!fresh && now - flag.at < 30000) return flag;
  let on = true, limit = null;
  try {
    const rows = (await env.DB.prepare("SELECT key, value FROM settings WHERE key IN ('tracking', 'limit')").all()).results || [];
    for (const r of rows) {
      if (r.key === 'tracking') on = r.value !== 'off';
      else { try { const l = JSON.parse(r.value); if (l && Number.isInteger(l.n) && l.n > 0 && (l.per === 'day' || l.per === 'total')) limit = l; } catch { /* no limit */ } }
    }
  } catch { /* no table yet: on, no limit */ }
  flag = { at: now, on, limit, blockedDay: flag.blockedDay };
  return flag;
}
async function trackingOn(env, fresh = false) { return !forcedOff(env) && !!env.DB && (await loadState(env, fresh)).on; }
const BOTS = /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|whatsapp|telegram|skype|headless|lighthouse|monitor|curl|wget|python-requests/i;
const EVENT_CAP = 400;          // events kept per visit
const VERSIONS_KEPT = 40;

export function json(obj, status = 200, extra = {}) {
  return new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...extra } });
}

async function readBody(request, max) {
  const len = Number(request.headers.get('Content-Length') || 0);
  if (len > max) return null;
  const text = await request.text();
  if (text.length > max) return null;
  try { const o = JSON.parse(text); return o && typeof o === 'object' && !Array.isArray(o) ? o : null; } catch { return null; }
}

function place(request) {
  const cf = request.cf || {}, s = (v, n) => (typeof v === 'string' && v ? v.slice(0, n) : null);
  return { city: s(cf.city, 80), region: s(cf.region, 80), country: typeof cf.country === 'string' && /^[A-Z]{2}$/.test(cf.country) ? cf.country : null };
}
function deviceOf(ua) { return /iPad|Tablet/i.test(ua) ? 'tablet' : /Mobi|Android|iPhone|iPod/i.test(ua) ? 'phone' : 'desktop'; }
function tzOf(env) { const tz = String(env.ADMIN_TZ || 'UTC'); try { new Intl.DateTimeFormat('en-CA', { timeZone: tz }); return tz; } catch { return 'UTC'; } }
export function dayOf(ms, tz) { return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(ms); }
const clampInt = (v, lo, hi, d) => { const n = parseInt(v, 10); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };

function sameSite(request, url) {
  const origin = request.headers.get('Origin');
  if (origin) return origin === url.origin;
  return request.headers.get('Sec-Fetch-Site') === 'same-origin';
}

/* ------------------------------------------------------------------ */
/* routing                                                              */
/* ------------------------------------------------------------------ */

export async function handle(request, env, ctx, deps = {}) {
  const url = new URL(request.url), path = url.pathname.replace(/\/+$/, '') || '/', method = request.method;
  try {
    if (path === '/api/content' && method === 'GET') return publicContent(env, url);
    if (path === '/api/hit' && method === 'POST') return hit(request, env, url, ctx);
    if (path === '/admin' || path.startsWith('/api/admin')) {
      const who = await checkAccess(request, env, deps.getJwks || fetchJwks);
      if (!who.ok) return path === '/admin' ? new Response(who.reason, { status: who.status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } }) : json({ ok: false, error: who.reason }, who.status);
      if (path === '/admin') return method === 'GET' ? adminPage(deps.adminHtml || '') : json({ ok: false }, 405);
      return admin(request, env, url, path, who.email, method);
    }
    if (path.startsWith('/api/')) return json({ ok: false, error: 'Not found.' }, 404);
    return env.ASSETS.fetch(request);
  } catch (err) {
    console.error('referral error:', err && err.message ? err.message : err);
    return json({ ok: false, error: 'Something went wrong on our side.' }, 500);
  }
}

function adminPage(html) {
  const nonce = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
  return new Response(html.replaceAll('__NONCE__', nonce), {
    headers: {
      'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${nonce}' 'self'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`
    }
  });
}

/* ------------------------------------------------------------------ */
/* public: the wording, and the visit log                               */
/* ------------------------------------------------------------------ */

async function publicContent(env, url) {
  let content = null, share = null;
  if (env.DB) {
    try { const r = await env.DB.prepare('SELECT json, updated_at FROM content WHERE id = 1').first(); if (r) content = JSON.parse(r.json); } catch { /* fall back to the built-in words */ }
    const code = String(url.searchParams.get('s') || '').toLowerCase();
    if (SHARE_CODE.test(code)) {
      try { const s = await env.DB.prepare('SELECT company FROM shares WHERE code = ?1 AND revoked = 0').bind(code).first(); if (s) share = { company: s.company }; } catch { /* plain site */ }
    }
  }
  // the share-only lines never leave the Worker for a plain visitor
  if (!share && content) {
    if (Array.isArray(content.questions)) content.questions = content.questions.filter((q) => !q.share);
    delete content.shareGreeting;
    if (Array.isArray(content.questions) && !content.questions.length) delete content.questions;
  }
  return json({ ok: true, content, share, tracking: await trackingOn(env) }, 200, { 'Cache-Control': share ? 'private, max-age=30' : 'public, max-age=30' });
}

async function hit(request, env, url, ctx) {
  if (!sameSite(request, url)) return json({ ok: false }, 403);
  if (!env.DB || !(await trackingOn(env))) return json({ ok: true, off: true });
  const ua = request.headers.get('User-Agent') || '';
  if (BOTS.test(ua)) return json({ ok: true, skipped: true });
  const b = await readBody(request, 700);
  if (!b || !ID.test(b.v) || !ID.test(b.u) || !KINDS.has(b.k)) return json({ ok: false }, 400);
  let detail = typeof b.d === 'string' ? b.d.slice(0, 40) : '';
  if (b.k === 'ask' && !QID.test(detail)) return json({ ok: false }, 400);
  if (b.k === 'land' && !/^\d{1,2}$/.test(detail)) detail = '';
  if (b.k !== 'ask' && b.k !== 'land') detail = '';
  const now = Date.now(), tz = tzOf(env), db = env.DB;

  // a visit starts with "open"; if that one never arrived, the first event starts it
  const known = await db.prepare('SELECT 1 AS x FROM visits WHERE id = ?1').bind(b.v).first();
  if (!known) {
    // a limit on new visits (the keeper's setting): counted with a small counter, so it never scans the visits table
    const st = await loadState(env), day = dayOf(now, tz);
    if (st.limit) {
      if (st.limit.per === 'day' && st.blockedDay === day) return json({ ok: true, off: true });
      const key = st.limit.per === 'day' ? 'visits:' + day : 'visits:total';
      const c = await db.prepare("INSERT INTO settings (key, value) VALUES (?1, '1') ON CONFLICT(key) DO UPDATE SET value = CAST(CAST(value AS INTEGER) + 1 AS TEXT) RETURNING value").bind(key).first();
      const n = Number(c && c.value);
      if (n > st.limit.n) {
        if (st.limit.per === 'day') flag.blockedDay = day;
        else { await db.prepare("INSERT INTO settings (key, value, updated_at, updated_by) VALUES ('tracking', 'off', ?1, 'limit') ON CONFLICT(key) DO UPDATE SET value = 'off', updated_at = ?1, updated_by = 'limit'").bind(now).run(); flag = { ...flag, on: false, at: now }; }
        if (n === st.limit.n + 1) {      // the first refused visit, once
          const what = st.limit.per === 'day' ? `the daily limit of ${st.limit.n} visits was reached, so new visits are not recorded until tomorrow` : `the total limit of ${st.limit.n} visits was reached, so the visit log is now off`;
          await db.prepare('INSERT INTO admin_log (at, who, action, detail) VALUES (?1, ?2, ?3, ?4)').bind(now, 'limit', 'visit limit reached', what.slice(0, 300)).run();
          if (validHook(env.DISCORD_WEBHOOK_URL)) { const job = ping(env, url, 'REFERRAL.EXE: ' + what + '.'); if (ctx && ctx.waitUntil) ctx.waitUntil(job); else await job; }
        }
        return json({ ok: true, off: true });
      }
    }
    const p = place(request), ref = typeof b.r === 'string' ? b.r.replace(/[^a-zA-Z0-9.:-]/g, '').slice(0, 80) : '';
    const prior = await db.prepare('SELECT 1 AS x FROM visitors WHERE id = ?1').bind(b.u).first();
    await db.batch([
      db.prepare(`INSERT INTO visitors (id, first_seen, last_seen, visits, city, region, country) VALUES (?1, ?2, ?2, 1, ?3, ?4, ?5)
        ON CONFLICT(id) DO UPDATE SET last_seen = ?2, visits = visits + 1, city = COALESCE(?3, city), region = COALESCE(?4, region), country = COALESCE(?5, country)`).bind(b.u, now, p.city, p.region, p.country),
      db.prepare(`INSERT OR IGNORE INTO visits (id, visitor_id, started_at, last_at, day, city, region, country, device, referrer, came_back, share_code)
        VALUES (?1, ?2, ?3, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, (SELECT code FROM shares WHERE code = ?11))`)
        .bind(b.v, b.u, now, dayOf(now, tz), p.city, p.region, p.country, deviceOf(ua), ref || null, prior ? 1 : 0, typeof b.s === 'string' && SHARE_CODE.test(b.s) ? b.s : null)
    ]);
  }
  const bump = { ask: 'questions = questions + 1', oracle: 'oracle = 1', tap: 'oracle_taps = oracle_taps + 1', again: 'falls = falls + 1', resume: 'resume_clicks = resume_clicks + 1', folio: 'last_at = ?2',
    land: 'landed = landed + 1, landed_all = landed_all + ' + (detail === '0' ? 1 : 0) + ', unasked_last = ' + (detail === '' ? 'NULL' : Number(detail)), open: 'last_at = ?2' }[b.k];
  const up = await db.prepare(`UPDATE visits SET last_at = ?2, events = events + 1, ${bump} WHERE id = ?1 AND events < ${EVENT_CAP}`).bind(b.v, now).run();
  if (!up.meta || !up.meta.changes) return json({ ok: false, error: 'Slow down.' }, 429);
  await db.batch([
    db.prepare('INSERT INTO events (visit_id, at, kind, detail) VALUES (?1, ?2, ?3, ?4)').bind(b.v, now, b.k, detail || null),
    db.prepare('UPDATE visitors SET last_seen = ?2 WHERE id = ?1').bind(b.u, now)
  ]);
  if ((b.k === 'land' || b.k === 'resume') && validHook(env.DISCORD_WEBHOOK_URL)) {
    const v = await db.prepare('SELECT landed, resume_clicks, questions, unasked_last, city, region, country, (SELECT company FROM shares WHERE code = visits.share_code) AS company FROM visits WHERE id = ?1').bind(b.v).first();
    const first = v && (b.k === 'land' ? v.landed === 1 : v.resume_clicks === 1);   // once per visit for each
    if (first) { const job = notify(env, url, b.k, v); if (ctx && ctx.waitUntil) ctx.waitUntil(job); else await job; }
  }
  return json({ ok: true });
}

const validHook = (u) => typeof u === 'string' && /^https:\/\/(discord|discordapp)\.com\/api\/webhooks\/\d+\/[\w-]+$/.test(u);

async function ping(env, url, text) {
  try {
    await fetch(env.DISCORD_WEBHOOK_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(4000),
      body: JSON.stringify({ username: 'REFERRAL.EXE', allowed_mentions: { parse: [] }, content: text + '\n' + url.origin + '/admin' }) });
  } catch { /* a missed notice never breaks the visit log */ }
}

/** a short Discord notice: where from, how far they got, and a link to the keeper's page. Never names or addresses. */
async function notify(env, url, kind, v) {
  const where = [v.city, v.region, v.country].filter(Boolean).join(', ') || 'somewhere unknown';
  const who = v.company ? `someone on the ${v.company} link (${where})` : `a visitor from ${where}`;
  const text = kind === 'land'
    ? `REFERRAL.EXE: ${who} reached the end. They asked ${v.questions} question${v.questions === 1 ? '' : 's'}${v.unasked_last === 0 ? ' (all of them)' : v.unasked_last != null ? `, ${v.unasked_last} left unasked` : ''}.`
    : `REFERRAL.EXE: ${who} opened the resume after ${v.questions} question${v.questions === 1 ? '' : 's'}.`;
  try {
    await fetch(env.DISCORD_WEBHOOK_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(4000),
      body: JSON.stringify({ username: 'REFERRAL.EXE', allowed_mentions: { parse: [] }, content: text + '\n' + url.origin + '/admin' }) });
  } catch { /* a missed notice never breaks the visit log */ }
}

/* ------------------------------------------------------------------ */
/* the wording: checking what the keeper saves                          */
/* ------------------------------------------------------------------ */

const DASH = /[–—]/;
const CTRL = /[\u0000-\u001f\u007f]/;

/** Check and tidy the keeper's wording. Returns { ok, content, errors }. Unknown keys are dropped. */
export function cleanContent(raw) {
  const errors = [], out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, content: null, errors: ['Nothing to save.'] };
  const text = (v, label, max, { allowEmpty = false, share = false } = {}) => {
    if (typeof v !== 'string') { errors.push(label + ' must be text.'); return null; }
    const t = v.replace(/\s+/g, ' ').trim();
    if (!t && !allowEmpty) { errors.push(label + ' is empty.'); return null; }
    if (t.length > max) { errors.push(label + ' is too long (' + t.length + ' of ' + max + ').'); return null; }
    if (DASH.test(t)) { errors.push(label + ' has an em or en dash. Use a comma, a full stop or a hyphen.'); return null; }
    if (CTRL.test(t)) { errors.push(label + ' has a control character.'); return null; }
    const bad = t.split(PH).join('').split('{name}').join('').split('{short}').join('').match(/\{[^}]*\}/g);
    if (share) { if (bad) { errors.push(label + ' has ' + bad[0] + '. The placeholders are ' + PH + ', {name} and {short}.'); return null; } }
    else if (t.indexOf(PH) >= 0) { errors.push(label + ' uses ' + PH + ', which only works in a share link question or the share link greeting.'); return null; }
    return t;
  };
  const list = (v, label, min, max, itemMax, need) => {
    if (!Array.isArray(v) || v.length < min || v.length > max) { errors.push(label + ' needs ' + min + ' to ' + max + ' lines.'); return null; }
    const arr = v.map((x, i) => text(x, label + ' ' + (i + 1), itemMax));
    if (need) arr.forEach((x, i) => { if (x && x.indexOf(need) < 0) errors.push(label + ' ' + (i + 1) + ' must contain ' + need); });
    return arr.every((x) => x !== null) ? arr : null;
  };
  const one = (k, label, max) => { if (raw[k] === undefined) return; const t = text(raw[k], label, max); if (t !== null) out[k] = t; };
  one('opening', 'Opening line', 160); one('intro', 'Intro line', 200); one('oracleIntro', 'Oracle intro', 260);
  if (raw.shareGreeting !== undefined && raw.shareGreeting !== '') {
    const t = text(raw.shareGreeting, 'Share link greeting', 240, { share: true });
    if (t !== null && t.indexOf(PH) < 0) errors.push('Share link greeting must contain ' + PH + '.'); else if (t !== null) out.shareGreeting = t;
  }
  if (raw.greetings !== undefined) {
    if (!raw.greetings || typeof raw.greetings !== 'object') errors.push('Greetings must be a set of lines.');
    else { out.greetings = {}; for (const k of ['morning', 'afternoon', 'evening', 'night', 'monday', 'friday', 'weekend']) if (raw.greetings[k] !== undefined) { const t = text(raw.greetings[k], 'Greeting ' + k, 240); if (t !== null) out.greetings[k] = t; } }
  }
  const L = (k, label, min, max, item, need) => { if (raw[k] !== undefined) { const a = list(raw[k], label, min, max, item, need); if (a) out[k] = a; } };
  L('followups', 'Follow-up', 1, 12, 160); L('oracleReprompts', 'Oracle prompt', 1, 12, 120);
  L('crashUnasked', 'Landing (unasked)', 1, 8, 200, '{n}'); L('crashAll', 'Landing (all asked)', 1, 8, 200);
  if (raw.oracleAnswers !== undefined) {
    const a = raw.oracleAnswers;
    if (!Array.isArray(a) || a.length < 1 || a.length > 40) errors.push('Oracle answers need 1 to 40 entries.');
    else {
      const res = a.map((e, i) => {
        if (!Array.isArray(e)) { errors.push('Oracle answer ' + (i + 1) + ' is not a set.'); return null; }
        const h = text(e[0], 'Oracle answer ' + (i + 1) + ' headline', 60), bd = text(e[1], 'Oracle answer ' + (i + 1) + ' text', 160, { allowEmpty: true });
        if (e[2] !== 'y' && e[2] !== 'm') errors.push('Oracle answer ' + (i + 1) + ' must be yes or maybe.');
        return h !== null && bd !== null && (e[2] === 'y' || e[2] === 'm') ? [h, bd, e[2]] : null;
      });
      if (res.every(Boolean)) out.oracleAnswers = res;
    }
  }
  if (raw.questions !== undefined) {
    const q = raw.questions;
    if (!Array.isArray(q) || q.length < 1 || q.length > 40) errors.push('Questions need 1 to 40 entries.');
    else {
      const seen = new Set();
      const res = q.map((e, i) => {
        const n = 'Question ' + (i + 1);
        if (!e || typeof e !== 'object') { errors.push(n + ' is not a set.'); return null; }
        if (typeof e.id !== 'string' || !QID.test(e.id)) { errors.push(n + ' has a bad id.'); return null; }
        if (seen.has(e.id)) { errors.push(n + ' repeats the id ' + e.id + '.'); return null; }
        seen.add(e.id);
        const sh = e.share === true, o = { share: sh };
        const qq = text(e.q, n + ' button', 120, o), tag = text(e.tag, n + ' tag', 8), h = text(e.h, n + ' headline', 90, o), bd = text(e.b, n + ' answer', 260, { allowEmpty: true, share: sh });
        if (tag !== null && !/^[A-Za-z0-9 .!?'&+-]{1,8}$/.test(tag)) { errors.push(n + ' tag can only use letters, numbers and a few marks.'); return null; }
        return qq !== null && tag !== null && h !== null && bd !== null ? (sh ? { id: e.id, q: qq, tag: tag.toUpperCase(), h, b: bd, share: true } : { id: e.id, q: qq, tag: tag.toUpperCase(), h, b: bd }) : null;
      });
      if (res.every(Boolean)) out.questions = res;
    }
  }
  if (raw.shuffleQuestions !== undefined) { if (typeof raw.shuffleQuestions !== 'boolean') errors.push('The shuffle setting must be on or off.'); else out.shuffleQuestions = raw.shuffleQuestions; }
  if (raw.pauseOnQuestions !== undefined) { if (typeof raw.pauseOnQuestions !== 'boolean') errors.push('The pause setting must be on or off.'); else out.pauseOnQuestions = raw.pauseOnQuestions; }
  if (raw.fallSeconds !== undefined) {
    const n = raw.fallSeconds;
    if (typeof n !== 'number' || !Number.isFinite(n) || n < 60 || n > 900) errors.push('The fall must be between 60 and 900 seconds.'); else out.fallSeconds = Math.round(n);
  }
  if (!errors.length && !Object.keys(out).length) errors.push('Nothing to save.');
  return { ok: errors.length === 0, content: errors.length ? null : out, errors };
}

/* ------------------------------------------------------------------ */
/* the keeper's endpoints                                               */
/* ------------------------------------------------------------------ */

async function admin(request, env, url, path, email, method) {
  if (!env.DB) return json({ ok: false, error: 'The database is not connected.' }, 503);
  const post = method === 'POST';
  if (post) {
    const origin = request.headers.get('Origin');
    if (request.headers.get('X-Keeper') !== '1' || (origin && origin !== url.origin)) return json({ ok: false, error: 'Not from here.' }, 403);   // a second lock against other websites
  } else if (method !== 'GET') return json({ ok: false, error: 'Method not allowed.' }, 405);

  const db = env.DB, now = Date.now(), tz = tzOf(env), q = url.searchParams, sub = path.replace('/api/admin', '') || '/';
  const body = post ? (await readBody(request, 70000)) || {} : {};
  const log = (action, detail) => db.prepare('INSERT INTO admin_log (at, who, action, detail) VALUES (?1, ?2, ?3, ?4)').bind(now, email, action, String(detail || '').slice(0, 300)).run();
  const all = async (sql, ...args) => (await db.prepare(sql).bind(...args).all()).results || [];

  if (sub === '/me') return json({ ok: true, email, tz });

  if (sub === '/overview') {
    const days = clampInt(q.get('days'), 1, 365, 30), from = dayOf(now - (days - 1) * 86400000, tz), sinceMs = now - days * 86400000;
    const sel = `COUNT(*) AS visits, COUNT(DISTINCT visitor_id) AS people, COALESCE(SUM(questions),0) AS questions, COALESCE(SUM(questions > 0),0) AS asked,
      COALESCE(SUM(questions >= 4),0) AS asked4, COALESCE(SUM(oracle > 0),0) AS oracle, COALESCE(SUM(landed > 0),0) AS ended, COALESCE(SUM(landed_all > 0),0) AS ended_all,
      COALESCE(SUM(resume_clicks > 0),0) AS resumed, COALESCE(SUM(came_back),0) AS came_back`;
    const [tot, daily, countries, cities, popular, devices, refs] = await Promise.all([
      db.prepare(`SELECT ${sel} FROM visits WHERE day >= ?1`).bind(from).first(),
      all(`SELECT day, ${sel} FROM visits WHERE day >= ?1 GROUP BY day ORDER BY day DESC`, from),
      all(`SELECT country, COUNT(*) AS visits, COUNT(DISTINCT visitor_id) AS people, COALESCE(SUM(landed > 0),0) AS ended FROM visits WHERE day >= ?1 GROUP BY country ORDER BY visits DESC LIMIT 15`, from),
      all(`SELECT city, region, country, COUNT(*) AS visits FROM visits WHERE day >= ?1 AND city IS NOT NULL GROUP BY city, region, country ORDER BY visits DESC LIMIT 15`, from),
      all(`SELECT detail AS id, COUNT(*) AS n FROM events WHERE kind = 'ask' AND at >= ?1 GROUP BY detail ORDER BY n DESC`, sinceMs),
      all(`SELECT device, COUNT(*) AS visits FROM visits WHERE day >= ?1 GROUP BY device ORDER BY visits DESC`, from),
      all(`SELECT referrer, COUNT(*) AS visits FROM visits WHERE day >= ?1 AND referrer IS NOT NULL GROUP BY referrer ORDER BY visits DESC LIMIT 10`, from)
    ]);
    return json({ ok: true, days, from, tz, totals: tot, daily, countries, cities, popular, devices, referrers: refs });
  }

  if (sub === '/visits') {
    const limit = clampInt(q.get('limit'), 1, 100, 40), offset = clampInt(q.get('offset'), 0, 100000, 0);
    const where = [], args = [];
    const day = q.get('day') || ''; if (/^\d{4}-\d{2}-\d{2}$/.test(day)) { where.push('v.day = ?'); args.push(day); }
    const country = q.get('country') || ''; if (/^[A-Za-z]{2}$/.test(country)) { where.push('v.country = ?'); args.push(country.toUpperCase()); }
    const vid = q.get('visitor') || ''; if (ID.test(vid)) { where.push('v.visitor_id = ?'); args.push(vid); }
    const sc = q.get('share') || ''; if (SHARE_CODE.test(sc)) { where.push('v.share_code = ?'); args.push(sc); }
    const ended = q.get('ended'); if (ended === '1') where.push('v.landed > 0'); else if (ended === '0') where.push('v.landed = 0');
    const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const rows = await all(`SELECT v.*, vi.visits AS visitor_visits, vi.note AS note, sh.company AS company FROM visits v LEFT JOIN visitors vi ON vi.id = v.visitor_id LEFT JOIN shares sh ON sh.code = v.share_code ${w} ORDER BY v.started_at DESC LIMIT ? OFFSET ?`, ...args, limit + 1, offset);
    return json({ ok: true, visits: rows.slice(0, limit), more: rows.length > limit });
  }

  if (sub === '/visit') {
    const id = q.get('id') || ''; if (!ID.test(id)) return json({ ok: false, error: 'Bad id.' }, 400);
    const v = await db.prepare('SELECT v.*, sh.company AS company FROM visits v LEFT JOIN shares sh ON sh.code = v.share_code WHERE v.id = ?1').bind(id).first();
    if (!v) return json({ ok: false, error: 'Not found.' }, 404);
    return json({ ok: true, visit: v, events: await all('SELECT at, kind, detail FROM events WHERE visit_id = ?1 ORDER BY id', id) });
  }

  if (sub === '/visitors') {
    const limit = clampInt(q.get('limit'), 1, 100, 40), offset = clampInt(q.get('offset'), 0, 100000, 0);
    const rows = await all(`SELECT vi.*, (SELECT COALESCE(SUM(questions),0) FROM visits WHERE visitor_id = vi.id) AS questions,
      (SELECT COALESCE(SUM(landed > 0),0) FROM visits WHERE visitor_id = vi.id) AS ended, (SELECT COALESCE(SUM(oracle > 0),0) FROM visits WHERE visitor_id = vi.id) AS oracle
      FROM visitors vi ORDER BY vi.last_seen DESC LIMIT ? OFFSET ?`, limit + 1, offset);
    return json({ ok: true, visitors: rows.slice(0, limit), more: rows.length > limit });
  }

  if (sub === '/content' && !post) {
    const cur = await db.prepare('SELECT json, updated_at, updated_by FROM content WHERE id = 1').first();
    const versions = await all('SELECT id, at, who, note FROM content_versions ORDER BY id DESC LIMIT 40');
    return json({ ok: true, content: cur ? JSON.parse(cur.json) : null, updated_at: cur ? cur.updated_at : null, updated_by: cur ? cur.updated_by : null, versions });
  }

  if (sub === '/settings') {
    const st = await loadState(env, true);
    let count = 0;
    if (st.limit) { const c = await db.prepare('SELECT value FROM settings WHERE key = ?1').bind(st.limit.per === 'day' ? 'visits:' + dayOf(now, tz) : 'visits:total').first(); count = c ? Number(c.value) || 0 : 0; }
    return json({ ok: true, tracking: st.on && !forcedOff(env), switch: st.on, forced: forcedOff(env), limit: st.limit, count: st.limit ? Math.min(count, st.limit.n) : 0, reached: !!(st.limit && count >= st.limit.n) });
  }

  if (sub === '/shares') {
    const rows = await all(`SELECT s.code, s.company, s.created_at, s.created_by, s.revoked,
      (SELECT COUNT(*) FROM visits WHERE share_code = s.code) AS visits, (SELECT COUNT(DISTINCT visitor_id) FROM visits WHERE share_code = s.code) AS people,
      (SELECT COALESCE(SUM(questions),0) FROM visits WHERE share_code = s.code) AS questions, (SELECT COALESCE(SUM(oracle > 0),0) FROM visits WHERE share_code = s.code) AS oracle,
      (SELECT COALESCE(SUM(landed > 0),0) FROM visits WHERE share_code = s.code) AS ended, (SELECT COALESCE(SUM(resume_clicks > 0),0) FROM visits WHERE share_code = s.code) AS resumed,
      (SELECT MAX(last_at) FROM visits WHERE share_code = s.code) AS last_at FROM shares s ORDER BY s.created_at DESC`);
    return json({ ok: true, shares: rows });
  }

  if (sub === '/log') {
    return json({ ok: true, log: await all('SELECT at, who, action, detail FROM admin_log ORDER BY id DESC LIMIT 100') });
  }

  if (post && sub === '/content') {
    const res = cleanContent(body.content);
    if (!res.ok) return json({ ok: false, error: res.errors.slice(0, 8).join(' '), errors: res.errors }, 400);
    const text = JSON.stringify(res.content), note = typeof body.note === 'string' ? body.note.slice(0, 120) : '';
    if (text.length > 60000) return json({ ok: false, error: 'That is too much text to save.' }, 400);
    await saveContent(db, text, email, now, note || 'Saved');
    await log('content saved', note);
    return json({ ok: true, content: res.content });
  }
  if (post && sub === '/content/reset') {
    await db.batch([db.prepare('DELETE FROM content WHERE id = 1'), db.prepare('INSERT INTO content_versions (at, who, note, json) VALUES (?1, ?2, ?3, ?4)').bind(now, email, 'Went back to the built-in words', 'null')]);
    await log('content reset', '');
    return json({ ok: true });
  }
  if (post && sub === '/content/restore') {
    const v = await db.prepare('SELECT json FROM content_versions WHERE id = ?1').bind(clampInt(body.id, 1, 1e12, 0)).first();
    if (!v) return json({ ok: false, error: 'No such version.' }, 404);
    if (v.json === 'null') { await db.prepare('DELETE FROM content WHERE id = 1').run(); await log('content restored', 'built-in words'); return json({ ok: true, content: null }); }
    const res = cleanContent(JSON.parse(v.json));
    if (!res.ok) return json({ ok: false, error: 'That version no longer passes the checks: ' + res.errors.slice(0, 3).join(' ') }, 400);
    await saveContent(db, JSON.stringify(res.content), email, now, 'Restored an earlier version');
    await log('content restored', String(body.id));
    return json({ ok: true, content: res.content });
  }
  if (post && sub === '/settings/tracking') {
    if (typeof body.on !== 'boolean') return json({ ok: false, error: 'Say on or off.' }, 400);
    if (body.on) {
      const st = await loadState(env, true);
      if (st.limit && st.limit.per === 'total') { const c = await db.prepare("SELECT value FROM settings WHERE key = 'visits:total'").first(); if (c && Number(c.value) >= st.limit.n) return json({ ok: false, error: 'The total limit has been reached. Raise or clear the limit first.' }, 400); }
    }
    await db.prepare("INSERT INTO settings (key, value, updated_at, updated_by) VALUES ('tracking', ?1, ?2, ?3) ON CONFLICT(key) DO UPDATE SET value = ?1, updated_at = ?2, updated_by = ?3").bind(body.on ? 'on' : 'off', now, email).run();
    flag = { ...flag, at: now, on: body.on };
    await log('visit log ' + (body.on ? 'turned on' : 'turned off'), '');
    return json({ ok: true });
  }
  if (post && sub === '/settings/limit') {
    const n = body.n, per = body.per;
    if (n === 0) {
      await db.batch([db.prepare("DELETE FROM settings WHERE key = 'limit' OR key LIKE 'visits:%'")]);
      flag = { ...flag, at: now, limit: null, blockedDay: null };
      await log('visit limit cleared', '');
      return json({ ok: true });
    }
    if (!Number.isInteger(n) || n < 1 || n > 10000000 || (per !== 'day' && per !== 'total')) return json({ ok: false, error: 'The limit needs a whole number from 1 to 10,000,000, per day or in total.' }, 400);
    const day = dayOf(now, tz), have = per === 'day' ? await db.prepare('SELECT COUNT(*) AS n FROM visits WHERE day = ?1').bind(day).first() : await db.prepare('SELECT COUNT(*) AS n FROM visits').first();
    const key = per === 'day' ? 'visits:' + day : 'visits:total';
    await db.batch([
      db.prepare('DELETE FROM settings WHERE key LIKE \'visits:%\''),
      db.prepare("INSERT INTO settings (key, value) VALUES (?1, ?2)").bind(key, String(have ? have.n : 0)),
      db.prepare("INSERT INTO settings (key, value, updated_at, updated_by) VALUES ('limit', ?1, ?2, ?3) ON CONFLICT(key) DO UPDATE SET value = ?1, updated_at = ?2, updated_by = ?3").bind(JSON.stringify({ n, per }), now, email)
    ]);
    flag = { ...flag, at: now, limit: { n, per }, blockedDay: null };
    await log('visit limit set', n + ' ' + per);
    return json({ ok: true });
  }
  if (post && sub === '/share') {
    const company = typeof body.company === 'string' ? body.company.replace(/\s+/g, ' ').trim() : '';
    if (!COMPANY.test(company) || DASH.test(company)) return json({ ok: false, error: 'The company name needs 1 to 30 characters: letters, numbers, spaces and . , & \' + ! ( ) -. No long dashes.' }, 400);
    const n = await db.prepare('SELECT COUNT(*) AS n FROM shares').first();
    if (n && n.n >= MAX_SHARES) return json({ ok: false, error: 'That is a lot of links. Revoke some first.' }, 400);
    let code = null;
    for (let i = 0; i < 8 && !code; i++) {
      const bytes = crypto.getRandomValues(new Uint8Array(5)), c = Array.from(bytes, (x) => CODE_CHARS[x % CODE_CHARS.length]).join('');   // 256 is not a multiple of 31: a negligible bias, and the code is not a secret key
      if (!(await db.prepare('SELECT 1 AS x FROM shares WHERE code = ?1').bind(c).first())) code = c;
    }
    if (!code) return json({ ok: false, error: 'Could not make a code. Try again.' }, 500);
    await db.prepare('INSERT INTO shares (code, company, created_at, created_by) VALUES (?1, ?2, ?3, ?4)').bind(code, company, now, email).run();
    await log('share link made', code + ' ' + company);
    return json({ ok: true, code, company });
  }
  if (post && sub === '/share/revoke') {
    const code = String(body.code || '');
    if (!SHARE_CODE.test(code)) return json({ ok: false, error: 'Bad code.' }, 400);
    const r = await db.prepare('UPDATE shares SET revoked = ?2 WHERE code = ?1').bind(code, body.revoked === false ? 0 : 1).run();
    if (!r.meta || !r.meta.changes) return json({ ok: false, error: 'No such link.' }, 404);
    await log(body.revoked === false ? 'share link restored' : 'share link revoked', code);
    return json({ ok: true });
  }
  if (post && sub === '/visitor/note') {
    if (!ID.test(body.id)) return json({ ok: false, error: 'Bad id.' }, 400);
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 200) : '';
    await db.prepare('UPDATE visitors SET note = ?2 WHERE id = ?1').bind(body.id, note || null).run();
    await log('visitor note', body.id.slice(0, 8));
    return json({ ok: true });
  }
  if (post && sub === '/visitor/delete') {
    if (!ID.test(body.id)) return json({ ok: false, error: 'Bad id.' }, 400);
    await db.batch([
      db.prepare('DELETE FROM events WHERE visit_id IN (SELECT id FROM visits WHERE visitor_id = ?1)').bind(body.id),
      db.prepare('DELETE FROM visits WHERE visitor_id = ?1').bind(body.id),
      db.prepare('DELETE FROM visitors WHERE id = ?1').bind(body.id)
    ]);
    await log('visitor deleted', body.id.slice(0, 8));
    return json({ ok: true });
  }
  return json({ ok: false, error: 'Not found.' }, 404);
}

async function saveContent(db, text, email, now, note) {
  await db.batch([
    db.prepare('INSERT INTO content (id, json, updated_at, updated_by) VALUES (1, ?1, ?2, ?3) ON CONFLICT(id) DO UPDATE SET json = ?1, updated_at = ?2, updated_by = ?3').bind(text, now, email),
    db.prepare('INSERT INTO content_versions (at, who, note, json) VALUES (?1, ?2, ?3, ?4)').bind(now, email, note, text),
    db.prepare(`DELETE FROM content_versions WHERE id NOT IN (SELECT id FROM content_versions ORDER BY id DESC LIMIT ${VERSIONS_KEPT})`)
  ]);
}

/** once a day: drop visit records older than RETENTION_DAYS (default 365) */
export async function housekeeping(env) {
  if (!env.DB) return;
  const days = clampInt(env.RETENTION_DAYS, 30, 3650, 365), cut = Date.now() - days * 86400000;
  await env.DB.batch([
    env.DB.prepare('DELETE FROM events WHERE visit_id IN (SELECT id FROM visits WHERE started_at < ?1)').bind(cut),
    env.DB.prepare('DELETE FROM visits WHERE started_at < ?1').bind(cut),
    env.DB.prepare('DELETE FROM visitors WHERE last_seen < ?1 AND id NOT IN (SELECT visitor_id FROM visits)').bind(cut),
    env.DB.prepare('DELETE FROM admin_log WHERE at < ?1').bind(cut),
    env.DB.prepare("DELETE FROM settings WHERE key LIKE 'visits:2%' AND key < ?1").bind('visits:' + dayOf(Date.now() - 3 * 86400000, tzOf(env)))
  ]);
}

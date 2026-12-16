/* REFERRAL.EXE visit log (client side).
 *
 * What it sends to this site's own Worker (/api/hit), and nothing else, to nobody else:
 *   - a random id for this browser (kept in localStorage, no cookie) and a random id for this page load
 *   - what happened: opened, asked a question (its id), reached oracle mode, tapped the oracle, landed, fell again, opened the resume
 *   - the host of the page that linked here (not the full address)
 *   - the share link code, if the page was opened from one (the Worker looks up which link it is; the company name never reaches the logs from here)
 * The Worker adds an approximate city, region and country from the request. No IP address is stored.
 *
 * Off for everyone when the keeper turns the visit log off (the Worker answers {off:true} and this stops sending).
 * Off for one visitor when: the browser says Do Not Track or Global Privacy Control, or the owner opened the page once with ?notrack=1
 * (that is remembered on that browser; ?notrack=0 turns it back on).
 */
(function () {
  'use strict';
  const LS = (() => { try { return window.localStorage; } catch (e) { return null; } })();
  const get = k => { try { return LS && LS.getItem(k); } catch (e) { return null; } };
  const set = (k, v) => { try { if (LS) LS.setItem(k, v); } catch (e) { } };
  const del = k => { try { if (LS) LS.removeItem(k); } catch (e) { } };
  const flag = new URLSearchParams(location.search).get('notrack');
  if (flag === '1') set('rx.notrack', '1'); else if (flag === '0') del('rx.notrack');
  const off = get('rx.notrack') === '1' || navigator.doNotTrack === '1' || navigator.globalPrivacyControl === true || location.protocol === 'file:';

  const rid = () => { const a = new Uint8Array(12); (window.crypto || {}).getRandomValues ? crypto.getRandomValues(a) : a.forEach((_, i) => { a[i] = Math.random() * 256; }); return Array.from(a, b => b.toString(16).padStart(2, '0')).join(''); };
  let vid = get('rx.vid');
  if (!vid || !/^[a-f0-9]{24}$/.test(vid)) { vid = rid(); set('rx.vid', vid); }
  const visit = rid();
  // a share link (?s=abcde): lets the Worker tell the keeper which link a visit came in through
  const share = (new URLSearchParams(location.search).get('s') || '').toLowerCase();
  const shareCode = /^[a-z2-9]{5}$/.test(share) ? share : undefined;
  let refHost = '';
  try { const u = new URL(document.referrer); if (u.host && u.host !== location.host) refHost = u.host.slice(0, 80); } catch (e) { }

  let stopped = false;      // the keeper turned the visit log off: the Worker said so, so stop sending
  function hit(kind, detail) {
    if (off || stopped) return;
    try {
      fetch('/api/hit', {
        method: 'POST', keepalive: true, credentials: 'omit', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ v: visit, u: vid, k: kind, d: detail == null ? '' : String(detail).slice(0, 40), r: kind === 'open' ? refHost : undefined, s: shareCode })
      }).then(r => r.json()).then(j => { if (j && j.off) stopped = true; }).catch(() => { });
    } catch (e) { }
  }
  window.RTrack = { hit, off: () => off || stopped, stop: () => { stopped = true; } };
  hit('open');
})();

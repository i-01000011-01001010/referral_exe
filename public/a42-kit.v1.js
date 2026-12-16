/*!
 * A42 KIT v1  ·  shared 16-bit toolkit for a42.co interactive pieces
 * Game by i-01000011-01001010  ·  https://i-01000011-01001010.dev/
 *
 * ---------------------------------------------------------------------------
 * WHAT THIS IS
 * ---------------------------------------------------------------------------
 * One plain script (no build step, no dependencies, no network requests) that
 * gives every a42.co page the same look, sound and plumbing:
 *
 *   A42.stage(...)      full-screen pixel canvas, auto-scaled, game loop, input
 *   A42.text(...)       "A42 Guide" bitmap font: size 's' (Sub-Etha Small, 5x7)
 *                       and 'l' (Friendly Large, smoothed 2x)
 *   A42.pal             shared colour palette (sky, clouds, ink, violet, ...)
 *   A42.Sky             dithered gradient sky + parallax cloud layers
 *   A42.Streaks         wind / speed streak particles
 *   A42.Starfield       stars flying toward the viewer; A42.spaceBackdrop()
 *                       nebula backdrop; A42.planetSprite() pixel planets
 *   A42.bubble(...)     thought bubble with typewriter text
 *   A42.sprite(...)     build a pixel sprite from a function (x,y) => colour
 *   A42.px.*            pixel primitives: rect, rrect, circle, line, dither
 *   A42.drawDithered()  draw any canvas at a "pixel-dithered" opacity
 *   A42.fx.*            screen shake, flash, lens crack generator
 *   A42.sfx.*           chiptune sound effects, synthesised live (no files);
 *                       sfx.onChange(fn) to follow the mute toggle (e.g. a video)
 *   A42.ui.*            corner A42 mark, credit line, sound toggle, pixel button
 *   A42.param/flag      URL debug switches, e.g. page.html?piano=1&time=10
 *   A42.say(text)       screen-reader announcement
 *   A42.bag/pick/...    small random helpers
 *
 * ---------------------------------------------------------------------------
 * MAKING A NEW PAGE (minimal template)
 * ---------------------------------------------------------------------------
 *   <!doctype html><html lang="en"><head>
 *     <meta charset="utf-8">
 *     <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
 *     <title>A42 Something</title>
 *   </head><body>
 *   <script src="/a42-kit.v1.js"></script>
 *   <script>
 *     const sky = new A42.Sky();
 *     A42.ui.mark(); A42.ui.credit(); A42.ui.soundToggle();
 *     A42.stage({
 *       resize(w, h) { sky.resize(w, h); },
 *       update(dt)   { sky.update(dt); },
 *       draw(g, w, h){ sky.draw(g); A42.text(g, 'DON\'T PANIC', w/2, h/2, {size:'l', align:'center'}); },
 *       pointer(type, x, y) { },          // x,y in internal pixels
 *       hover(x, y) { return false; }     // return true to show a hand cursor
 *     });
 *   </script></body></html>
 *
 * CONVENTIONS
 *  - Everything is drawn on a small internal canvas (shortest side ~180 px)
 *    and scaled up by a whole number, so pixels stay crisp. A42.W, A42.H are
 *    the internal size, A42.S the scale. Work in internal pixels.
 *  - Never use fractional positions for sprites; round them.
 *  - Sound starts muted. The visitor's choice is remembered across a42 pages.
 *  - Respect A42.reducedMotion (shake/flash are softened automatically).
 *  - The file name carries the version. If you change behaviour in a way
 *    that could break an older page, save it as a42-kit.v2.js instead.
 * ---------------------------------------------------------------------------
 */
(function (global) {
  'use strict';
  const A42 = { version: '1.2.0', W: 320, H: 180, S: 1 };

  /* ======================================================================
   * PALETTE
   * ==================================================================== */
  A42.pal = {
    ink: '#14123a', inkSoft: '#2a2660', white: '#ffffff',
    sky0: '#0f3d96', sky1: '#1652c4', sky2: '#1f68dc', sky3: '#3483ec', sky4: '#5aa6f2', sky5: '#70c6e9',
    cloudHi: '#fff6e0', cloud: '#ece6f8', cloudLo: '#bdb6ea', cloudSh: '#9690d6',
    gold: '#ffcc33', goldHi: '#ffe58a', orange: '#f08a1c', orangeDk: '#b85a10', red: '#ff4d5e', redDk: '#b0243a',
    leaf0: '#1d5428', leaf1: '#2c7e36', leaf2: '#49ad45', leafHi: '#8ddc68',
    bowl: '#f2e3c4', bowlHi: '#fff6e3', bowlSh: '#d2b994', bowlDk: '#a98c66', blue: '#2f5fb8', blueDk: '#1d3b7a',
    dirt0: '#2e1b0f', dirt1: '#4a2f1a', dirt2: '#6a4527', dirt3: '#8c6038', stone: '#8a8178', stoneHi: '#b3aa9e',
    grass0: '#24581b', grass1: '#3a8a28', grass2: '#62b23a', grass3: '#9ad65a',
    slate0: '#2b3850', slate1: '#3f5070', slate2: '#5a6f94', slate3: '#8296ba', slate4: '#b9c6da'
  };
  const P = A42.pal;

  /* ======================================================================
   * SMALL UTILITIES
   * ==================================================================== */
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  A42.clamp = clamp;
  A42.lerp = (a, b, t) => a + (b - a) * t;
  A42.ease = {
    inOut: t => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
    in: t => t * t * t,
    out: t => 1 - Math.pow(1 - t, 3)
  };
  A42.rand = (a = 0, b = 1) => a + Math.random() * (b - a);
  A42.randi = (a, b) => Math.floor(A42.rand(a, b + 1));
  A42.pick = arr => arr[Math.floor(Math.random() * arr.length)];
  /** true with a probability of 1 in n */
  A42.chance = n => Math.random() * n < 1;
  /** shuffle-bag: returns a function that hands out every item once before repeating */
  A42.bag = function (arr) {
    let pool = [], last;
    return function () {
      if (!pool.length) {
        pool = arr.slice();
        for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
        if (pool.length > 1 && pool[pool.length - 1] === last) pool.unshift(pool.pop());
      }
      last = pool.pop();
      return last;
    };
  };
  /** deterministic random generator (mulberry32) */
  A42.seeded = function (seed) {
    let a = (seed >>> 0) || 1;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  /** ordered-dither threshold 0..1 for pixel (x,y) */
  A42.bayer = (x, y) => (BAYER[((y & 3) << 2) + (x & 3)] + 0.5) / 16;
  const rgbCache = {};
  A42.rgb = function (hex) {
    let c = rgbCache[hex];
    if (c) return c;
    let h = hex.replace('#', '');
    if (h.length === 3) h = h.split('').map(x => x + x).join('');
    const n = parseInt(h, 16);
    c = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    rgbCache[hex] = c;
    return c;
  };
  A42.canvas = function (w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    return c;
  };

  /* URL switches: ?piano=1&time=10 */
  const params = new URLSearchParams(global.location ? global.location.search : '');
  A42.param = function (name, def) {
    if (!params.has(name)) return def;
    const v = params.get(name);
    if (typeof def === 'number') { const n = parseFloat(v); return isNaN(n) ? def : n; }
    return v;
  };
  A42.flag = name => params.has(name) && !/^(0|false|no|off)$/i.test(params.get(name) || '');

  A42.reducedMotion = !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);

  const store = {
    get(k) { try { return global.localStorage.getItem('a42.' + k); } catch (e) { return null; } },
    set(k, v) { try { global.localStorage.setItem('a42.' + k, v); } catch (e) { /* storage blocked: ignore */ } if (A42.track && A42.track.dirty) A42.track.dirty(); }
  };
  A42.store = store;

  /* ----------------------------------------------------------------------
   * PLAYER SETTINGS (the gear, bottom-left). Kept through "turn back time".
   *  tap:    'smart' (one tap, but things that leave the scene need two) | 'one' | 'two'
   *  toast:  'quick' | 'normal' | 'long' | 'tap' (stays until tapped)
   *  volume: 0..1, ambience: background hum/brook/wind on or off
   *  calm:   no screen shakes or white flashes; big: larger dialog and message text
   * -------------------------------------------------------------------- */
  const SET_DEF = { tap: 'smart', toast: 'normal', volume: 0.8, ambience: true, calm: false, big: false };
  A42.settings = {
    _v: null, _fns: [],
    all() { if (!this._v) { let v = {}; try { v = JSON.parse(store.get('settings') || '{}') || {}; } catch (e) { } this._v = Object.assign({}, SET_DEF, v); } return this._v; },
    get(k) { return this.all()[k]; },
    set(k, v) { this.all()[k] = v; store.set('settings', JSON.stringify(this._v)); this.apply(); },
    onChange(fn) { this._fns.push(fn); },
    apply() {
      try { document.documentElement.classList.toggle('a42-big', !!this.get('big')); } catch (e) { }
      this._fns.forEach(f => { try { f(); } catch (e) { } });
    }
  };
  A42.settings.apply();

  /* ======================================================================
   * SPRITES & PIXEL PRIMITIVES
   * ==================================================================== */
  /**
   * Build a sprite canvas from fn(x,y) -> '#rrggbb' | null.
   * opt.outline: colour for a 1px outline (canvas grows by 1px each side; c.ox = 1).
   */
  A42.sprite = function (w, h, fn, opt) {
    opt = opt || {};
    w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
    const pad = opt.outline ? 1 : 0, W = w + pad * 2, H = h + pad * 2;
    const c = A42.canvas(W, H), g = c.getContext('2d');
    const id = g.createImageData(W, H), d = id.data, filled = new Uint8Array(W * H);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const col = fn(x, y);
      if (!col) continue;
      const rgb = A42.rgb(col), i = (y + pad) * W + x + pad;
      d[i * 4] = rgb[0]; d[i * 4 + 1] = rgb[1]; d[i * 4 + 2] = rgb[2]; d[i * 4 + 3] = 255; filled[i] = 1;
    }
    if (opt.outline) {
      const o = A42.rgb(opt.outline);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x;
        if (filled[i]) continue;
        if ((x > 0 && filled[i - 1]) || (x < W - 1 && filled[i + 1]) || (y > 0 && filled[i - W]) || (y < H - 1 && filled[i + W])) {
          d[i * 4] = o[0]; d[i * 4 + 1] = o[1]; d[i * 4 + 2] = o[2]; d[i * 4 + 3] = 255;
        }
      }
    }
    g.putImageData(id, 0, 0);
    c.ox = pad;
    return c;
  };

  function patternFor(g, col, level) {
    const key = col + '|' + level;
    g.__a42pat = g.__a42pat || {};
    if (g.__a42pat[key]) return g.__a42pat[key];
    const t = A42.canvas(4, 4), tg = t.getContext('2d');
    tg.fillStyle = col;
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if (BAYER[y * 4 + x] < level) tg.fillRect(x, y, 1, 1);
    return (g.__a42pat[key] = g.createPattern(t, 'repeat'));
  }

  A42.px = {
    rect(g, x, y, w, h, col) { g.fillStyle = col; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); },
    /** filled circle with crisp pixel edges */
    circle(g, cx, cy, r, col) {
      g.fillStyle = col; cx = Math.round(cx); cy = Math.round(cy);
      const R = Math.ceil(r), rr = r * r;
      for (let dy = -R; dy <= R; dy++) {
        const q = rr - dy * dy;
        if (q < 0) continue;
        const dx = Math.floor(Math.sqrt(q));
        g.fillRect(cx - dx, cy + dy, dx * 2 + 1, 1);
      }
    },
    /** filled rounded rectangle with pixel corners */
    rrect(g, x, y, w, h, r, col) {
      g.fillStyle = col; x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
      r = Math.min(r, Math.floor(w / 2), Math.floor(h / 2));
      for (let i = 0; i < h; i++) {
        let inset = 0;
        const dy = i < r ? r - i - 0.5 : (i >= h - r ? i - (h - r) + 0.5 : 0);
        if (dy > 0) inset = Math.round(r - Math.sqrt(Math.max(0, r * r - dy * dy)));
        g.fillRect(x + inset, y + i, w - inset * 2, 1);
      }
    },
    /** 1px Bresenham line */
    line(g, x0, y0, x1, y1, col, thick) {
      g.fillStyle = col; x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
      const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
      let err = dx + dy, n = 0;
      const t = thick || 1;
      while (n++ < 4000) {
        g.fillRect(x0, y0, t, t);
        if (x0 === x1 && y0 === y1) break;
        const e2 = 2 * err;
        if (e2 >= dy) { err += dy; x0 += sx; }
        if (e2 <= dx) { err += dx; y0 += sy; }
      }
    },
    /** fill an area with an ordered-dither pattern at the given coverage 0..1 */
    dither(g, x, y, w, h, col, alpha) {
      const level = Math.round(clamp(alpha, 0, 1) * 16);
      if (level <= 0) return;
      if (level >= 16) { g.fillStyle = col; g.fillRect(x, y, w, h); return; }
      g.fillStyle = patternFor(g, col, level); g.fillRect(x, y, w, h);
    }
  };
  /** the town's red balloon: one look everywhere. x, y is the middle of the balloon; o.string draws a drifting tail */
  A42.px.balloon = function (g, x, y, o) {
    o = o || {}; x = Math.round(x); y = Math.round(y);
    const R = (a, b, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(a), Math.round(b), w, h); };
    const ell = (rx, ry, c) => { for (let dy = -Math.ceil(ry); dy <= Math.ceil(ry); dy++) { const q = 1 - (dy / ry) * (dy / ry); if (q < 0) continue; const hw = rx * Math.sqrt(q); R(x - hw, y + dy, hw * 2, 1, c); } };
    if (o.string) for (let k = 0; k < 18; k++) R(x + Math.sin((o.t || 0) * 2 + k * 0.5 + (o.ph || 0)) * 1.4, y + 9 + k, 1, 1, '#d8d0e8');
    ell(7, 8.5, '#0e0818'); ell(6, 7.5, '#ff3a48'); R(x - 3, y - 5, 2, 3, '#ffd0d4'); R(x - 1, y + 8, 3, 2, '#c0182c');
  };

  let scratch = null;
  /** draw a canvas with a dithered "opacity" (keeps the hard-pixel look) */
  A42.drawDithered = function (g, src, dx, dy, dw, dh, alpha) {
    dw = dw == null ? src.width : dw; dh = dh == null ? src.height : dh;
    const level = Math.round(clamp(alpha, 0, 1) * 16);
    if (level <= 0) return;
    if (level >= 16) { g.drawImage(src, Math.round(dx), Math.round(dy), Math.round(dw), Math.round(dh)); return; }
    const W = Math.ceil(Math.abs(dw)) + 2, H = Math.ceil(Math.abs(dh)) + 2;
    if (!scratch || scratch.width < W || scratch.height < H) scratch = A42.canvas(Math.max(W, scratch ? scratch.width : 0), Math.max(H, scratch ? scratch.height : 0));
    const s = scratch.getContext('2d');
    s.imageSmoothingEnabled = false;
    s.globalCompositeOperation = 'source-over';
    s.clearRect(0, 0, scratch.width, scratch.height);
    s.drawImage(src, 0, 0, Math.round(dw), Math.round(dh));
    s.globalCompositeOperation = 'destination-in';
    s.save();
    // align dither with the screen so it doesn't crawl
    const ox = ((Math.round(dx) % 4) + 4) % 4, oy = ((Math.round(dy) % 4) + 4) % 4;
    s.translate(-ox, -oy);
    s.fillStyle = patternFor(s, '#000', level);
    s.fillRect(0, 0, W + 4, H + 4);
    s.restore();
    s.globalCompositeOperation = 'source-over';
    g.drawImage(scratch, 0, 0, Math.round(dw), Math.round(dh), Math.round(dx), Math.round(dy), Math.round(dw), Math.round(dh));
  };

  /* ======================================================================
   * FONT: "A42 Guide"
   *   's'  Sub-Etha Small : 5x7 caps, x-height 5, 1px descender, line 10px
   *   'l'  Friendly Large : Small smoothed up 2x (EPX), line 18px
   * ==================================================================== */
  const FONT_SRC = {
    A: '.###.|#...#|#...#|#####|#...#|#...#|#...#', B: '####.|#...#|#...#|####.|#...#|#...#|####.',
    C: '.###.|#...#|#....|#....|#....|#...#|.###.', D: '####.|#...#|#...#|#...#|#...#|#...#|####.',
    E: '#####|#....|#....|####.|#....|#....|#####', F: '#####|#....|#....|####.|#....|#....|#....',
    G: '.###.|#...#|#....|#.###|#...#|#...#|.####', H: '#...#|#...#|#...#|#####|#...#|#...#|#...#',
    I: '###|.#.|.#.|.#.|.#.|.#.|###', J: '..###|...#.|...#.|...#.|#..#.|#..#.|.##..',
    K: '#...#|#..#.|#.#..|##...|#.#..|#..#.|#...#', L: '#....|#....|#....|#....|#....|#....|#####',
    M: '#...#|##.##|#.#.#|#.#.#|#...#|#...#|#...#', N: '#...#|##..#|#.#.#|#..##|#...#|#...#|#...#',
    O: '.###.|#...#|#...#|#...#|#...#|#...#|.###.', P: '####.|#...#|#...#|####.|#....|#....|#....',
    Q: '.###.|#...#|#...#|#...#|#.#.#|#..#.|.##.#', R: '####.|#...#|#...#|####.|#.#..|#..#.|#...#',
    S: '.###.|#...#|#....|.###.|....#|#...#|.###.', T: '#####|..#..|..#..|..#..|..#..|..#..|..#..',
    U: '#...#|#...#|#...#|#...#|#...#|#...#|.###.', V: '#...#|#...#|#...#|#...#|#...#|.#.#.|..#..',
    W: '#...#|#...#|#...#|#.#.#|#.#.#|##.##|#...#', X: '#...#|#...#|.#.#.|..#..|.#.#.|#...#|#...#',
    Y: '#...#|#...#|.#.#.|..#..|..#..|..#..|..#..', Z: '#####|....#|...#.|..#..|.#...|#....|#####',
    a: '.....|.....|.###.|....#|.####|#...#|.####', b: '#....|#....|####.|#...#|#...#|#...#|####.',
    c: '....|....|.###|#...|#...|#...|.###', d: '....#|....#|.####|#...#|#...#|#...#|.####',
    e: '.....|.....|.###.|#...#|#####|#....|.###.', f: '..##|.#..|####|.#..|.#..|.#..|.#..',
    g: '.....|.....|.####|#...#|#...#|.####|....#|.###.', h: '#....|#....|####.|#...#|#...#|#...#|#...#',
    i: '.#.|...|##.|.#.|.#.|.#.|###', j: '...#|....|..##|...#|...#|...#|#..#|.##.',
    k: '#...|#...|#..#|#.#.|##..|#.#.|#..#', l: '##.|.#.|.#.|.#.|.#.|.#.|###',
    m: '.....|.....|##.#.|#.#.#|#.#.#|#.#.#|#.#.#', n: '.....|.....|####.|#...#|#...#|#...#|#...#',
    o: '.....|.....|.###.|#...#|#...#|#...#|.###.', p: '.....|.....|####.|#...#|#...#|####.|#....|#....',
    q: '.....|.....|.####|#...#|#...#|.####|....#|....#', r: '.....|.....|#.##.|##..#|#....|#....|#....',
    s: '.....|.....|.####|#....|.###.|....#|####.', t: '.#..|.#..|###.|.#..|.#..|.#.#|..#.',
    u: '.....|.....|#...#|#...#|#...#|#..##|.##.#', v: '.....|.....|#...#|#...#|#...#|.#.#.|..#..',
    w: '.....|.....|#...#|#...#|#.#.#|#.#.#|.#.#.', x: '.....|.....|#...#|.#.#.|..#..|.#.#.|#...#',
    y: '.....|.....|#...#|#...#|#...#|.####|....#|.###.', z: '.....|.....|#####|...#.|..#..|.#...|#####',
    0: '.###.|#...#|#..##|#.#.#|##..#|#...#|.###.', 1: '..#..|.##..|..#..|..#..|..#..|..#..|.###.',
    2: '.###.|#...#|....#|...#.|..#..|.#...|#####', 3: '.###.|#...#|....#|..##.|....#|#...#|.###.',
    4: '...#.|..##.|.#.#.|#..#.|#####|...#.|...#.', 5: '#####|#....|####.|....#|....#|#...#|.###.',
    6: '.###.|#....|#....|####.|#...#|#...#|.###.', 7: '#####|....#|...#.|..#..|.#...|.#...|.#...',
    8: '.###.|#...#|#...#|.###.|#...#|#...#|.###.', 9: '.###.|#...#|#...#|.####|....#|...#.|.##..',
    '.': '.|.|.|.|.|.|#', ',': '..|..|..|..|..|.#|.#|#.', '!': '#|#|#|#|#|.|#',
    '?': '.###.|#...#|....#|...#.|..#..|.....|..#..', "'": '#|#|.|.|.|.|.', '"': '#.#|#.#|...|...|...|...|...',
    ':': '.|.|#|.|.|#|.', ';': '..|..|.#|..|..|.#|.#|#.', '-': '...|...|...|###|...|...|...',
    '+': '.....|..#..|..#..|#####|..#..|..#..|.....', '=': '....|....|####|....|####|....|....',
    '/': '....#|...#.|...#.|..#..|.#...|.#...|#....', '(': '.#|#.|#.|#.|#.|#.|.#', ')': '#.|.#|.#|.#|.#|.#|#.',
    '*': '.....|#.#.#|.###.|#####|.###.|#.#.#|.....', '&': '.##..|#..#.|#.#..|.#...|#.#.#|#..#.|.##.#',
    '#': '.#.#.|#####|.#.#.|.#.#.|#####|.#.#.|.....', '%': '##..#|##.#.|...#.|..#..|.#...|.#.##|#..##',
    '_': '.....|.....|.....|.....|.....|.....|.....|#####', '<': '...#|..#.|.#..|#...|.#..|..#.|...#',
    '>': '#...|.#..|..#.|...#|..#.|.#..|#...', '@': '.###.|#...#|#.###|#.#.#|#.##.|#....|.###.',
    '[': '##|#.|#.|#.|#.|#.|##', ']': '##|.#|.#|.#|.#|.#|##'
  };
  const GLYPHS = { s: {}, l: {} };
  function epx(b, w, h) {
    const W = w * 2, H = h * 2, o = [];
    for (let y = 0; y < H; y++) o.push(new Uint8Array(W));
    const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h) ? 0 : b[y][x];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const p = at(x, y), A = at(x, y - 1), B = at(x + 1, y), C = at(x - 1, y), D = at(x, y + 1);
      let p1 = p, p2 = p, p3 = p, p4 = p;
      if (C === A && C !== D && A !== B) p1 = A;
      if (A === B && A !== C && B !== D) p2 = B;
      if (D === C && D !== B && C !== A) p3 = C;
      if (B === D && B !== A && D !== C) p4 = D;
      o[y * 2][x * 2] = p1; o[y * 2][x * 2 + 1] = p2; o[y * 2 + 1][x * 2] = p3; o[y * 2 + 1][x * 2 + 1] = p4;
    }
    return o;
  }
  (function buildFont() {
    Object.keys(FONT_SRC).forEach(ch => {
      const rows = FONT_SRC[ch].split('|');
      let minX = 99, maxX = -1;
      rows.forEach(r => { for (let x = 0; x < r.length; x++) if (r[x] === '#') { minX = Math.min(minX, x); maxX = Math.max(maxX, x); } });
      const w = maxX - minX + 1, bm = [];
      for (let y = 0; y < 8; y++) {
        const row = new Uint8Array(w), r = rows[y] || '';
        for (let x = 0; x < w; x++) row[x] = r[x + minX] === '#' ? 1 : 0;
        bm.push(row);
      }
      GLYPHS.s[ch] = { w, h: 8, bm };
      GLYPHS.l[ch] = { w: w * 2, h: 16, bm: epx(bm, w, 8) };
    });
    GLYPHS.s[' '] = { w: 2, h: 8, bm: null };
    GLYPHS.l[' '] = { w: 5, h: 16, bm: null };
  })();
  const FONT_METRICS = { s: { gap: 1, line: 10, h: 8 }, l: { gap: 2, line: 18, h: 16 } };
  function normText(t) {
    return String(t).replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/…/g, '...').replace(/[–—]/g, '-');
  }
  function glyph(size, ch) { return GLYPHS[size][ch] || GLYPHS[size]['?']; }

  A42.font = {
    metrics: FONT_METRICS,
    /** width in pixels of a single-line string */
    measure(text, size) {
      size = size || 's'; text = normText(text);
      const m = FONT_METRICS[size]; let w = 0;
      for (let i = 0; i < text.length; i++) w += glyph(size, text[i]).w + (i < text.length - 1 ? m.gap : 0);
      return w;
    },
    /** word-wrap plain text into lines no wider than maxW */
    wrap(text, maxW, size) {
      const lines = A42.font.wrapRuns([{ text: text }], maxW, size);
      return lines.map(l => l.tokens.map(t => t.text).join(' '));
    },
    /**
     * Word-wrap coloured runs: [{text, color}] -> [{tokens:[{text,color,x,w}], w}]
     * A run whose text is '\n' forces a line break.
     */
    wrapRuns(runs, maxW, size) {
      size = size || 's';
      const space = glyph(size, ' ').w + FONT_METRICS[size].gap * 2;
      const lines = [];
      let cur = { tokens: [], w: 0 };
      runs.forEach(run => {
        if (run.text === '\n') { lines.push(cur); cur = { tokens: [], w: 0 }; return; }
        normText(run.text).split(/\s+/).filter(Boolean).forEach(word => {
          const ww = A42.font.measure(word, size);
          const add = cur.tokens.length ? space + ww : ww;
          if (cur.tokens.length && cur.w + add > maxW) { lines.push(cur); cur = { tokens: [], w: 0 }; }
          const x = cur.tokens.length ? cur.w + space : 0;
          cur.tokens.push({ text: word, color: run.color, x, w: ww });
          cur.w = x + ww;
        });
      });
      if (cur.tokens.length) lines.push(cur);
      return lines;
    }
  };

  const textCache = new Map();
  /**
   * Render text to a cached canvas.
   * opt: size 's'|'l', color, outline (colour|null), shadow (colour|null)
   * returned canvas has .pad (pixels of outline/shadow on the left/top)
   */
  A42.textCanvas = function (text, opt) {
    opt = opt || {};
    text = normText(text);
    const size = opt.size || 's', color = opt.color || P.ink, outline = opt.outline || null, shadow = opt.shadow || null;
    const key = text + '\u0001' + size + color + outline + shadow;
    if (textCache.has(key)) return textCache.get(key);
    const m = FONT_METRICS[size];
    const tw = Math.max(1, A42.font.measure(text, size));
    const pad = outline ? 1 : 0, extra = shadow ? 1 : 0;
    const W = tw + pad * 2 + extra, H = m.h + pad * 2 + extra;
    const mask = new Uint8Array(W * H);
    let x = pad;
    for (let i = 0; i < text.length; i++) {
      const gl = glyph(size, text[i]);
      if (gl.bm) for (let y = 0; y < gl.h; y++) for (let gx = 0; gx < gl.w; gx++) if (gl.bm[y][gx]) mask[(y + pad) * W + x + gx] = 1;
      x += gl.w + m.gap;
    }
    const c = A42.canvas(W, H), g = c.getContext('2d'), id = g.createImageData(W, H), d = id.data;
    const put = (i, col) => { const r = A42.rgb(col); d[i * 4] = r[0]; d[i * 4 + 1] = r[1]; d[i * 4 + 2] = r[2]; d[i * 4 + 3] = 255; };
    let shape = mask;
    if (outline) {
      shape = new Uint8Array(W * H);
      for (let y = 0; y < H; y++) for (let xx = 0; xx < W; xx++) {
        let on = 0;
        for (let oy = -1; oy <= 1 && !on; oy++) for (let ox = -1; ox <= 1 && !on; ox++) {
          const X = xx + ox, Y = y + oy;
          if (X >= 0 && Y >= 0 && X < W && Y < H && mask[Y * W + X]) on = 1;
        }
        shape[y * W + xx] = on;
      }
    }
    if (shadow) for (let y = H - 2; y >= 0; y--) for (let xx = W - 2; xx >= 0; xx--) if (shape[y * W + xx]) put((y + 1) * W + xx + 1, shadow);
    if (outline) for (let i = 0; i < W * H; i++) if (shape[i]) put(i, outline);
    for (let i = 0; i < W * H; i++) if (mask[i]) put(i, color);
    g.putImageData(id, 0, 0);
    c.pad = pad;
    if (textCache.size > 400) textCache.delete(textCache.keys().next().value);
    textCache.set(key, c);
    return c;
  };
  /** draw text. opt: size, color, outline, shadow, align 'left'|'center'|'right' */
  A42.text = function (g, text, x, y, opt) {
    opt = opt || {};
    const c = A42.textCanvas(text, opt);
    let dx = Math.round(x) - c.pad;
    const inner = c.width - c.pad * 2 - (opt.shadow ? 1 : 0);
    if (opt.align === 'center') dx = Math.round(x - inner / 2) - c.pad;
    else if (opt.align === 'right') dx = Math.round(x - inner) - c.pad;
    g.drawImage(c, dx, Math.round(y) - c.pad);
    return inner;
  };

  /* ======================================================================
   * SKY: dithered gradient + parallax clouds
   * ==================================================================== */
  /** procedural pixel cloud (cream tops, lavender bellies) */
  A42.cloudSprite = function (w, h, rnd) {
    rnd = rnd || Math.random;
    w = Math.round(w); h = Math.round(h);
    const base = h * 0.82, blobs = [];
    const n = 3 + Math.floor(w / 18);
    for (let i = 0; i < n; i++) {
      const f = (i + 0.5) / n, mid = 1 - Math.abs(f - 0.5) * 2;
      const r = h * (0.22 + mid * 0.32 + rnd() * 0.12);
      blobs.push({ x: w * (0.1 + f * 0.8) + (rnd() - 0.5) * 6, y: base - r * (0.45 + rnd() * 0.3), r });
    }
    return A42.sprite(w, h, (x, y) => {
      if (y > base) return null;
      let inside = false, top = 1;
      for (const b of blobs) {
        const dx = x - b.x, dy = y - b.y, q = dx * dx + dy * dy;
        if (q <= b.r * b.r) { inside = true; top = Math.min(top, (dy + b.r) / (2 * b.r) + Math.max(0, dx) / (b.r * 6)); }
      }
      if (!inside) return null;
      const v = y / base, t = A42.bayer(x, y);
      if (top < 0.22 + t * 0.08) return P.cloudHi;
      if (v > 0.9 - t * 0.06) return P.cloudSh;
      if (v > 0.72 - t * 0.1) return P.cloudLo;
      return P.cloud;
    });
  };

  /**
   * new A42.Sky({colors:[top..bottom], layers:[{count, size:[min,max], vx, vy, parallax}]})
   * vy < 0 moves clouds upward (a falling camera); vx drifts them sideways.
   */
  A42.Sky = class {
    constructor(o) {
      this.o = Object.assign({
        colors: [P.sky0, P.sky1, P.sky2, P.sky3, P.sky4],
        layers: [
          { count: 6, size: [26, 46], vx: 1.2, vy: -3, parallax: 0.35 },
          { count: 5, size: [48, 90], vx: 2.5, vy: -7, parallax: 0.6 }
        ],
        seed: 42
      }, o || {});
      this.w = 0; this.h = 0; this.clouds = [];
    }
    resize(w, h) {
      this.w = w; this.h = h;
      const cols = this.o.colors, n = cols.length - 1, ext = h + 40;
      this.grad = A42.sprite(w, ext, (x, y) => {
        const t = clamp(y / (h - 1), 0, 1) * n, i = Math.min(n - 1, Math.floor(t)), f = t - i;
        const blend = clamp((f - 0.62) / 0.38, 0, 1);
        return A42.bayer(x, y) < blend ? cols[i + 1] : cols[i];
      });
      const rnd = A42.seeded(this.o.seed);
      this.clouds = [];
      const area = (w * h) / (320 * 180);
      this.o.layers.forEach((L, li) => {
        const count = Math.max(2, Math.round(L.count * Math.sqrt(area)));
        for (let i = 0; i < count; i++) {
          const cw = L.size[0] + rnd() * (L.size[1] - L.size[0]);
          this.clouds.push({ li, L, spr: A42.cloudSprite(cw, cw * (0.42 + rnd() * 0.12), rnd), x: rnd() * (w + cw) - cw, y: rnd() * (h + 40) - 20 });
        }
      });
    }
    update(dt) {
      const w = this.w, h = this.h;
      this.clouds.forEach(c => {
        c.x += c.L.vx * dt; c.y += c.L.vy * dt;
        const cw = c.spr.width, ch = c.spr.height;
        if (c.L.vy < 0 && c.y < -ch - 4) { c.y = h + 4 + Math.random() * 30; c.x = Math.random() * (w + cw) - cw; }
        if (c.L.vy > 0 && c.y > h + 4) { c.y = -ch - 4 - Math.random() * 30; c.x = Math.random() * (w + cw) - cw; }
        if (c.L.vx > 0 && c.x > w + 4) c.x = -cw - 4;
        if (c.L.vx < 0 && c.x < -cw - 4) c.x = w + 4;
      });
    }
    /** draw only the clouds (when a page paints its own sky) */
    drawClouds(g, offY, offX) {
      offY = offY || 0; offX = offX || 0;
      const w = this.w;
      for (const c of this.clouds) {
        let x = c.x - offX * (c.L.px || 0);
        const cw = c.spr.width, span = w + cw;
        x = ((x + cw) % span + span) % span - cw;
        g.drawImage(c.spr, Math.round(x), Math.round(c.y + offY * c.L.parallax));
      }
    }
    /** offY shifts the whole sky (e.g. camera pitch); clouds follow by their parallax */
    draw(g, offY) {
      offY = offY || 0;
      g.drawImage(this.grad, 0, Math.round(offY));
      for (const c of this.clouds) g.drawImage(c.spr, Math.round(c.x), Math.round(c.y + offY * c.L.parallax));
    }
  };

  /**
   * Speed / wind streaks. new A42.Streaks({density, speed:[a,b], len:[a,b], colors, dir:-1})
   * dir -1 = streaks travel upward (falling), +1 = downward (rain, rising).
   */
  A42.Streaks = class {
    constructor(o) {
      this.o = Object.assign({ density: 1 / 1100, speed: [220, 460], len: [5, 24], colors: ['#ffffff', '#d4e8ff', '#9cc8ff'], dir: -1 }, o || {});
      this.list = []; this.w = 0; this.h = 0;
    }
    spawn(anyY) {
      const o = this.o;
      return { x: Math.floor(Math.random() * this.w), y: anyY ? Math.random() * this.h : (o.dir < 0 ? this.h + Math.random() * 30 : -30 - Math.random() * 30), len: A42.rand(o.len[0], o.len[1]), v: A42.rand(o.speed[0], o.speed[1]), c: A42.pick(o.colors) };
    }
    resize(w, h) {
      this.w = w; this.h = h;
      let n = Math.round(w * h * this.o.density * (A42.reducedMotion ? 0.5 : 1));
      this.list = [];
      for (let i = 0; i < n; i++) this.list.push(this.spawn(true));
    }
    update(dt, speedMul) {
      const m = speedMul == null ? 1 : speedMul, o = this.o;
      for (let i = 0; i < this.list.length; i++) {
        const s = this.list[i];
        s.y += o.dir * s.v * dt * m;
        if ((o.dir < 0 && s.y + s.len < -2) || (o.dir > 0 && s.y > this.h + 2)) this.list[i] = this.spawn(false);
      }
    }
    draw(g, offY) {
      offY = offY || 0;
      for (const s of this.list) { g.fillStyle = s.c; g.fillRect(s.x, Math.round(s.y + offY), 1, Math.round(s.len)); }
    }
  };

  /* ======================================================================
   * SPACE: backdrop, starfield, planets
   * ==================================================================== */
  /** deep-space backdrop with dithered nebula clouds and faint fixed stars */
  A42.spaceBackdrop = function (w, h, seed, opt) {
    opt = opt || {};
    const r = A42.seeded(seed || 42), cell = 18;
    const gw = Math.ceil(w / cell) + 3, gh = Math.ceil(h / cell) + 3;
    const grid = (() => { const a = new Float32Array(gw * gh); for (let i = 0; i < a.length; i++) a[i] = r(); return a; })();
    const grid2 = (() => { const a = new Float32Array(gw * gh); for (let i = 0; i < a.length; i++) a[i] = r(); return a; })();
    const vn = (G, x, y) => {
      const gx = x / cell, gy = y / cell, i = Math.floor(gx), j = Math.floor(gy), fx = gx - i, fy = gy - j;
      const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      return A42.lerp(A42.lerp(G[j * gw + i], G[j * gw + i + 1], sx), A42.lerp(G[(j + 1) * gw + i], G[(j + 1) * gw + i + 1], sx), sy);
    };
    const neb1 = opt.nebula1 || ['#1a0f3d', '#2c1659', '#45207a'], neb2 = opt.nebula2 || ['#0b2440', '#103a55'];
    const deep = opt.deep || ['#04030c', '#070618', '#0a0922'];
    return A42.sprite(w, h, (x, y) => {
      const t = A42.bayer(x, y);
      const a = vn(grid, x, y) * 0.7 + vn(grid, x * 2.1 + 31, y * 2.1 + 17) * 0.3;
      const b = vn(grid2, x, y) * 0.7 + vn(grid2, x * 2.3 + 11, y * 2.3 + 5) * 0.3;
      if (r() < 0.0035) return r() < 0.5 ? '#8f96c8' : '#c9cdf0';
      if (a > 0.72 + t * 0.05) return neb1[2];
      if (a > 0.62 + t * 0.06) return neb1[1];
      if (a > 0.53 + t * 0.07) return neb1[0];
      if (b > 0.68 + t * 0.06) return neb2[1];
      if (b > 0.58 + t * 0.07) return neb2[0];
      const v = y / h;
      return v < 0.33 ? deep[0] : v < 0.66 + (t - 0.5) * 0.1 ? deep[1] : deep[2];
    });
  };

  /**
   * Stars flying toward the viewer. new A42.Starfield({count, speed, cx, cy})
   * cx/cy (0..1) is the vanishing point. update(dt, speedMul); draw(g).
   */
  A42.Starfield = class {
    constructor(o) {
      this.o = Object.assign({ count: 170, speed: 0.22, cx: 0.5, cy: 0.5, colors: ['#ffffff', '#d6e2ff', '#ffe9b0', '#b9c6ff', '#ffc6e8'] }, o || {});
      this.s = []; this.w = 0; this.h = 0;
    }
    _new(any) { return { x: Math.random() * 4 - 2, y: Math.random() * 4 - 2, z: any ? 0.05 + Math.random() * 0.95 : 1, pz: null, c: A42.pick(this.o.colors) }; }
    resize(w, h) {
      this.w = w; this.h = h;
      const n = Math.round(this.o.count * Math.sqrt((w * h) / (320 * 180)));
      this.s = []; for (let i = 0; i < n; i++) this.s.push(this._new(true));
    }
    _p(s, z) { const f = Math.max(this.w, this.h) * 0.25; return [this.w * this.o.cx + (s.x / z) * f, this.h * this.o.cy + (s.y / z) * f]; }
    update(dt, mul) {
      const m = mul == null ? 1 : mul;
      for (let i = 0; i < this.s.length; i++) {
        const s = this.s[i]; s.pz = s.z; s.z -= this.o.speed * dt * m;
        const p = this._p(s, Math.max(0.01, s.z));
        if (s.z <= 0.02 || p[0] < -4 || p[1] < -4 || p[0] > this.w + 4 || p[1] > this.h + 4) this.s[i] = this._new(false);
      }
    }
    draw(g) {
      for (const s of this.s) {
        const p = this._p(s, s.z), x = Math.round(p[0]), y = Math.round(p[1]);
        const near = s.z < 0.3, far = s.z > 0.7;
        if (s.pz && s.z < 0.5) {
          const q = this._p(s, s.pz);
          if (Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]) > 1.5) A42.px.line(g, q[0], q[1], p[0], p[1], '#5a6290');
        }
        g.fillStyle = far ? '#6a72a8' : s.c;
        g.fillRect(x, y, near ? 2 : 1, near ? 2 : 1);
      }
    }
  };

  /**
   * Pixel planet. A42.planetSprite(radius, palette[dark..light (4)], rnd, {rings, bands})
   */
  A42.planetSprite = function (R, pal, rnd, opt) {
    rnd = rnd || Math.random; opt = opt || {};
    const rings = !!opt.rings, bands = opt.bands == null ? rnd() < 0.6 : opt.bands;
    const S = Math.ceil(R * (rings ? 3.2 : 2)) + 2, c = (S - 1) / 2, ph = rnd() * 10, freq = 3 + rnd() * 6;
    const craters = []; for (let i = 0; i < 7; i++) craters.push([(rnd() * 2 - 1) * 0.7, (rnd() * 2 - 1) * 0.7, 0.08 + rnd() * 0.14]);
    const L = [-0.55, -0.6, 0.58];
    return A42.sprite(S, S, (x, y) => {
      const dx = (x - c) / R, dy = (y - c) / R, d2 = dx * dx + dy * dy, t = A42.bayer(x, y);
      if (rings) {
        const ry = dy * 3.4 + dx * 0.9, rr = dx * dx + ry * ry;
        const behind = ry < 0 && d2 <= 1;
        if (!behind && rr > 1.9 && rr < 2.9 && Math.abs(dy * 3.4 + dx * 0.9) < 1.8) return rr < 2.3 ? pal[2] : pal[1];
      }
      if (d2 > 1) return null;
      const nz = Math.sqrt(1 - d2), lit = dx * L[0] + dy * L[1] + nz * L[2];
      let v;
      if (bands) v = 0.5 + 0.5 * Math.sin(dy * freq + Math.sin(dx * 3 + ph) * 0.6 + ph);
      else { v = 0.6; for (const k of craters) { const q = (dx - k[0]) ** 2 + (dy - k[1]) ** 2; if (q < k[2] * k[2]) v = q < (k[2] * 0.6) ** 2 ? 0.25 : 0.9; } }
      let i = lit < -0.1 + t * 0.15 ? 0 : lit < 0.35 + t * 0.15 ? 1 : lit < 0.75 + t * 0.1 ? 2 : 3;
      if (v < 0.35 && i > 0) i--;
      else if (v > 0.8 && i < 3 && lit > 0) i++;
      return pal[i];
    }, { outline: opt.outline || null });
  };

  /* ======================================================================
   * THOUGHT BUBBLE
   * ==================================================================== */
  /**
   * A42.bubble(g, {x, y, text | runs, maxW, t, cps, tail, sw, sh, fill, ink, margin})
   *  x,y   point the trailing dots lead to (just above the speaker's head)
   *  t     seconds since the bubble appeared (drives pop-in + typewriter)
   *  runs  [{text, color}] for multi-colour text
   * returns {x,y,w,h, chars, total, done}
   */
  A42.bubble = function (g, o) {
    const speech = o.style === 'speech';
    const fill = o.fill || P.white, ink = o.ink || P.ink, size = 's', pad = speech ? 7 : 5;
    const lineH = o.lineH || (speech ? 12 : FONT_METRICS.s.line);
    const sw = o.sw || A42.W, margin = o.margin == null ? 7 : o.margin;
    const runs = o.runs || [{ text: o.text || '', color: ink }];
    const maxW = Math.min(o.maxW || 170, sw - margin * 2 - pad * 2);
    const lines = A42.font.wrapRuns(runs, maxW - pad * 2, size);
    let tw = 0; lines.forEach(l => { tw = Math.max(tw, l.w); });
    const bw = tw + pad * 2 + 2, bh = lines.length * lineH - (lineH - 8) + pad * 2;
    const tail = o.tail == null ? 16 : o.tail;
    let bx = Math.round(o.x - bw / 2 + (o.lean || 0));
    bx = clamp(bx, margin, sw - bw - margin);
    let by = Math.round(o.y - tail - bh);
    by = Math.max(margin + (o.minY || 0), by);
    const t = o.t || 0;
    if (speech) {
      if (t < 0.06) return { x: bx, y: by, w: bw, h: bh, chars: 0, total: 1, done: false };
      const pop = t < 0.14 ? 1 : 0, bottom = by + bh;
      const tx = clamp(o.x, bx + 12, bx + bw - 12), len = Math.max(3, o.y - bottom);
      const tailRow = (r, extra) => {
        const f = r / len, cx = A42.lerp(tx, o.x, f), half = A42.lerp(5, 0.6, f) + extra;
        g.fillRect(Math.round(cx - half), bottom + r, Math.max(1, Math.round(half * 2)), 1);
      };
      // drop shadow, outline, fill
      A42.px.rrect(g, bx + 1 - pop, by + 2 - pop, bw + 2 + pop * 2, bh + 2 + pop * 2, 5, P.inkSoft);
      g.fillStyle = ink; for (let r = 0; r <= len; r++) tailRow(r, 1);
      A42.px.rrect(g, bx - 1 - pop, by - 1 - pop, bw + 2 + pop * 2, bh + 2 + pop * 2, 5, ink);
      A42.px.rrect(g, bx - pop, by - pop, bw + pop * 2, bh + pop * 2, 4, fill);
      g.fillStyle = fill; for (let r = -1; r < len; r++) tailRow(Math.max(0, r), 0);
      g.fillStyle = '#e9e4f7'; g.fillRect(bx + 3, by + bh - 1, bw - 6, 1);
    } else {
    // trailing dots
    const dots = [[0, 0, 1.6], [0.34, 0.45, 2.4], [0.7, 0.85, 3.2]];
    const bottom = by + bh;
    dots.forEach((d, i) => {
      if (t < i * 0.06) return;
      const px = A42.lerp(o.x, clamp(o.x, bx + 10, bx + bw - 10), d[0]);
      const py = A42.lerp(o.y - 2, bottom + 3, d[1]);
      A42.px.circle(g, px, py, d[2] + 1, ink);
      A42.px.circle(g, px, py, d[2], fill);
    });
    if (t < 0.18) return { x: bx, y: by, w: bw, h: bh, chars: 0, total: 1, done: false };
    // cloud-ish body: rounded rect + scallops (ink pass, then fill pass)
    const sc = [];
    for (let x = bx + 6; x <= bx + bw - 6; x += 9) { sc.push([x, by + 1]); sc.push([x, by + bh - 1]); }
    for (let y = by + 7; y <= by + bh - 7; y += 9) { sc.push([bx + 1, y]); sc.push([bx + bw - 1, y]); }
    const pop = t < 0.24 ? 1 : 0;
    for (const [x, y] of sc) A42.px.circle(g, x, y, 4 + pop, ink);
    A42.px.rrect(g, bx - 1 - pop, by - 1 - pop, bw + 2 + pop * 2, bh + 2 + pop * 2, 5, ink);
    for (const [x, y] of sc) A42.px.circle(g, x, y, 3 + pop, fill);
    A42.px.rrect(g, bx - pop, by - pop, bw + pop * 2, bh + pop * 2, 4, fill);
    }
    // text, typewriter style
    let total = 0; lines.forEach(l => l.tokens.forEach(tk => { total += tk.text.length + 1; }));
    const cps = o.cps || 45;
    let budget = o.instant ? 1e9 : Math.floor((t - (speech ? 0.1 : 0.2)) * cps);
    const chars = Math.max(0, budget);
    lines.forEach((l, li) => {
      const lx = bx + Math.round((bw - l.w) / 2), ly = by + pad + li * lineH - (speech ? 1 : 0);
      for (const tk of l.tokens) {
        if (budget <= 0) break;
        const s = budget >= tk.text.length ? tk.text : tk.text.slice(0, budget);
        A42.text(g, s, lx + tk.x, ly, { color: tk.color || ink });
        budget -= tk.text.length + 1;
      }
    });
    return { x: bx, y: by, w: bw, h: bh, chars: Math.min(chars, total), total, done: chars >= total };
  };

  /* ======================================================================
   * FX: shake, flash, lens crack
   * ==================================================================== */
  A42.fx = {
    _s: { t: 0, d: 0, a: 0 }, _f: { t: 0, d: 0, c: '#fff', a: 1 },
    shake(amp, dur) { if (A42.settings.get('calm')) return; this._s = { t: dur, d: dur, a: amp * (A42.reducedMotion ? 0.25 : 1) }; },
    flash(col, dur, strength) { if (A42.settings.get('calm')) return; this._f = { t: dur, d: dur, c: col || '#fff', a: (strength == null ? 1 : strength) * (A42.reducedMotion ? 0.45 : 1) }; },
    update(dt) { this._s.t = Math.max(0, this._s.t - dt); this._f.t = Math.max(0, this._f.t - dt); },
    /** "coming to": a black screen that clears while the picture is still blurry, then sharpens (plain fade with Calmer Effects) */
    wake(sec) {
      const plain = !!(A42.settings.get('calm') || A42.reducedMotion), d = document.createElement('div');
      d.style.cssText = 'position:fixed;inset:0;z-index:2147483000;pointer-events:none;background-color:rgb(0,0,0);' + (plain ? '' : 'backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);');
      document.body.appendChild(d); void d.offsetWidth;
      d.style.transition = 'background-color ' + (sec * 0.55) + 's ease-out' + (plain ? '' : ', backdrop-filter ' + sec + 's ease-out, -webkit-backdrop-filter ' + sec + 's ease-out');
      requestAnimationFrame(() => { d.style.backgroundColor = 'rgba(0,0,0,0)'; if (!plain) { d.style.backdropFilter = 'blur(0px)'; d.style.webkitBackdropFilter = 'blur(0px)'; } });
      setTimeout(() => d.remove(), sec * 1000 + 300);
      return d;
    },
    offset() {
      const s = this._s;
      if (s.t <= 0) return [0, 0];
      const k = s.a * (s.t / s.d);
      return [Math.round((Math.random() * 2 - 1) * k), Math.round((Math.random() * 2 - 1) * k)];
    },
    drawFlash(g, w, h) {
      const f = this._f;
      if (f.t <= 0) return;
      A42.px.dither(g, 0, 0, w, h, f.c, f.a * (f.t / f.d));
    },
    /** procedural cracked-lens overlay (transparent canvas) */
    crack(w, h, cx, cy, seed) {
      const r = A42.seeded(seed || 7), c = A42.canvas(w, h), g = c.getContext('2d'), segs = [];
      function branch(x, y, ang, len, depth) {
        let px = x, py = y, left = len;
        while (left > 0) {
          const step = 4 + r() * 9;
          ang += (r() - 0.5) * 0.75;
          const nx = px + Math.cos(ang) * step, ny = py + Math.sin(ang) * step;
          segs.push([px, py, nx, ny, depth]);
          px = nx; py = ny; left -= step;
          if (depth < 1 && r() < 0.1) branch(px, py, ang + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.7), left * 0.45, depth + 1);
          if (px < -6 || py < -6 || px > w + 6 || py > h + 6) break;
        }
      }
      const n = 6 + Math.floor(r() * 3), reach = Math.hypot(w, h);
      for (let i = 0; i < n; i++) branch(cx, cy, (i / n) * Math.PI * 2 + r() * 0.6, reach * (0.18 + r() * 0.42), 0);
      [8, 17].forEach((rad, ri) => {
        const k = 9 + ri * 4;
        let prev = null;
        for (let i = 0; i <= k; i++) {
          const a = (i / k) * Math.PI * 2, rr = rad * (0.8 + r() * 0.4);
          const pt = [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr];
          if (prev && r() < 0.62 - ri * 0.15) segs.push([prev[0], prev[1], pt[0], pt[1], 2]);
          prev = pt;
        }
      });
      for (const s of segs) A42.px.line(g, s[0] + 1, s[1] + 1, s[2] + 1, s[3] + 1, 'rgba(10,8,30,0.85)', s[4] === 0 ? 2 : 1);
      for (const s of segs) A42.px.line(g, s[0], s[1], s[2], s[3], s[4] === 0 ? '#ffffff' : '#e6f0ff', s[4] === 0 ? 2 : 1);
      A42.px.dither(g, cx - 6, cy - 6, 13, 13, 'rgba(255,255,255,0.9)', 0.5);
      A42.px.circle(g, cx, cy, 2, '#ffffff');
      return c;
    }
  };

  /* ======================================================================
   * SOUND: tiny chiptune synth (Web Audio, no files)
   * ==================================================================== */
  const sfx = A42.sfx = {
    ctx: null, master: null,
    // the saved choice is applied on load; browsers still need one tap/click/key before audio can start
    muted: store.get('sound') !== 'on', locked: true, loops: {}, wanted: {},
    _ensure() {
      if (this.ctx) return this.ctx;
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.master = this.ctx.createGain(); this.master.gain.value = 0.55 * A42.settings.get('volume'); this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      return this.ctx;
    },
    _listeners: [],
    /** called on the visitor's first interaction: starts audio if sound is on */
    unlock() {
      if (!this.locked) return;
      this.locked = false;
      if (!this.muted) { const c = this._ensure(); if (c && c.state === 'suspended') c.resume(); }
      Object.keys(this.wanted).forEach(k => this._applyLoop(k));
    },
    setMuted(m) {
      this.locked = false;
      this.muted = m;
      store.set('sound', m ? 'off' : 'on');
      if (!m) { const c = this._ensure(); if (c && c.state === 'suspended') c.resume(); }
      Object.keys(this.wanted).forEach(k => this._applyLoop(k));
      this._listeners.forEach(fn => { try { fn(m); } catch (e) { } });
    },
    /** run fn(muted) whenever sound is switched on or off (e.g. to mute a video too) */
    onChange(fn) { this._listeners.push(fn); },
    /** the visitor's saved choice: 'on', 'off', or null if they never chose */
    choice() { return store.get('sound'); },
    /** tone(freq, dur, {type, vol, to, delay, attack}) */
    tone(f, dur, o) {
      if (this.muted || this.locked) return; const c = this._ensure(); if (!c) return;
      o = o || {};
      const t0 = c.currentTime + (o.delay || 0), osc = c.createOscillator(), g = c.createGain();
      osc.type = o.type || 'square';
      osc.frequency.setValueAtTime(f, t0);
      if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t0 + dur);
      const v = o.vol == null ? 0.12 : o.vol;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(v, t0 + (o.attack || 0.005));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g); g.connect(this.master);
      osc.start(t0); osc.stop(t0 + dur + 0.02);
    },
    /** noise(dur, {vol, from, to, type:'lowpass'|'highpass'|'bandpass', delay}) */
    noise(dur, o) {
      if (this.muted || this.locked) return; const c = this._ensure(); if (!c) return;
      o = o || {};
      const t0 = c.currentTime + (o.delay || 0), src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      src.buffer = this.noiseBuf; src.loop = true;
      f.type = o.type || 'lowpass';
      f.frequency.setValueAtTime(o.from || 2000, t0);
      if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t0 + dur);
      const v = o.vol == null ? 0.2 : o.vol;
      if (o.attack) { g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(v, t0 + o.attack); }   // swell in (for gusts)
      else g.gain.setValueAtTime(v, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(g); g.connect(this.master);
      src.start(t0); src.stop(t0 + dur + 0.05);
    },
    /** named presets */
    play(name) {
      const T = (f, d, o) => this.tone(f, d, o), N = (d, o) => this.noise(d, o);
      switch (name) {
        case 'poof': N(0.4, { vol: 0.35, from: 4000, to: 250 }); T(700, 0.18, { to: 180, vol: 0.06 }); break;
        case 'pop': T(320, 0.09, { to: 900, vol: 0.08 }); break;
        case 'blip': T(1320, 0.025, { vol: 0.03 }); break;
        case 'exclaim': [988, 1319, 1760].forEach((f, i) => T(f, 0.06, { vol: 0.06, delay: i * 0.06 })); break;
        case 'flip': [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => T(f, 0.07, { vol: 0.07, delay: i * 0.055 })); N(0.35, { vol: 0.08, from: 800, to: 4000, type: 'bandpass' }); break;
        case 'answer': T(784, 0.12, { type: 'triangle', vol: 0.18 }); T(1175, 0.22, { type: 'triangle', vol: 0.18, delay: 0.11 }); break;
        case 'tick': T(1400, 0.035, { vol: 0.05 }); break;
        case 'tock': T(900, 0.05, { vol: 0.07 }); break;
        case 'alarm': for (let i = 0; i < 6; i++) T(i % 2 ? 660 : 880, 0.12, { vol: 0.07, delay: i * 0.13 }); break;
        case 'crash': N(1.1, { vol: 0.9, from: 1400, to: 60 }); T(140, 0.6, { to: 28, vol: 0.3 }); N(0.18, { vol: 0.5, from: 3000, type: 'highpass' }); N(0.25, { vol: 0.25, from: 5000, type: 'highpass', delay: 0.12 }); break;
        case 'press': T(240, 0.05, { vol: 0.12 }); T(120, 0.08, { vol: 0.12, delay: 0.05 }); break;
        case 'warp': T(110, 0.9, { type: 'sawtooth', to: 1800, vol: 0.06 }); [262, 330, 392, 523, 659, 784, 1047, 1319].forEach((f, i) => T(f, 0.08, { vol: 0.06, delay: 0.1 + i * 0.07 })); break;
        case 'piano': // a grand piano tumbling past: a falling run of keys, then a very large, very wrong chord
          [1568, 1397, 1175, 988, 784, 659, 523, 392, 330, 262].forEach((f, i) => T(f, 0.16, { type: 'triangle', vol: 0.09, delay: i * 0.07 }));
          [131, 175, 196, 247].forEach((f, i) => T(f, 1.3, { type: 'triangle', vol: 0.12, attack: 0.02, delay: 0.85 + i * 0.012 }));
          T(70, 1.4, { type: 'sine', to: 52, vol: 0.2, attack: 0.05, delay: 0.85 });
          break;
        case 'sparkle': [1568, 2093, 2637].forEach((f, i) => T(f, 0.05, { vol: 0.04, delay: i * 0.04 })); break;
        case 'swoosh': N(0.45, { vol: 0.25, from: 600, to: 3200, type: 'bandpass' }); T(180, 0.3, { to: 360, vol: 0.04, type: 'triangle' }); break;
        case 'boot': [392, 523, 659, 784].forEach((f, i) => T(f, 0.09, { type: 'triangle', vol: 0.1, delay: i * 0.08 })); break;
        case 'found': [523, 784, 1047, 1568].forEach((f, i) => T(f, 0.1, { vol: 0.08, delay: i * 0.05 })); break;
        case 'gust': { const d = 2.2 + Math.random() * 1.6; N(d, { vol: 0.035 + Math.random() * 0.03, from: 260 + Math.random() * 120, to: 700 + Math.random() * 300, type: 'bandpass', attack: d * 0.45 }); break; }
        case 'close': N(0.3, { vol: 0.2, from: 2800, to: 500, type: 'bandpass' }); T(330, 0.12, { to: 160, vol: 0.06 }); break;
        case 'collect': [659, 880, 1175, 1568, 1976].forEach((f, i) => T(f, 0.09, { vol: 0.08, delay: i * 0.06 })); T(2637, 0.3, { type: 'triangle', vol: 0.06, delay: 0.32 }); break;
        case 'fizzle': N(0.5, { vol: 0.25, from: 3000, to: 200 }); [440, 330, 220].forEach((f, i) => T(f, 0.1, { vol: 0.06, delay: i * 0.1 })); break;
        case 'chirp': { const b = 2400 + Math.random() * 900; T(b, 0.06, { type: 'sine', to: b * 1.3, vol: 0.03 }); T(b * 1.1, 0.07, { type: 'sine', to: b * 0.9, vol: 0.03, delay: 0.09 }); break; }
        case 'cricket': for (let i = 0; i < 3; i++) T(4300, 0.025, { type: 'sine', vol: 0.02, delay: i * 0.05 }); break;
        case 'hoot': T(390, 0.22, { type: 'sine', to: 360, vol: 0.12, attack: 0.04 }); T(360, 0.35, { type: 'sine', to: 330, vol: 0.12, attack: 0.04, delay: 0.32 }); break;
        case 'meow': T(620, 0.12, { type: 'triangle', to: 820, vol: 0.08 }); T(820, 0.28, { type: 'triangle', to: 520, vol: 0.08, delay: 0.11 }); break;
        case 'creak': T(95, 0.5, { type: 'sawtooth', to: 70, vol: 0.05, attack: 0.05 }); break;
        case 'bell': T(1320, 1.2, { type: 'triangle', vol: 0.12 }); T(1980, 0.8, { type: 'sine', vol: 0.05 }); break;
        case 'knock': N(0.06, { vol: 0.4, from: 400 }); N(0.06, { vol: 0.4, from: 400, delay: 0.18 }); N(0.06, { vol: 0.4, from: 400, delay: 0.36 }); break;
        case 'beam': T(200, 1.4, { type: 'sine', to: 1600, vol: 0.12, attack: 0.2 }); N(1.2, { vol: 0.15, from: 800, to: 6000, type: 'bandpass' }); break;
        case 'dial': for (let i = 0; i < 5; i++) N(0.02, { vol: 0.25, from: 2500, type: 'highpass', delay: i * 0.07 }); break;
        case 'gate': T(60, 1.6, { type: 'sawtooth', to: 180, vol: 0.08, attack: 0.3 }); N(1.4, { vol: 0.3, from: 300, to: 2400, type: 'bandpass', delay: 0.4 }); break;
        case 'ring': for (let i = 0; i < 2; i++) { T(1600, 0.35, { vol: 0.05, delay: i * 0.5 }); T(2000, 0.35, { vol: 0.04, delay: i * 0.5 }); } break;
        case 'timewarp': T(1800, 0.9, { type: 'sine', to: 120, vol: 0.1 }); N(0.8, { vol: 0.2, from: 6000, to: 300, type: 'bandpass' }); break;
      }
    },
    /** ambient loops by name ('wind'); remembered even while muted */
    loop(name, on) { this.wanted[name] = !!on; this._applyLoop(name); },
    _levels: {},
    /** turn an ambient loop up or down (0..1), e.g. louder near the stream */
    loopLevel(name, v) { this._levels[name] = v; const l = this.loops[name]; if (l && l.level) l.level(v); },
    _applyLoop(name) {
      const want = this.wanted[name] && !this.muted && !this.locked && A42.settings.get('ambience'), cur = this.loops[name];
      if (want && !cur) {
        const c = this._ensure(); if (!c) return;
        if (name === 'wind') {
          const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
          src.buffer = this.noiseBuf; src.loop = true; f.type = 'bandpass'; f.frequency.value = 520; f.Q.value = 0.7;
          g.gain.value = 0.0001; g.gain.exponentialRampToValueAtTime(0.11, c.currentTime + 0.6);
          lfo.frequency.value = 0.31; lg.gain.value = 260; lfo.connect(lg); lg.connect(f.frequency);
          src.connect(f); f.connect(g); g.connect(this.master); src.start(); lfo.start();
          this.loops[name] = { stop: () => { try { g.gain.setTargetAtTime(0.0001, c.currentTime, 0.08); src.stop(c.currentTime + 0.4); lfo.stop(c.currentTime + 0.4); } catch (e) { } } };
        }
        if (name === 'brook') { // a babbling brook: soft swells with pauses, and the odd bubble
          const src = c.createBufferSource(), lp = c.createBiquadFilter(), hp = c.createBiquadFilter(), swell = c.createGain(), level = c.createGain();
          src.buffer = this.noiseBuf; src.loop = true;
          lp.type = 'lowpass'; lp.frequency.value = 650; hp.type = 'highpass'; hp.frequency.value = 180;
          swell.gain.value = 0.0001; level.gain.value = this._levels[name] == null ? 1 : this._levels[name];
          src.connect(lp); lp.connect(hp); hp.connect(swell); swell.connect(level); level.connect(this.master); src.start();
          let alive = true, timer = null;
          const R = (a, b) => a + Math.random() * (b - a);
          const cycle = () => {
            if (!alive) return;
            const now = c.currentTime, up = R(1.5, 3), hold = R(1, 4), down = R(2, 4), rest = R(3, 10), peak = R(0.012, 0.03);
            swell.gain.setTargetAtTime(peak, now, up / 3);
            swell.gain.setTargetAtTime(0.0001, now + up + hold, down / 3);
            const n = 2 + Math.floor(Math.random() * 4);
            for (let i = 0; i < n; i++) {
              const at = now + R(0.4, up + hold), f = R(520, 1100), o = c.createOscillator(), og = c.createGain();
              o.type = 'sine'; o.frequency.setValueAtTime(f, at); o.frequency.exponentialRampToValueAtTime(f * 1.7, at + 0.07);
              og.gain.setValueAtTime(0.0001, at); og.gain.exponentialRampToValueAtTime(0.012, at + 0.01); og.gain.exponentialRampToValueAtTime(0.0001, at + 0.08);
              o.connect(og); og.connect(level); o.start(at); o.stop(at + 0.1);
            }
            timer = setTimeout(cycle, (up + hold + down + rest) * 1000);
          };
          cycle();
          this.loops[name] = {
            level: v => { try { level.gain.setTargetAtTime(Math.max(0.0001, v), c.currentTime, 0.4); } catch (e) { } },
            stop: () => { alive = false; clearTimeout(timer); try { swell.gain.setTargetAtTime(0.0001, c.currentTime, 0.1); src.stop(c.currentTime + 0.6); } catch (e) { } }
          };
        }
        if (name === 'hum') { // deep-space drone
          const g = c.createGain(), oscs = [55, 55.4, 82.4].map((f, i) => { const o = c.createOscillator(); o.type = i === 2 ? 'triangle' : 'sine'; o.frequency.value = f; o.connect(g); o.start(); return o; });
          g.gain.value = 0.0001; g.gain.exponentialRampToValueAtTime(0.07, c.currentTime + 1.2); g.connect(this.master);
          this.loops[name] = { stop: () => { try { g.gain.setTargetAtTime(0.0001, c.currentTime, 0.15); oscs.forEach(o => o.stop(c.currentTime + 0.8)); } catch (e) { } } };
        }
      } else if (!want && cur) { cur.stop(); delete this.loops[name]; }
    }
  };

  (function () {
    const go = () => { sfx.unlock(); ['pointerdown', 'keydown', 'touchstart'].forEach(ev => global.removeEventListener(ev, go, true)); };
    ['pointerdown', 'keydown', 'touchstart'].forEach(ev => global.addEventListener(ev, go, true));
  })();
  // sound is on and the visitor clicked their way here: many browsers let audio start without waiting for another tap
  setTimeout(() => {
    if (sfx.muted || !sfx.locked) return;
    try {
      const c = sfx._ensure(); if (!c) return;
      const ok = () => { if (c.state === 'running' && sfx.locked) sfx.unlock(); };
      c.addEventListener && c.addEventListener('statechange', ok);
      const p = c.resume(); if (p && p.then) p.then(ok, () => { });
      ok();
    } catch (e) { }
  }, 0);

  /* ======================================================================
   * DOM UI (labels are rendered with the bitmap font onto small canvases)
   * ==================================================================== */
  const css = `
  html,body{margin:0;height:100%;overflow:hidden;background:${P.ink};-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent;overscroll-behavior:none;}
  input,textarea,[contenteditable="true"]{-webkit-user-select:text;user-select:text;}
  img,canvas{-webkit-user-drag:none;}
  button,a,[role=button],input,select,textarea,.a42-dlg{touch-action:manipulation;}
  .a42-stage{position:fixed;left:0;top:0;image-rendering:pixelated;image-rendering:crisp-edges;outline:none;touch-action:none;-webkit-tap-highlight-color:transparent;}
  .a42-ui{position:fixed;inset:0;pointer-events:none;z-index:5;}
  .a42-ui > *{pointer-events:auto;position:absolute;}
  .a42-ui canvas{image-rendering:pixelated;image-rendering:crisp-edges;display:block;pointer-events:none;}
  .a42-mark{display:block;opacity:.55;border-radius:3px;transition:opacity .15s;top:calc(env(safe-area-inset-top,0px) + var(--px)*4);left:calc(env(safe-area-inset-left,0px) + var(--px)*4);}
  .a42-mark:hover,.a42-mark:focus-visible{opacity:.95;}
  .a42-mark:focus-visible{outline:2px solid ${P.gold};outline-offset:3px;}
  .a42-credit{right:calc(env(safe-area-inset-right,0px) + 8px);bottom:calc(env(safe-area-inset-bottom,0px) + 6px);font:500 11px/1.3 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;letter-spacing:.02em;color:${P.cloud};opacity:.85;text-shadow:0 1px 0 ${P.ink},0 0 3px ${P.ink};white-space:nowrap;}
  .a42-credit a{color:${P.goldHi};text-decoration:underline;text-underline-offset:2px;border-radius:2px;}
  .a42-credit a:hover,.a42-credit a:focus-visible{color:#fff;}
  .a42-credit a:focus-visible,.a42-sound:focus-visible,.a42-btn:focus-visible{outline:2px solid ${P.gold};outline-offset:3px;}
  .a42-gear{left:calc(env(safe-area-inset-left,0px) + var(--px)*3);bottom:calc(env(safe-area-inset-bottom,0px) + var(--px)*3);background:none;border:0;padding:0;cursor:pointer;opacity:.85;}
  .a42-gear:hover{opacity:1;}.a42-gear:focus-visible{outline:2px solid ${P.gold};outline-offset:3px;}
  .a42-sound{left:calc(env(safe-area-inset-left,0px) + var(--px)*19);bottom:calc(env(safe-area-inset-bottom,0px) + var(--px)*3);background:none;border:0;padding:0;cursor:pointer;opacity:.85;}
  .a42-sound:hover{opacity:1;}
  .a42-closedtag{left:50%;transform:translateX(-50%);bottom:calc(env(safe-area-inset-bottom,0px) + 26px);opacity:.6;cursor:pointer;line-height:0;}
  .a42-closedtag:hover{opacity:1;}.a42-closedtag:focus-visible{outline:2px solid ${P.gold};outline-offset:3px;}
  .a42-board{left:calc(env(safe-area-inset-left,0px) + var(--px)*35);bottom:calc(env(safe-area-inset-bottom,0px) + var(--px)*3);background:none;border:0;padding:0;cursor:pointer;opacity:.85;}
  .a42-board:hover{opacity:1;}.a42-board:focus-visible{outline:2px solid ${P.gold};outline-offset:3px;}
  .a42-btnwrap{left:50%;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:calc(var(--px)*3);}
  .a42-btn{background:none;border:0;padding:0;cursor:pointer;}
  .a42-btnrow{flex-direction:row;flex-wrap:wrap;justify-content:center;align-items:center;gap:calc(var(--px)*4) calc(var(--px)*8);width:max-content;max-width:calc(100% - 16px);}
  .a42-btncol{display:flex;flex-direction:column;align-items:center;gap:calc(var(--px)*3);}
  .a42-ui [hidden]{display:none!important;}
  .a42-pulse{animation:a42pulse .9s steps(2) infinite;opacity:1!important;}
  @keyframes a42pulse{50%{transform:scale(1.25);filter:brightness(1.6);}}
  .a42-btnlink{display:block;}
  .a42-btnlink:hover,.a42-btnlink:focus-visible{filter:brightness(1.25);}
  .a42-btnlink:focus-visible{outline:2px solid ${P.gold};outline-offset:3px;}
  .a42-sr{position:absolute!important;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;}
  `;
  function injectCSS() {
    if (document.getElementById('a42-kit-css')) return;
    const s = document.createElement('style'); s.id = 'a42-kit-css'; s.textContent = css; document.head.appendChild(s);
  }
  let uiRoot = null, live = null, creditEl = null, creditInfo = { name: 'i-01000011-01001010', href: 'https://i-01000011-01001010.dev/' };
  const uiItems = [];
  function root() {
    if (uiRoot) return uiRoot;
    injectCSS();
    uiRoot = document.createElement('div'); uiRoot.className = 'a42-ui'; document.body.appendChild(uiRoot);
    return uiRoot;
  }
  /** put a canvas into an element at the current pixel scale */
  function blit(el, c, scale) {
    const s = scale || A42.S;
    c.style.width = c.width * s + 'px'; c.style.height = c.height * s + 'px';
    el.replaceChildren(c);
  }
  A42.say = function (text) {
    if (!live) { live = document.createElement('div'); live.className = 'a42-sr'; live.setAttribute('aria-live', 'polite'); document.body.appendChild(live); }
    live.textContent = '';
    setTimeout(() => { live.textContent = text; }, 30);
  };

  A42.ui = {
    _rerender() { uiItems.forEach(f => f()); },
    /** put a canvas into an element at the pixel scale (or a custom scale) */
    blit(el, c, scale) { blit(el, c, scale); },
    /**
     * Corner mark, top-left, slightly see-through. It links home.
     * href defaults to the relative 'index.html', so the whole set of pages
     * keeps working if it moves into a subfolder.
     */
    mark(text, href) {
      const el = document.createElement('a'); el.className = 'a42-mark';
      el.href = href || 'index.html'; el.setAttribute('aria-label', (text || 'A42') + ' home'); el.title = 'Back to ' + (text || 'A42');
      root().appendChild(el);
      const r = () => blit(el, A42.textCanvas(text || 'A42', { size: 'l', color: P.white, outline: P.ink, shadow: P.inkSoft }));
      uiItems.push(r); r();
      return el;
    },
    /** "Game by <name>" credit, bottom-right; the name links out. It stays on screen only on the title page and the falling disk;
     *  everywhere else it lives in the settings window, with the Privacy and Feedback links (pass {keep:true} to force it on screen). */
    credit(name, href, opt) {
      name = name || 'i-01000011-01001010'; href = href || 'https://i-01000011-01001010.dev/';
      creditInfo = { name, href };
      const el = document.createElement('div'); el.className = 'a42-credit';
      const a = document.createElement('a');
      a.href = href; a.target = '_blank'; a.rel = 'noopener'; a.textContent = name;
      el.append('Game by ', a);
      const file = (global.location.pathname.split('/').pop() || '').toLowerCase();
      if ((opt && opt.keep) || /^(index\.html|oracledisk|oracledisk\.html)?$/.test(file)) { root().appendChild(el); creditEl = el; }
      return el;
    },
    /** height taken by the credit line, in internal pixels (for stacking things above it) */
    creditHeight() { return creditEl ? Math.ceil((creditEl.offsetHeight + 6) / A42.S) : 0; },
    /** height used at the bottom-right by the credit line and the satchel, in internal pixels */
    cornerHeight() {
      const sat = document.querySelector('.a42-satchel');
      if (!sat || sat.hidden) return A42.ui.creditHeight();
      return Math.ceil((26 + sat.offsetHeight) / A42.S);
    },
    /** the settings gear, bottom-left (left of the speaker) */
    settingsButton() {
      if (document.querySelector('.a42-gear')) return;
      const b = document.createElement('button'); b.className = 'a42-gear'; b.type = 'button'; b.setAttribute('aria-label', 'Settings');
      root().appendChild(b);
      const GEAR = ['...##...', '.#.##.#.', '.######.', '##....##', '##....##', '.######.', '.#.##.#.', '...##...'];
      const GEAR2 = ['....###....', '.##.###.##.', '.#########.', '.###...###.', '####...####', '####...####', '####...####', '.###...###.', '.#########.', '.##.###.##.', '....###....'];
      const draw = () => blit(b, A42.sprite(11, 11, (x, y) => GEAR2[y][x] === '#' ? P.white : null, { outline: P.ink }));
      b.addEventListener('click', e => { e.stopPropagation(); sfx.play('pop'); A42.ui.settings(); });
      uiItems.push(draw); draw();
    },
    /** the leaderboard trophy, bottom-left (next to the speaker): how many started, how many finished, who and when */
    boardButton() {
      if (document.querySelector('.a42-board') || !A42.track || !A42.track.online()) return;
      A42.ui.settingsButton();
      const b = document.createElement('button'); b.className = 'a42-board'; b.type = 'button'; b.setAttribute('aria-label', 'Leaderboard');
      root().appendChild(b);
      const T = ['.#########.', '##.#####.##', '#..#####..#', '#..#####..#', '.##.###.##.', '...#####...', '....###....', '.....#.....', '.....#.....', '...#####...', '..#######..'];
      const draw = () => blit(b, A42.sprite(11, 11, (x, y) => T[y][x] === '#' ? (y < 7 ? P.goldHi : P.gold) : null, { outline: P.ink }));
      b.addEventListener('click', e => { e.stopPropagation(); sfx.play('pop'); A42.ui.board(); });
      uiItems.push(draw); draw();
    },
    /** speaker toggle, bottom-left. Starts muted; remembers the choice. */
    /**
     * The keeper's tag: when the site is closed to visitors but the keeper is signed in, a small CLOSED tag sits at the
     * bottom centre so they know, and it opens the keeper's dashboard.
     */
    closedTag(href) {
      if (document.querySelector('.a42-closedtag')) return null;
      const el = document.createElement('a'); el.className = 'a42-closedtag';
      el.href = href || '/admin/'; el.title = 'The site is closed to visitors. Open the keeper\'s dashboard';
      el.setAttribute('aria-label', 'The site is closed to visitors. Open the keeper\'s dashboard');
      root().appendChild(el);
      const r = () => {
        const t = A42.textCanvas('CLOSED', { size: 's', color: P.white }), w = t.width + 6, h = t.height + 4;
        const c = A42.canvas(w, h), g = c.getContext('2d');
        g.fillStyle = P.ink; g.fillRect(0, 0, w, h); g.fillStyle = P.red; g.fillRect(1, 1, w - 2, h - 2);
        g.clearRect(0, 0, 1, 1); g.clearRect(w - 1, 0, 1, 1); g.clearRect(0, h - 1, 1, 1); g.clearRect(w - 1, h - 1, 1, 1);
        g.drawImage(t, 3, 2); blit(el, c, A42.S >= 5 ? 2 : 1.5);   // kept small on purpose, so it never gets in the game's way
      };
      uiItems.push(r); r();
      return el;
    },
    soundToggle() {
      A42.ui.settingsButton();
      const b = document.createElement('button'); b.className = 'a42-sound'; b.type = 'button';
      root().appendChild(b);
      const draw = () => {
        const on = !sfx.muted;
        b.setAttribute('aria-pressed', String(on));
        b.setAttribute('aria-label', on ? 'Sound on. Turn sound off' : 'Sound off. Turn sound on');
        const icon = A42.sprite(13, 9, (x, y) => {
          // speaker body
          if (x >= 0 && x <= 2 && y >= 3 && y <= 5) return P.white;
          if (x >= 3 && x <= 5 && y >= 5 - (x - 1) && y <= 3 + (x - 1)) return P.white;
          if (on) {
            if (x === 7 && y >= 3 && y <= 5) return P.goldHi;
            if (x === 9 && y >= 2 && y <= 6) return P.goldHi;
            if (x === 11 && y >= 1 && y <= 7) return P.goldHi;
            if ((x === 8 && (y === 2 || y === 6)) || (x === 10 && (y === 1 || y === 7))) return P.goldHi;
          } else {
            if ((x - 7 === y - 2 || x - 7 === 6 - y) && x >= 7 && x <= 11) return P.red;
          }
          return null;
        }, { outline: P.ink });
        blit(b, icon);
      };
      b.addEventListener('click', e => { e.stopPropagation(); sfx.setMuted(!sfx.muted); draw(); if (!sfx.muted) sfx.play('pop'); });
      sfx.onChange(() => { draw(); if (!sfx.muted) b.classList.remove('a42-pulse'); });
      uiItems.push(draw); draw();
      return b;
    },
    /**
     * Chunky pixel push-button.
     * A42.ui.button({lines:['ENGAGE','DRIVE'], sub:'caption', label:'aria text', onPress})
     * returns {el, show(yInternal), hide()}
     */
    /**
     * Two or more push-buttons side by side (they wrap onto a second line on a very narrow screen).
     * A42.ui.buttonRow([defs same as button()]) returns {el, buttons, show(yInternal), hide()}
     */
    buttonRow(defs) {
      const el = document.createElement('div'); el.className = 'a42-btnwrap a42-btnrow'; el.hidden = true;
      root().appendChild(el);
      const buttons = defs.map(d => A42.ui.button(Object.assign({}, d, { parent: el })));
      let y = 0;
      uiItems.push(() => { if (!el.hidden) el.style.top = Math.round(y * A42.S) + 'px'; });
      return {
        el, buttons,
        show(yInternal) { y = yInternal; el.style.top = Math.round(y * A42.S) + 'px'; el.hidden = false; buttons.forEach(b => b.show(yInternal)); },
        hide() { el.hidden = true; }
      };
    },
    button(o) {
      const own = !o.parent;      // inside a buttonRow the row positions it, otherwise it floats on its own
      const wrap = document.createElement('div'); wrap.className = own ? 'a42-btnwrap' : 'a42-btncol'; wrap.hidden = own;
      const b = document.createElement('button'); b.className = 'a42-btn'; b.type = 'button';
      b.setAttribute('aria-label', o.label || (o.lines || []).join(' '));
      const sub = document.createElement('div'); sub.setAttribute('aria-hidden', 'true');
      wrap.append(b, sub); (o.parent || root()).appendChild(wrap);
      let link = null;
      if (o.link) {
        link = document.createElement('a'); link.className = 'a42-btnlink'; link.href = o.link.href;
        if (!o.link.sameTab) { link.target = '_blank'; link.rel = 'noopener'; }
        link.textContent = o.link.text; wrap.appendChild(link);
      }
      let pressed = false, busy = false, y = 0;
      const face = o.face || P.gold, faceHi = o.faceHi || P.goldHi, side = o.side || P.orange, sideDk = o.sideDk || P.orangeDk;
      const render = () => {
        const lineH = FONT_METRICS.s.line, padX = 9, padY = 6, depth = 4;
        if (o.square) {   // a square button with a raised picture on it: o.square = {size, icon:'house'}
          const d = o.square.size || 40, off = pressed ? depth - 1 : 0;
          const c = A42.canvas(d + 2, d + depth + 2), g = c.getContext('2d');
          A42.px.rrect(g, 0, depth, d + 2, d + 2, 4, P.ink);                       // base shadow
          A42.px.rrect(g, 1, depth, d, d, 3, sideDk);                              // side
          A42.px.rrect(g, 1, depth - 1, d, d, 3, side);
          A42.px.rrect(g, 0, off, d + 2, d + 2, 4, P.ink);                         // face outline
          A42.px.rrect(g, 1, off + 1, d, d, 3, face);
          g.fillStyle = faceHi; g.fillRect(4, off + 2, d - 6, 1); g.fillRect(2, off + 4, 1, d - 6);
          if (o.square.icon === 'house') {
            const pat = ['......#......', '.....###.....', '....#####....', '...#######...', '..#########..', '.###########.', '#############', '.###########.', '.####...####.', '.####...####.', '.####...####.'];
            const sc = 2, ox = Math.round(1 + d / 2 - pat[0].length * sc / 2), oy = Math.round(off + 1 + d / 2 - pat.length * sc / 2);
            const put = (dx, dy, col) => { g.fillStyle = col; pat.forEach((row, yy) => { for (let xx = 0; xx < row.length; xx++) if (row[xx] === '#') g.fillRect(ox + xx * sc + dx, oy + yy * sc + dy, sc, sc); }); };
            put(2, 2, side); put(1, 1, sideDk); put(-1, -1, faceHi); put(0, 0, '#ffdc66');                 // embossed: light up-left, shade down-right, same colour as the button on top
            g.fillStyle = side; g.fillRect(ox + 4 * sc, oy + 8 * sc, 5 * sc, 3 * sc); g.fillStyle = sideDk; g.fillRect(ox + 4 * sc, oy + 8 * sc, 5 * sc, 1); g.fillRect(ox + 4 * sc, oy + 8 * sc, 1, 3 * sc);   // the door, pressed in
          }
          blit(b, c);
          if (o.sub) blit(sub, A42.textCanvas(o.sub, { color: P.cloud, outline: P.ink }));
          if (own) wrap.style.top = Math.round(y * A42.S) + 'px';
          return;
        }
        if (o.round) {   // a round button with a little picture on it: o.round = {size, icon:'infinity' | 'restart'}
          const d = o.round.size || 30, r = d / 2, cx = r + 1, cy = r + 1, off = pressed ? depth - 1 : 0;
          const c = A42.canvas(d + 2, d + depth + 2), g = c.getContext('2d');
          A42.px.circle(g, cx, cy + depth, r + 1, P.ink);                        // base shadow
          A42.px.circle(g, cx, cy + depth - 1, r, sideDk);                       // side
          A42.px.circle(g, cx, cy + off, r + 1, P.ink);                          // face outline
          A42.px.circle(g, cx, cy + off, r, face);
          // the shine: a curved glint and a dot on the upper left, drawn inside the face (never on the rim)
          g.fillStyle = faceHi;
          for (let a = 205; a <= 252; a += 2) { const t = a * Math.PI / 180; g.fillRect(Math.round(cx + (r - 3.5) * Math.cos(t)), Math.round(cy + off + (r - 3.5) * Math.sin(t)), 1, 1); }
          for (let a = 262; a <= 268; a += 3) { const t = a * Math.PI / 180; g.fillRect(Math.round(cx + (r - 3.5) * Math.cos(t)), Math.round(cy + off + (r - 3.5) * Math.sin(t)), 1, 1); }
          if (o.round.icon === 'infinity') {
            // a lemniscate drawn two pixels thick, so the two loops read as one ribbon crossing itself
            const a = r * 0.82, ccx = cx, ccy = cy + off;
            for (let i = 0; i < 160; i++) { const t = i / 160 * Math.PI * 2, den = 1 + Math.sin(t) * Math.sin(t); g.fillStyle = P.white; g.fillRect(Math.round(ccx + a * Math.cos(t) / den - 1), Math.round(ccy + a * 1.35 * Math.sin(t) * Math.cos(t) / den - 1), 2, 2); }
          }
          if (o.round.icon === 'restart') {
            // a circular arrow, drawn as a vector on a scratch canvas and then snapped to clean white pixels:
            // an open ring broken at the top, with a head pointing clockwise into the break
            const S = 32, Rr = Math.min(11, r * 0.5), tc = A42.canvas(S, S), tg = tc.getContext('2d'), rad = a => a * Math.PI / 180, m = S / 2;
            tg.strokeStyle = '#fff'; tg.fillStyle = '#fff'; tg.lineWidth = 2.6;
            tg.beginPath(); tg.arc(m, m, Rr, rad(305), rad(255 + 360)); tg.stroke();
            const q = rad(255), hx = m + Rr * Math.cos(q), hy = m + Rr * Math.sin(q), tx = -Math.sin(q), ty = Math.cos(q), nx = -ty, ny = tx;
            tg.beginPath(); tg.moveTo(hx + tx * 6.5, hy + ty * 6.5); tg.lineTo(hx - tx * 1.2 + nx * 4.8, hy - ty * 1.2 + ny * 4.8); tg.lineTo(hx - tx * 1.2 - nx * 4.8, hy - ty * 1.2 - ny * 4.8); tg.closePath(); tg.fill();
            const px = tg.getImageData(0, 0, S, S).data;
            g.fillStyle = P.white;
            for (let yy = 0; yy < S; yy++) for (let xx = 0; xx < S; xx++) if (px[(yy * S + xx) * 4 + 3] >= 128) g.fillRect(Math.round(cx - m + xx), Math.round(cy + off - m + yy), 1, 1);
          }
          blit(b, c);
          if (o.sub) blit(sub, A42.textCanvas(o.sub, { color: P.cloud, outline: P.ink }));
          if (own) wrap.style.top = Math.round(y * A42.S) + 'px';
          return;
        }
        let tw = 0; o.lines.forEach(l => { tw = Math.max(tw, A42.font.measure(l, 's')); });
        const bw = tw + padX * 2, bh = o.lines.length * lineH - 2 + padY * 2;
        const c = A42.canvas(bw + 2, bh + depth + 2), g = c.getContext('2d');
        const off = pressed ? depth - 1 : 0;
        A42.px.rrect(g, 0, 1 + depth - 1, bw + 2, bh + 2 - 1, 4, P.ink);          // base shadow
        A42.px.rrect(g, 1, 1 + depth - 1, bw, bh, 3, sideDk);                     // side
        A42.px.rrect(g, 1, depth - 1, bw, bh, 3, side);
        A42.px.rrect(g, 0, off, bw + 2, bh + 2, 4, P.ink);                        // face outline
        A42.px.rrect(g, 1, off + 1, bw, bh, 3, face);
        g.fillStyle = faceHi; g.fillRect(4, off + 2, bw - 6, 1); g.fillRect(2, off + 4, 1, bh - 6);
        o.lines.forEach((l, i) => A42.text(g, l, 1 + bw / 2, off + 1 + padY + i * lineH, { color: P.ink, align: 'center' }));
        blit(b, c);
        if (o.sub) blit(sub, A42.textCanvas(o.sub, { color: P.cloud, outline: P.ink }));
        if (link) {
          const t = A42.textCanvas(o.link.text, { color: P.goldHi, outline: P.ink });
          const c2 = A42.canvas(t.width, t.height + 1), g2 = c2.getContext('2d');
          g2.drawImage(t, 0, 0); g2.fillStyle = P.gold; g2.fillRect(1, t.height - 1, t.width - 2, 1);
          link.setAttribute('aria-label', o.link.text); blit(link, c2);
        }
        if (own) wrap.style.top = Math.round(y * A42.S) + 'px';
      };
      const set = p => { if (pressed !== p) { pressed = p; render(); } };
      b.addEventListener('pointerdown', e => { e.stopPropagation(); set(true); });
      b.addEventListener('pointerleave', () => { if (!busy) set(false); });
      const fire = () => {
        if (busy) return;
        busy = true; set(true); sfx.play('press');
        setTimeout(() => { busy = false; o.onPress && o.onPress(); }, 260);
      };
      b.addEventListener('pointerup', e => { if (busy) return; if (pressed) { e.preventDefault(); fire(); } });
      b.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') set(true); });
      b.addEventListener('click', e => { e.stopPropagation(); fire(); });
      uiItems.push(() => { if (!wrap.hidden) render(); });
      return {
        el: wrap,
        show(yInternal) { y = yInternal; pressed = false; busy = false; wrap.hidden = false; render(); },
        hide() { wrap.hidden = true; },
        focus() { try { b.focus({ preventScroll: true }); } catch (e) { } }
      };
    }
  };

  /* ======================================================================
   * STAGE: scaled canvas + loop + pointer
   * ==================================================================== */
  /**
   * A42.stage({minDim=180, resize(w,h,s), update(dt), draw(g,w,h), pointer(type,x,y,e), hover(x,y), key(e), label})
   * The internal canvas's shortest side is about minDim pixels.
   */
  A42.stage = function (o) {
    injectCSS(); root();
    const cv = document.createElement('canvas');
    cv.className = 'a42-stage'; cv.tabIndex = 0;
    cv.setAttribute('role', 'img'); if (o.label) cv.setAttribute('aria-label', o.label);
    document.body.insertBefore(cv, document.body.firstChild);
    const g = cv.getContext('2d');
    const probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)';
    document.body.appendChild(probe);
    function resize() {
      const vw = Math.max(1, global.innerWidth), vh = Math.max(1, global.innerHeight);
      const s = o.scale ? Math.max(1, o.scale(vw, vh)) : Math.max(2, Math.round(Math.min(vw, vh) / (o.minDim || 180)));
      const w = Math.ceil(vw / s), h = Math.ceil(vh / s);
      cv.width = w; cv.height = h; cv.style.width = w * s + 'px'; cv.style.height = h * s + 'px';
      g.imageSmoothingEnabled = false;
      A42.W = w; A42.H = h; A42.S = s;
      document.documentElement.style.setProperty('--px', s + 'px');
      const cs = getComputedStyle(probe);
      A42.insets = { t: Math.ceil(parseFloat(cs.paddingTop) / s) || 0, r: Math.ceil(parseFloat(cs.paddingRight) / s) || 0, b: Math.ceil(parseFloat(cs.paddingBottom) / s) || 0, l: Math.ceil(parseFloat(cs.paddingLeft) / s) || 0 };
      o.resize && o.resize(w, h, s);
      A42.ui._rerender();
    }
    let rt = null;
    global.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(resize, 60); });
    resize();
    const toInt = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / A42.S, (e.clientY - r.top) / A42.S]; };
    // no accidental zoom on the game itself: iOS reports pinches as gestures, and a second finger on the canvas should never scroll or zoom the page
    ['gesturestart', 'gesturechange', 'gestureend'].forEach(ev => document.addEventListener(ev, e => { const c = e.target && e.target.classList; if (c && (c.contains('a42-stage') || c.contains('a42-scope'))) e.preventDefault(); }, { passive: false }));
    cv.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
    cv.addEventListener('pointerdown', e => { const [x, y] = toInt(e); if (o.drag) { try { cv.setPointerCapture(e.pointerId); } catch (er) { } } o.pointer && o.pointer('down', x, y, e); });
    cv.addEventListener('pointermove', e => { const [x, y] = toInt(e); cv.style.cursor = o.hover && o.hover(x, y) ? 'pointer' : (o.drag ? 'grab' : 'default'); o.pointer && o.pointer('move', x, y, e); });
    cv.addEventListener('pointerup', e => { const [x, y] = toInt(e); o.pointer && o.pointer('up', x, y, e); });
    cv.addEventListener('pointercancel', e => { const [x, y] = toInt(e); o.pointer && o.pointer('cancel', x, y, e); });
    global.addEventListener('keydown', e => { o.key && o.key(e); });
    let last = performance.now();
    function frame(now) {
      // scenes step their animations in 60ths of a second, so cap drawing at about 60 frames a second
      // (120 Hz and 144 Hz screens would otherwise run everything two or more times too fast)
      if (now - last < 1000 / 64) { requestAnimationFrame(frame); return; }
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
      A42.fx.update(dt);
      o.update && o.update(dt);
      g.save();
      const off = A42.fx.offset();
      g.translate(off[0], off[1]);
      o.draw(g, A42.W, A42.H);
      g.restore();
      A42.fx.drawFlash(g, A42.W, A42.H);
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
    return { canvas: cv, ctx: g, resize };
  };


  /* ======================================================================
   * WORLD STATE: collected items, notes, time of day
   * (content such as the item list lives in a42-world.v1.js as A42.world)
   * ==================================================================== */
  function loadJSON(k, def) { try { const v = store.get(k); return v ? JSON.parse(v) : def; } catch (e) { return def; } }
  function saveJSON(k, v) { store.set(k, JSON.stringify(v)); }

  A42.inv = {
    _got: null,
    _load() { if (!this._got) this._got = loadJSON('items', {}); return this._got; },
    has(id) { return !!this._load()[id]; },
    list() { return Object.keys(this._load()); },
    count() { const w = A42.world; return this.list().filter(id => !w || w.item(id)).length; },
    total() { return A42.world ? A42.world.items.length : 42; },
    /** collect an item by id; shows the pop-down. Returns true if it was new. */
    collect(id) {
      const got = this._load();
      if (got[id]) return false;
      got[id] = Date.now(); saveJSON('items', got);
      const it = A42.world && A42.world.item(id), name = it ? it.name : id;
      A42.ui.toast('YOU HAVE COLLECTED', name, (A42.world && A42.world.icon && A42.world.icon(id)) || parcelIcon());
      sfx.play('collect');
      if (A42.ui._satchelPulse) A42.ui._satchelPulse();
      A42.say('You have collected ' + name + '. ' + this.count() + ' of ' + this.total() + '.');
      if (A42.track && A42.track.itemsChanged) A42.track.itemsChanged(this.count());
      return true;
    },
    /** take an item back out of the satchel (used when a puzzle needs it handed over) */
    drop(id) { const g = this._load(); if (!g[id]) return false; delete g[id]; saveJSON('items', g); if (A42.ui._satchelPulse) A42.ui._satchelPulse(); return true; },
    reset() { this._got = {}; saveJSON('items', {}); }
  };

  /* ======================================================================
   * DARK: a dithered darkness laid over a room, with soft pools of light.
   * A42.dark.shade(g, ox, oy, RW, RH, level, lights)   level 0 (bright) .. 1 (black)
   * lights: [{ x, y, r, k }]  in room pixels; r is the radius, k (0..1, default 1) how fully it lights
   * ==================================================================== */
  A42.dark = {
    _c: null, _x: null, _img: null,
    shade(g, ox, oy, RW, RH, level, lights) {
      if (level <= 0.001) return;
      if (!this._c || this._c.width !== RW || this._c.height !== RH) { this._c = A42.canvas(RW, RH); this._x = this._c.getContext('2d'); this._img = this._x.createImageData(RW, RH); }
      const d = this._img.data, L = lights || [];
      for (let y = 0; y < RH; y++) for (let x = 0; x < RW; x++) {
        let lit = level;
        for (let i = 0; i < L.length; i++) {
          const l = L[i], dx = x - l.x, dy = (y - l.y) * 1.15;
          if (dx > l.r || dx < -l.r) continue;
          const q = (dx * dx + dy * dy) / (l.r * l.r);
          if (q < 1) lit = Math.min(lit, level * (1 - (1 - q) * (1 - q) * (l.k == null ? 1 : l.k)));
        }
        const o4 = (y * RW + x) * 4, step = Math.floor(lit * 5 + A42.bayer(x, y) - 0.5) / 5;
        if (step <= 0) { d[o4 + 3] = 0; continue; }
        d[o4] = 5; d[o4 + 1] = 6; d[o4 + 2] = 14; d[o4 + 3] = Math.min(240, Math.round(step * 255 * 0.96));
      }
      this._x.putImageData(this._img, 0, 0);
      g.drawImage(this._c, ox, oy);
    }
  };

  /* ======================================================================
   * TOOLS: things you carry in the pouch and use on the world.
   * A tool is not an item: it is never counted, never handed over, and never used up.
   * A hotspot says which tool it wants:  { ..., tool: 'crowbar', use: () => {...} }
   * Tap the slot to take the tool in hand (on a computer it follows the pointer), tap it again, or press Esc, to put it away.
   * With a tool in hand, anything that is not that tool's job just says so. Exits still work.
   * ==================================================================== */
  const TOOL_WRONG = [
    'I don\'t think that was meant to do that.',
    'That tool was never made for this.',
    'Wrong tool for the job. It says so on the handle.',
    'It has been tried before. It went badly.',
    'Not like that. Not with that.',
    'That isn\'t what that\'s for.',
    'The tool declines, politely.',
    'Somebody, somewhere, wrote a warning about this.'
  ];
  const toolArt = {};
  function toolIcon(id) {
    if (toolArt[id]) return toolArt[id];
    const c = A42.canvas(16, 16), g = c.getContext('2d'), R = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); }, L = (a, b, c2, d, col, t) => A42.px.line(g, a, b, c2, d, col, t);
    if (id === 'hc') {                 // the HC Screwdriver: a fat handle, a ring of coils, a thin shaft and a bright point where atoms meet
      L(10, 6, 14, 2, '#2c3550', 4); L(10, 6, 14, 2, '#46506a', 3);
      L(11, 5, 13, 3, '#8aa0c8', 1);
      L(8, 8, 9, 7, '#c8a040', 3);                                                              // brass collar
      R(11, 4, 1, 1, '#5de8ff'); R(12, 3, 1, 1, '#5de8ff');                                      // the power cell
      L(8, 8, 2, 13, '#aab4c8', 1); L(9, 8, 3, 13, '#6a748a', 1);                                // the shaft
      R(1, 13, 2, 2, '#9ff4ff'); R(1, 14, 1, 1, '#ffffff'); R(0, 12, 1, 1, '#5de8ff'); R(3, 15, 1, 1, '#5de8ff'); R(0, 15, 1, 1, '#5de8ff');   // the point
    } else if (id === 'crowbar') {      // plain steel, a hooked claw, a worn tan wrap
      L(14, 1, 4, 11, '#4a5262', 3); L(14, 1, 4, 11, '#8e98a8', 2);
      L(13, 2, 9, 6, '#7a8090', 1);
      L(14, 1, 11, 4, '#c8a878', 3); L(13, 2, 11, 4, '#a8845a', 1);                              // the tan wrap
      L(4, 11, 1, 9, '#8e98a8', 2); L(4, 11, 1, 9, '#4a5262', 1); R(0, 8, 2, 2, '#8e98a8'); R(0, 7, 1, 1, '#4a5262');   // the hook
      R(2, 12, 2, 2, '#8e98a8'); R(1, 13, 1, 1, '#4a5262');
    } else if (id === 'spyglass') {     // a brass spyglass, lens at the bottom left
      L(13, 2, 9, 6, '#7a5a1a', 4); L(13, 2, 9, 6, '#c8a040', 3);
      L(9, 6, 6, 9, '#7a5a1a', 3); L(9, 6, 6, 9, '#d8b858', 2);
      L(6, 9, 3, 12, '#7a5a1a', 4); L(6, 9, 3, 12, '#c8a040', 3);
      R(11, 4, 1, 1, '#f0d27a'); R(7, 8, 1, 1, '#f0d27a');
      R(1, 13, 3, 2, '#4a6a8a'); R(1, 13, 1, 1, '#e8f4ff'); R(2, 14, 1, 1, '#9ab4d8');            // the lens
    } else if (id === 'torch') {        // an ornate old torch with a cold, pale flame
      R(7, 6, 3, 1, '#7a5a1a'); R(6, 7, 5, 1, '#c8a040'); R(6, 8, 5, 1, '#e8c85a'); R(7, 9, 3, 1, '#c8a040');   // the cup
      R(8, 10, 1, 5, '#7a5a1a'); R(7, 11, 3, 1, '#c8a040'); R(7, 13, 3, 1, '#c8a040');                           // the handle
      R(5, 6, 1, 1, '#f0d27a'); R(11, 6, 1, 1, '#f0d27a');
      R(8, 1, 1, 1, '#aef0ff'); R(7, 2, 3, 2, '#aef0ff'); R(7, 4, 3, 2, '#d8fbff'); R(8, 3, 1, 3, '#ffffff'); R(6, 4, 1, 2, '#5de8ff'); R(10, 4, 1, 2, '#5de8ff');   // the flame
    }
    return (toolArt[id] = A42.sprite(16, 16, (x, y) => { const d = g.getImageData(x, y, 1, 1).data; return d[3] ? '#' + [d[0], d[1], d[2]].map(v => v.toString(16).padStart(2, '0')).join('') : null; }, { outline: P.ink }));
  }
  A42.tools = {
    defs: {
      hc: { name: 'HC Screwdriver', hot: [1, 14], line: 'A handheld hadron collider. It does not turn screws. It smashes atoms together at them, one way or the other.' },
      crowbar: { name: 'Crowbar', hot: [1, 9], line: 'Plain steel, a hooked end and a worn wrap on the handle. It has opinions about lids.' },
      spyglass: { name: 'Spyglass', hot: [2, 14], tap: true, line: 'Brass, well used. Tap it to raise it, then sweep the sky. Shy things sometimes pass.' },
      torch: { name: 'Torch', hot: [8, 2], line: 'An old ceremonial torch. The flame is cold, and it has never needed fuel. It leans, very slightly, toward old doors.' }
    },
    order: ['hc', 'crowbar', 'spyglass', 'torch'],
    held: null, ptr: null,
    _got: null,
    _load() { if (!this._got) this._got = loadJSON('tools', {}); return this._got; },
    owned(id) { return !!this._load()[id] || (id === 'spyglass' && !!A42.captain && A42.captain.hasSpyglass()); },
    list() { return this.order.filter(id => this.owned(id)); },
    icon: toolIcon,
    /** add a tool to the pouch, with a pop-down. Returns true if it was new. */
    give(id) {
      const g = this._load(); if (g[id] || !this.defs[id]) return false;
      g[id] = Date.now(); saveJSON('tools', g);
      const d = this.defs[id];
      A42.ui.toast('NEW TOOL FOR THE POUCH', d.name, toolIcon(id));
      sfx.play('collect'); A42.say('You have a new tool in your pouch: ' + d.name + '. ' + d.line);
      A42.ui._rerender(); if (A42.ui._toolsOpen) A42.ui._toolsOpen(true);
      return true;
    },
    /** take a tool in hand; taking the same one again puts it away */
    toggle(id) { if (this.defs[id] && this.defs[id].tap) { if (this.held) this.put(); if (id === 'spyglass') A42.captain.look(); return; } if (this.held === id) this.put(); else this.arm(id); },
    arm(id) {
      if (!this.owned(id)) return;
      this.held = id; sfx.play('blip'); A42.say(this.defs[id].name + ' in hand.');
      if (A42.ui._toolsChanged) A42.ui._toolsChanged();
    },
    put() { if (!this.held) return; this.held = null; sfx.play('swoosh'); A42.say('Tool put away.'); if (A42.ui._toolsChanged) A42.ui._toolsChanged(); },
    /** a tool in hand is used on a hotspot. Right tool and a use() handler: it works. Anything else: the tool says no. */
    apply(h) {
      const id = this.held, want = h && h.tool ? [].concat(h.tool) : [];
      if (id && want.indexOf(id) >= 0 && typeof h.use === 'function') { h.use(id); return true; }
      this.wrong(id); return false;
    },
    wrong(id) {
      const d = this.defs[id || this.held]; sfx.play('fizzle');
      A42.ui.toast((d ? d.name : 'TOOL').toUpperCase(), A42.pick(TOOL_WRONG), toolIcon(id || this.held));
    },
    /** a torch in hand adds a small pool of cold light at the pointer; dark rooms call this from their shade() */
    light(lights, ox, oy) {
      if (this.held !== 'torch' || !this.ptr) return;
      const f = 1 + Math.sin(performance.now() / 85) * 0.035 + Math.sin(performance.now() / 37) * 0.02;
      lights.push({ x: this.ptr.x - ox, y: this.ptr.y - oy, r: Math.round(34 * f), k: 1 });
    },
    /** is this hotspot something a tool in hand should leave alone (an exit)? */
    leavesAlone(h) { return A42.ui.isExit(h); }
  };

  /** notes are clues (gate symbols, phrases). Keys look like 'gate.desert.3'. */
  A42.notes = {
    _n: null,
    _load() { if (!this._n) this._n = loadJSON('notes', {}); return this._n; },
    has(key) { return !!this._load()[key]; },
    add(key, title, text) {
      const n = this._load();
      if (n[key]) return false;
      n[key] = Date.now(); saveJSON('notes', n);
      A42.ui.toast(title || 'NOTE ADDED', text || 'Copied into your satchel notes.', null);
      sfx.play('sparkle');
      if (A42.ui._satchelPulse) A42.ui._satchelPulse();
      return true;
    },
    reset() { this._n = {}; saveJSON('notes', {}); }
  };

  /** time of day: follows the visitor's clock unless they dialed a different time */
  A42.time = {
    PHASES: ['dawn', 'day', 'dusk', 'night'],
    /** colours for a little outdoor view seen through an indoor window or door, at the current time of day */
    view(ph) {
      return ({
        dawn:  { sky: '#f0b0a0', skyLo: '#f8d0b0', land: '#5a6a4a', water: '#7a7aa8', star: null },
        day:   { sky: '#9fd4ee', skyLo: '#c8e0f4', land: '#6a8a5a', water: '#4a7aa8', star: null },
        dusk:  { sky: '#b8708a', skyLo: '#f0a070', land: '#3e5a3a', water: '#4a4a7a', star: null },
        night: { sky: '#141838', skyLo: '#22284a', land: '#1e2e22', water: '#18284a', star: '#c8c8f0' }
      })[ph || this.get()] || null;
    },
    real() {
      const d = new Date(), h = d.getHours() + d.getMinutes() / 60;
      if (h >= 5 && h < 8) return 'dawn';
      if (h >= 8 && h < 17) return 'day';
      if (h >= 17 && h < 20) return 'dusk';
      return 'night';
    },
    override() { const v = store.get('time'); return this.PHASES.indexOf(v) >= 0 ? v : null; },
    get() { return this.override() || this.real(); },
    /** set('night') etc., or set('now') to follow the real clock again */
    set(p) { store.set('time', this.PHASES.indexOf(p) >= 0 ? p : 'now'); if (A42.ui._timeBadge) A42.ui._timeBadge(); }
  };

  /* ======================================================================
   * PAGE TRANSITIONS
   * ==================================================================== */
  /**
   * A42.go('woods.html') moves to another page with a short pixel fade.
   * If A42.world says that page isn't built yet, a "closed" notice shows instead.
   */
  A42.go = function (href, opt) {
    opt = opt || {};
    const file = String(href).split('#')[0].split('?')[0];
    if (A42.world && file && !A42.world.isBuilt(file)) {
      const sc = A42.world.scene(file);
      A42.ui.dialog({
        title: 'CLOSED FOR RENOVATION',
        text: [(sc ? sc.name : 'This place') + ' isn\'t open yet.', opt.closedText || 'A hand-lettered sign says: "Back soon. Probably. Time is relative."'],
        buttons: [{ label: 'OK', primary: true }]
      });
      sfx.play('fizzle');
      return false;
    }
    injectCSS();
    const v = document.createElement('div'); v.className = 'a42-veil'; document.body.appendChild(v);
    if (opt.fade) v.style.transition = 'opacity ' + opt.fade + 's steps(' + Math.max(5, Math.round(opt.fade * 8)) + ')';   // a slow dreamy fade
    requestAnimationFrame(() => v.classList.add('on'));
    if (opt.sound !== false) sfx.play(opt.sound || 'swoosh');
    setTimeout(() => { global.location.href = href; }, opt.fade ? opt.fade * 1000 + 60 : 380);
    return true;
  };

  /**
   * A42.beam('tenforward.html#nun') leaves by transporter: a column of shimmering sparkles
   * swells over the screen, the world dissolves, and the next page materialises with A42.beamIn().
   */
  function transporter(arrive, done) {
    const cv = document.createElement('canvas'), W = 192, H = Math.max(80, Math.round(192 * (global.innerHeight || 600) / (global.innerWidth || 960)));
    cv.width = W; cv.height = H;
    Object.assign(cv.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', zIndex: 55, pointerEvents: 'none', imageRendering: 'pixelated' });
    document.body.appendChild(cv);
    const g = cv.getContext('2d'), D = arrive ? 1.9 : 1.7, N = 420, cols = ['#ffffff', '#e8f8ff', '#a8e4ff', '#7fd0f0', '#ffe9a0'];
    const sp = Array.from({ length: N }, (_, i) => ({ x: W / 2 + (Math.random() + Math.random() + Math.random() - 1.5) * W * 0.42, y: Math.random() * H, v: 6 + Math.random() * 22, ph: Math.random() * 7, i }));
    // the sound: a rising shimmer of little chimes
    const on = !sfx.muted && !sfx.locked;
    if (on) {
      sfx.tone(arrive ? 1400 : 520, 1.5, { type: 'sine', to: arrive ? 520 : 1500, vol: 0.05, attack: 0.3 });
      sfx.tone(arrive ? 2100 : 780, 1.4, { type: 'sine', to: arrive ? 780 : 2250, vol: 0.03, attack: 0.3 });
      for (let i = 0; i < 26; i++) sfx.tone(1800 + Math.random() * 2200, 0.09, { type: 'sine', vol: 0.012, delay: 0.1 + Math.random() * 1.3 });
    }
    const t0 = performance.now();
    (function frame(now) {
      const k = Math.min(1, (now - t0) / 1000 / D), dt = 0.016;
      g.clearRect(0, 0, W, H);
      // the world goes (or comes back): leaving, dark rises in the back half; arriving, the dark drains away
      const dark = arrive ? 1 - Math.min(1, Math.max(0, (k - 0.25) / 0.55)) : Math.min(1, Math.max(0, (k - 0.4) / 0.45));
      if (dark > 0) { g.globalAlpha = dark; g.fillStyle = P.ink; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
      // a soft column of light behind the sparkles
      const swell = Math.sin(Math.PI * Math.min(1, k * 1.05));
      for (let x = 0; x < W; x++) { const d = Math.abs(x - W / 2) / (W * 0.32); if (d < 1) { g.globalAlpha = 0.22 * swell * (1 - d * d); g.fillStyle = '#a8e4ff'; g.fillRect(x, 0, 1, H); } }
      g.globalAlpha = 1;
      // the sparkles: more and more, twinkling as they drift upward, then thinning out
      const dens = Math.min(1, k * 2.6) * (k > 0.8 ? (1 - k) / 0.2 : 1);
      for (const p of sp) {
        p.y -= p.v * dt; if (p.y < -2) p.y = H + 2;
        if (p.i / N > dens) continue;
        const tw = Math.sin(now / 1000 * 18 + p.ph);
        if (tw < -0.2) continue;
        g.fillStyle = cols[(p.i + Math.floor(now / 90)) % cols.length];
        g.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
        if (tw > 0.85) { g.fillRect(Math.round(p.x) - 1, Math.round(p.y), 3, 1); g.fillRect(Math.round(p.x), Math.round(p.y) - 1, 1, 3); }
      }
      if (k < 1) requestAnimationFrame(frame);
      else if (arrive) cv.remove(); else done && done();
    })(t0);
  }
  A42.beam = function (href) {
    injectCSS();
    transporter(false, () => { global.location.href = href; });
    return true;
  };
  A42.beamIn = function () { transporter(true); };

  /* ======================================================================
   * DIALOGS, TOASTS, SATCHEL
   * ==================================================================== */
  const css2 = `
  .a42-veil{position:fixed;inset:0;z-index:50;background:${P.ink};opacity:0;transition:opacity .35s steps(5);pointer-events:none;}
  .a42-veil.on{opacity:1;}
  .a42-dlg{position:fixed;inset:0;z-index:40;display:flex;align-items:center;justify-content:center;padding:16px;padding-left:max(16px,env(safe-area-inset-left,0px));padding-right:max(16px,env(safe-area-inset-right,0px));background:rgba(10,8,30,.6);}
  .a42-dlg[hidden]{display:none!important;}
  .a42-panel{position:relative;box-sizing:border-box;width:min(560px,100%);max-height:calc(100% - 8px);overflow:auto;background:${P.ink};color:${P.cloud};border:3px solid ${P.sky5};box-shadow:0 0 0 3px ${P.ink},8px 8px 0 rgba(0,0,0,.55);border-radius:6px;padding:20px 20px 18px;font:400 16px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;}
  .a42-panel h2{margin:0 36px 12px 0;line-height:0;}
  .a42-panel h2 canvas{image-rendering:pixelated;max-width:100%;height:auto;}
  .a42-panel p{margin:0 0 10px;}
  .a42-panel .a42-btns{display:flex;flex-wrap:wrap;gap:10px;margin-top:14px;}
  .a42-pbtn{font:700 14px/1 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;letter-spacing:.04em;color:${P.ink};background:${P.gold};border:2px solid ${P.ink};border-radius:5px;padding:10px 14px;box-shadow:0 4px 0 ${P.orangeDk};cursor:pointer;}
  .a42-pbtn.alt{background:${P.cloud};box-shadow:0 4px 0 ${P.cloudSh};}
  .a42-pbtn:active{transform:translateY(3px);box-shadow:0 1px 0 ${P.orangeDk};}
  .a42-pbtn:focus-visible,.a42-x:focus-visible,.a42-tile:focus-visible,.a42-tab:focus-visible{outline:2px solid ${P.gold};outline-offset:3px;}
  .a42-x{position:absolute;top:10px;right:10px;width:34px;height:34px;border-radius:5px;border:2px solid ${P.sky5};background:transparent;color:${P.cloud};font:700 18px/1 system-ui,sans-serif;cursor:pointer;}
  .a42-x:hover{background:${P.inkSoft};}
  .a42-toast{position:fixed;z-index:45;top:calc(env(safe-area-inset-top,0px) + 12px);right:calc(env(safe-area-inset-right,0px) + 12px);transform:translateY(-140%);transition:transform .28s steps(4);pointer-events:auto;cursor:pointer;}
  .a42-toast.on{transform:translateY(0);}
  .a42-toast.tap{pointer-events:auto;cursor:pointer;}
  .a42-set{display:grid;gap:14px;margin-top:4px;}
  .a42-set h3{margin:0 0 6px;font:700 13px/1.2 system-ui,sans-serif;letter-spacing:.08em;color:${P.goldHi};}
  .a42-set .hint{margin:4px 0 0;font-size:13px;opacity:.7;}
  .a42-seg{display:flex;flex-wrap:wrap;gap:6px;}
  .a42-seg button{flex:1 1 auto;min-height:40px;padding:6px 10px;border-radius:6px;border:2px solid ${P.sky5};background:transparent;color:${P.cloud};font:600 14px/1.1 system-ui,sans-serif;cursor:pointer;}
  .a42-seg button[aria-pressed=true]{background:${P.gold};border-color:${P.gold};color:${P.ink};}
  .a42-seg button:focus-visible,.a42-set input:focus-visible{outline:2px solid #fff;outline-offset:2px;}
  .a42-set input[type=range]{width:100%;accent-color:${P.gold};}
  .a42-big .a42-panel{font-size:19px;}
  .a42-big .a42-pbtn{font-size:17px;}
  .a42-toast canvas{image-rendering:pixelated;display:block;}
  .a42-satchel{right:calc(env(safe-area-inset-right,0px) + 8px);bottom:calc(env(safe-area-inset-bottom,0px) + 26px);background:none;border:0;padding:0;cursor:pointer;display:flex;align-items:flex-end;gap:6px;}
  .a42-satchel:focus-visible{outline:2px solid ${P.gold};outline-offset:3px;}
  .a42-satchel.bump{animation:a42bump .5s steps(3) 2;}
  @keyframes a42bump{50%{transform:translateY(-6px) scale(1.12);}}
  .a42-timebadge{right:calc(env(safe-area-inset-right,0px) + 8px);bottom:calc(env(safe-area-inset-bottom,0px) + 26px);background:none;border:0;padding:0;cursor:pointer;}
  .a42-tabs{display:flex;gap:8px;margin:0 0 12px;}
  .a42-tab{font:700 13px/1 system-ui,sans-serif;letter-spacing:.06em;padding:8px 12px;border-radius:5px;border:2px solid ${P.sky5};background:transparent;color:${P.cloud};cursor:pointer;}
  .a42-tab[aria-selected="true"]{background:${P.sky5};color:${P.ink};}
  .a42-count{font:700 13px/1 system-ui,sans-serif;letter-spacing:.06em;color:${P.goldHi};margin:0 0 12px;}
  .a42-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px;}
  @media (max-width:420px){.a42-grid{grid-template-columns:repeat(6,minmax(0,1fr));}}
  .a42-tile{aspect-ratio:1;border-radius:5px;border:2px solid ${P.inkSoft};background:#1c1846;display:flex;align-items:center;justify-content:center;padding:0;cursor:pointer;}
  .a42-tile.got{background:#2a2466;border-color:${P.sky5};}
  .a42-tile[aria-pressed="true"]{border-color:${P.gold};}
  .a42-tile{overflow:hidden;}
  .a42-tile canvas{width:72%;height:auto;aspect-ratio:1;image-rendering:pixelated;}
  .a42-detail{min-height:3.2em;margin:12px 0 0;padding:10px 12px;border-radius:5px;background:#1c1846;}
  .a42-detail b{color:${P.goldHi};}
  .a42-notes h3{font:700 13px/1.2 system-ui,sans-serif;letter-spacing:.06em;color:${P.goldHi};margin:14px 0 6px;}
  .a42-slots{display:flex;gap:6px;flex-wrap:wrap;}
  .a42-slot{width:44px;height:44px;border-radius:5px;border:2px dashed ${P.inkSoft};display:flex;align-items:center;justify-content:center;}
  .a42-slot.got{border:2px solid ${P.sky5};background:#2a2466;}
  .a42-slot canvas{width:70%;height:auto;image-rendering:pixelated;}
  .a42-muted{color:#9a96c8;font-size:14px;}
  `;
  function injectCSS2() {
    if (document.getElementById('a42-kit-css2')) return;
    const s = document.createElement('style'); s.id = 'a42-kit-css2'; s.textContent = css2; document.head.appendChild(s);
  }
  function pixelTitle(text, scale) {
    const c = A42.textCanvas(text, { size: 'l', color: P.goldHi, outline: '#000000' });
    const s = scale || Math.max(2, Math.min(3, Math.round(A42.S * 0.5)));
    c.style.width = c.width * s + 'px'; c.style.height = c.height * s + 'px';
    return c;
  }
  A42.ui.pixelTitle = pixelTitle;

  let openDlg = null;
  /**
   * A42.ui.dialog({title, text: 'para' | ['para', ...], content: Element,
   *                buttons: [{label, onPress, primary, alt, keepOpen}], onClose})
   * returns {el, body, close()}
   */
  A42.ui.dialog = function (o) {
    injectCSS(); injectCSS2();
    if (openDlg) openDlg.close(true);
    const wrap = document.createElement('div'); wrap.className = 'a42-dlg';
    const panel = document.createElement('div'); panel.className = 'a42-panel';
    panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'true'); panel.setAttribute('aria-label', o.title || 'Notice');
    const h = document.createElement('h2'); h.appendChild(pixelTitle(o.title || ''));
    const x = document.createElement('button'); x.className = 'a42-x'; x.type = 'button'; x.textContent = '×'; x.setAttribute('aria-label', 'Close');
    const body = document.createElement('div');
    (Array.isArray(o.text) ? o.text : o.text ? [o.text] : []).forEach(t => { const p = document.createElement('p'); p.textContent = t; body.appendChild(p); });
    if (o.content) body.appendChild(o.content);
    panel.append(x, h, body);
    if (o.buttons && o.buttons.length) {
      const bb = document.createElement('div'); bb.className = 'a42-btns';
      o.buttons.forEach(b => {
        const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'a42-pbtn' + (b.alt ? ' alt' : ''); btn.textContent = b.label; if (b.right) btn.style.marginLeft = 'auto';   // {right: true} pushes a button to the far right of the row
        btn.addEventListener('click', () => { sfx.play('press'); if (!b.keepOpen) api.close(); if (b.onPress) b.onPress(); });
        bb.appendChild(btn);
      });
      panel.appendChild(bb);
    }
    wrap.appendChild(panel); document.body.appendChild(wrap);
    const prev = document.activeElement;
    const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); api.close(); } };
    const api = {
      el: panel, body,
      close(silent) {
        if (!wrap.parentNode) return;
        wrap.remove(); document.removeEventListener('keydown', onKey, true);
        if (openDlg === api) openDlg = null;
        try { if (prev && prev.focus) prev.focus({ preventScroll: true }); } catch (e) { }
        if (!silent && o.onClose) o.onClose();
      }
    };
    x.addEventListener('click', () => api.close());
    wrap.addEventListener('pointerdown', e => { if (e.target === wrap) api.close(); });
    document.addEventListener('keydown', onKey, true);
    openDlg = api;
    sfx.play('pop');
    setTimeout(() => { const f = panel.querySelector('.a42-pbtn') || x; try { f.focus({ preventScroll: true }); } catch (e) { } }, 30);
    return api;
  };
  A42.ui.isDialogOpen = () => !!openDlg;
  /** the scene the visitor just came from ('town', 'corridor'...), or '' (rooms use it to start at the right end) */
  A42.cameFrom = () => { try { const u = new URL(document.referrer); if (u.origin !== global.location.origin) return ''; return (u.pathname.split('/').pop() || 'index').replace(/\.html$/, ''); } catch (e) { return ''; } };

  /** the settings panel behind the gear */
  A42.ui.settings = function () {
    const S = A42.settings, wrap = document.createElement('div'); wrap.className = 'a42-set';
    const section = (title, hint) => { const d = document.createElement('div'); const h = document.createElement('h3'); h.textContent = title; d.appendChild(h); if (hint) { const p = document.createElement('p'); p.className = 'hint'; p.textContent = hint; d.hintEl = p; } wrap.appendChild(d); return d; };
    const seg = (parent, opts, cur, onPick, label) => {
      const row = document.createElement('div'); row.className = 'a42-seg'; row.setAttribute('role', 'group'); row.setAttribute('aria-label', label);
      const btns = opts.map(([v, text]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.setAttribute('aria-pressed', String(v === cur())); b.addEventListener('click', () => { onPick(v); btns.forEach((x, i) => x.setAttribute('aria-pressed', String(opts[i][0] === cur()))); sfx.play('tick'); }); row.appendChild(b); return b; });
      parent.appendChild(row); if (parent.hintEl) parent.appendChild(parent.hintEl);
    };
    let dlg = null;
    if (A42.track) {
      const nm = A42.track.name(), who = section('YOUR TRAVELER NAME', nm ? 'This is the name in the record and the guest book.' : 'You\'re traveling nameless. Add a name any time.');
      const row = document.createElement('div'); row.className = 'a42-seg';
      const shown = document.createElement('span'); shown.textContent = nm || '(nameless)'; shown.style.cssText = 'flex:1 1 auto;align-self:center;font:700 17px/1.2 system-ui,sans-serif;color:' + P.goldHi + ';overflow-wrap:anywhere;';
      const b = document.createElement('button'); b.type = 'button'; b.textContent = nm ? 'Change name' : 'Add a name'; b.style.flex = '0 0 auto';
      b.addEventListener('click', () => { sfx.play('tick'); if (dlg) dlg.close(); setTimeout(() => A42.track.ask(() => A42.ui.settings(), { change: true }), 150); });
      row.append(shown, b); who.append(row, who.hintEl);
    }
    if (A42.track && A42.track.online()) {
      const tc = section('TRAVELER CODE', 'Carry your journey to another phone or computer. Your items, notes and name are saved while you play.');
      const row = document.createElement('div'); row.className = 'a42-seg';
      const b1 = document.createElement('button'); b1.type = 'button'; b1.textContent = 'Show my code'; b1.addEventListener('click', () => { sfx.play('tick'); if (dlg) dlg.close(); setTimeout(() => A42.track.showCode(), 150); });
      const b2 = document.createElement('button'); b2.type = 'button'; b2.textContent = 'I have a code'; b2.addEventListener('click', () => { sfx.play('tick'); if (dlg) dlg.close(); setTimeout(() => A42.track.codeDialog(() => A42.ui.settings()), 150); });
      row.append(b1, b2); tc.append(row, tc.hintEl);
      const fg = section('YOUR RECORD', 'Delete everything the record holds about you and start fresh on this device.');
      const row2 = document.createElement('div'); row2.className = 'a42-seg';
      const b3 = document.createElement('button'); b3.type = 'button'; b3.textContent = 'Forget me'; b3.addEventListener('click', () => { sfx.play('tick'); if (dlg) dlg.close(); setTimeout(() => A42.track.forgetMe(), 150); });
      row2.append(b3); fg.append(row2, fg.hintEl);
    }
    seg(section('TAPPING (PHONES AND TABLETS)', 'Doors, ramps and anything else that leaves the scene can ask for a second tap, so you don\'t walk out by accident.'),
      [['smart', 'One tap, exits need two'], ['one', 'One tap for everything'], ['two', 'Two taps for everything']], () => S.get('tap'), v => S.set('tap', v), 'Tapping');
    seg(section('MESSAGES IN THE CORNER', 'How long the little pop-ups at the top right stay up.'),
      [['quick', 'Quick'], ['normal', 'Normal'], ['long', 'Long'], ['tap', 'Until I tap them']], () => S.get('toast'), v => { S.set('toast', v); A42.ui.toast('MESSAGES', v === 'tap' ? 'will now stay up until you tap them. Like this one.' : 'will now stay up for a ' + (v === 'quick' ? 'shorter' : v === 'long' ? 'longer' : 'normal') + ' time. Like this one.', null); }, 'Message time');
    const snd = section('SOUND');
    seg(snd, [['on', 'Sound on'], ['off', 'Sound off']], () => sfx.muted ? 'off' : 'on', v => { sfx.setMuted(v === 'off'); if (v === 'on') sfx.play('pop'); }, 'Sound');
    const vol = document.createElement('input'); vol.type = 'range'; vol.min = '0'; vol.max = '100'; vol.value = String(Math.round(S.get('volume') * 100)); vol.setAttribute('aria-label', 'Volume');
    vol.addEventListener('input', () => S.set('volume', Number(vol.value) / 100)); vol.addEventListener('change', () => sfx.play('blip'));
    const vl = document.createElement('p'); vl.className = 'hint'; vl.textContent = 'Volume'; snd.append(vl, vol);
    seg(snd, [[true, 'Background sounds on'], [false, 'Background sounds off']], () => S.get('ambience'), v => S.set('ambience', v), 'Background sounds');
    seg(section('CALMER EFFECTS', 'Turns off screen shakes and white flashes.'), [[false, 'Off'], [true, 'On']], () => S.get('calm'), v => S.set('calm', v), 'Calmer effects');
    seg(section('BIGGER TEXT', 'Larger text in windows like this one and in the corner messages.'), [[false, 'Off'], [true, 'On']], () => S.get('big'), v => S.set('big', v), 'Bigger text');
    // about: privacy, feedback (it knows which page you came from), and the credit
    { const ab = section('ABOUT'), p = document.createElement('p'); p.className = 'hint';
      const file = (global.location.pathname.split('/').pop() || 'index.html');
      const link = (t, href) => { const a = document.createElement('a'); a.href = href; a.target = '_blank'; a.rel = 'noopener'; a.textContent = t; a.style.cssText = 'color:' + P.goldHi + ';text-decoration:underline;text-underline-offset:2px;'; return a; };
      p.append(link('Privacy', 'privacy.html'), ' | ', link('Send feedback', 'contact.html?from=' + encodeURIComponent(file)), ' | Game by ', link(creditInfo.name, creditInfo.href)); ab.appendChild(p); }
    const note = document.createElement('p'); note.className = 'hint'; note.textContent = 'Settings and your name stay put, even if you turn back time.'; wrap.appendChild(note);
    dlg = A42.ui.dialog({ title: 'SETTINGS', content: wrap, buttons: [{ label: 'Done', primary: true }] });
  };

  /** achievement-style pop-down, top-right */
  // one pop-down at a time: a new one replaces the current one straight away (no queue to spam)
  let toastQ = [], toastBusy = false, toastEl = null, toastTimers = [];
  // {queue: true} waits for the current pop-down instead of replacing it (for a follow-up message)
  A42.ui.toast = function (title, name, icon, opt) {
    if (opt && opt.queue && toastEl) { toastQ.push([title, name, icon]); return; }
    toastTimers.forEach(clearTimeout); toastTimers = [];
    if (toastEl) { toastEl.remove(); toastEl = null; }
    toastQ = [[title, name, icon]];
    nextToast();
  };
  /** how long a pop-down stays up: at least 6 seconds, longer for longer messages (max 11) */
  A42.settings.onChange(() => { if (sfx.master) sfx.master.gain.value = 0.55 * A42.settings.get('volume'); Object.keys(sfx.wanted).forEach(n => sfx._applyLoop(n)); });
  /** taps on phones: should this tap only name the thing (true), or use it (false)? */
  // an exit is a hotspot whose action goes straight to another page (or one marked { exit: true })
  A42.ui.isExit = h => h.exit != null ? !!h.exit : /^\(\)\s*=>\s*\{?\s*A42\.go\(/.test(String(h.act));
  A42.ui.tapArms = (h, selectedId, pointerType) => {
    if (pointerType !== 'touch' && pointerType !== 'pen') return false;
    const m = A42.settings.get('tap');
    if (m === 'one') return false;
    if (m === 'two') return selectedId !== h.id;
    return A42.ui.isExit(h) && selectedId !== h.id;
  };
  A42.ui.labelFor = h => (A42.tools && A42.tools.held && !A42.ui.isExit(h)) ? 'Use ' + A42.tools.defs[A42.tools.held].name + ' on: ' + h.label : h.label;
  /** under an armed label: a small blinking TAP AGAIN tag */
  A42.ui.tapAgainTag = (g, x, y, w) => {
    if (Math.floor(performance.now() / 400) % 2) return;
    const tw = A42.microMeasure('TAP AGAIN') + 6, tx = Math.round(x + w / 2 - tw / 2);
    A42.px.rrect(g, tx - 1, y - 1, tw + 2, 9, 2, '#000000'); A42.px.rrect(g, tx, y, tw, 7, 2, P.gold);
    A42.microText(g, 'TAP AGAIN', tx + 3, y + 1, P.ink);
  };
  A42.ui.toastHold = (title, name) => {
    const base = Math.min(11000, Math.max(6000, 3500 + 55 * (String(title || '').length + String(name || '').length)));
    const m = { quick: 0.6, normal: 1, long: 1.7, tap: 0 }[A42.settings.get('toast')];
    return m === 0 ? 0 : Math.round(base * (m || 1));
  };
  function nextToast() {
    const t = toastQ.shift();
    if (!t) { toastBusy = false; return; }
    toastBusy = true; injectCSS(); injectCSS2();
    const [title, name, icon] = t;
    const s = Math.max(2, Math.round(A42.S * 0.6)) + (A42.settings.get('big') ? 1 : 0);
    const tc = A42.textCanvas(title, { color: P.goldHi, outline: '#000000' });
    const lines = A42.font.wrap(name, 150, 's');
    const ncs = lines.map(l => A42.textCanvas(l, { color: P.white, outline: '#000000' }));
    const iw = icon ? icon.width + 6 : 0;
    const w = Math.max(tc.width, ...ncs.map(c => c.width)) + iw + 14, h = Math.max(icon ? icon.height + 8 : 0, 8 + 11 + ncs.length * 10 + 4);
    const c = A42.canvas(w + 3, h + 3), g = c.getContext('2d');
    A42.px.rrect(g, 3, 3, w, h, 4, '#000000');
    A42.px.rrect(g, 0, 0, w, h, 4, P.gold);
    A42.px.rrect(g, 1, 1, w - 2, h - 2, 3, P.ink);
    if (icon) g.drawImage(icon, 6, Math.round((h - icon.height) / 2));
    g.drawImage(tc, 7 + iw, 5);
    ncs.forEach((nc, i) => g.drawImage(nc, 7 + iw, 16 + i * 10));
    c.style.width = c.width * s + 'px'; c.style.height = c.height * s + 'px';
    const el = document.createElement('div'); el.className = 'a42-toast'; el.setAttribute('aria-hidden', 'true'); el.appendChild(c);
    document.body.appendChild(el); toastEl = el;
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('on')));
    const hold = A42.ui.toastHold(title, name);
    const dismiss = () => { el.classList.remove('on'); setTimeout(() => { el.remove(); if (toastEl === el) toastEl = null; nextToast(); }, 400); };
    // any message can be tapped away, so it never sits on top of what you are doing; "until tapped" just never leaves on its own
    el.classList.add('tap'); el.addEventListener('pointerdown', e => e.stopPropagation()); el.addEventListener('click', e => { e.stopPropagation(); toastTimers.forEach(clearTimeout); toastTimers = []; dismiss(); }, { once: true });
    if (hold) { toastTimers.push(setTimeout(() => el.classList.remove('on'), hold)); toastTimers.push(setTimeout(() => { el.remove(); if (toastEl === el) toastEl = null; nextToast(); }, hold + 400)); }
  }

  /** the bottomless satchel: bottom-right, opens the gallery */
  A42.ui.satchel = function () {
    injectCSS2();
    const b = document.createElement('button'); b.className = 'a42-satchel'; b.type = 'button';
    root().appendChild(b);
    let glow = 0;
    const draw = () => {
      const n = A42.inv.count(), tot = A42.inv.total();
      b.setAttribute('aria-label', 'Open satchel: ' + n + ' of ' + tot + ' items collected');
      const g2 = Math.min(1, 0.25 + (n / tot) * 0.75 + glow);
      const icon = A42.sprite(16, 15, (x, y) => {
        // strap
        if (y <= 3 && (x === 4 || x === 11) ) return '#6a4224';
        if (y === 0 && x > 4 && x < 11) return '#6a4224';
        if (y < 4 || x < 1 || x > 14) return null;
        if (y === 14 && (x < 2 || x > 13)) return null;
        // glow leaking under the flap
        if (y === 8 && x > 2 && x < 13) return A42.bayer(x, y) < g2 ? '#c890f2' : '#7a4cb0';
        if (y < 8) { // flap
          if (y === 7 && (x === 7 || x === 8)) return P.gold; // buckle
          return y === 4 ? '#c08a52' : x < 3 ? '#8a5a32' : '#a8743f';
        }
        if (x === 1 || y === 14) return '#6a4224';
        return (x + y) % 7 === 0 ? '#8a5a32' : '#9a6838';
      }, { outline: P.ink });
      const t = A42.textCanvas(n + '/' + tot, { color: P.goldHi, outline: P.ink });
      const c = A42.canvas(icon.width + t.width + 2, Math.max(icon.height, t.height));
      const g = c.getContext('2d'); g.drawImage(icon, 0, 0); g.drawImage(t, icon.width + 2, c.height - t.height);
      blit(b, c, Math.max(2, Math.round(A42.S * 0.5)));
      if (A42.ui._timeBadge) A42.ui._timeBadge();
    };
    A42.ui._satchelPulse = () => {
      glow = 0.6; draw(); b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump');
      setTimeout(() => { glow = 0; draw(); }, 1200);
    };
    b.addEventListener('click', e => { e.stopPropagation(); sfx.play('swoosh'); A42.ui.gallery(); });
    uiItems.push(draw); draw();
    return b;
  };

  /** the tool pouch, next to the satchel: it opens a row of tool slots. Hidden until you own a tool. */
  A42.ui.pouch = function () {
    injectCSS2();
    if (!document.getElementById('a42-tool-css')) {
      const st = document.createElement('style'); st.id = 'a42-tool-css';
      st.textContent = '.a42-pouch{background:none;border:0;padding:0;cursor:pointer;bottom:calc(env(safe-area-inset-bottom,0px) + 26px);}'
        + '.a42-pouch.on canvas{filter:drop-shadow(0 0 3px #ffcc33);}.a42-pouch:focus-visible{outline:2px solid #ffcc33;outline-offset:3px;}'
        + '.a42-pouch.bump{animation:a42bump .5s steps(3) 2;}'
        + '@keyframes a42ping{0%{box-shadow:0 0 0 0 #ffcc33}100%{box-shadow:0 0 0 12px #ffcc3300}}.a42-ping{animation:a42ping .9s ease-out infinite;border-radius:8px;}'
        + '.a42-toolbar{display:flex;gap:6px;}.a42-toolslot{background:#1c1846;border:2px solid #5a6f94;border-radius:6px;padding:3px;cursor:pointer;display:flex;}'
        + '.a42-toolslot:hover{border-color:#70c6e9;}.a42-toolslot:focus-visible{outline:2px solid #ffcc33;outline-offset:2px;}'
        + '.a42-toolslot[aria-pressed=true]{border-color:#ffcc33;background:#2a2466;}'
        + '.a42-toolcur{position:fixed;left:0;top:0;pointer-events:none;z-index:9;display:none;}.a42-toolcur canvas{image-rendering:pixelated;display:block;}'
        + '.a42-tool-on .a42-stage{cursor:none!important;}'
        + '.a42-toolbadge{position:fixed;top:calc(env(safe-area-inset-top,0px) + 8px);left:50%;transform:translateX(-50%);z-index:6;display:none;align-items:center;gap:8px;background:#0a0a24;border:2px solid #ffcc33;border-radius:8px;padding:4px 10px 4px 6px;font:700 12px/1 system-ui,sans-serif;letter-spacing:.05em;color:#ffe9a8;pointer-events:none;}'
        + '.a42-toolbadge canvas{image-rendering:pixelated;display:block;}';
      document.head.appendChild(st);
    }
    const b = document.createElement('button'); b.className = 'a42-pouch'; b.type = 'button'; b.hidden = true;
    const bar = document.createElement('div'); bar.className = 'a42-toolbar'; bar.hidden = true;
    const cur = document.createElement('div'); cur.className = 'a42-toolcur'; document.body.appendChild(cur);
    const badge = document.createElement('div'); badge.className = 'a42-toolbadge'; document.body.appendChild(badge);
    root().appendChild(b); root().appendChild(bar);
    let open = false, ptype = 'mouse';
    const T = A42.tools;
    const pouchSprite = () => A42.sprite(14, 13, (x, y) => {
      if (y <= 1 && ((x >= 3 && x <= 4) || (x >= 6 && x <= 7) || (x >= 9 && x <= 10))) return x < 5 ? '#7ab0be' : x < 8 ? '#c8a040' : '#aab4c8';      // tool handles peeking out
      if (y < 2) return null;
      if (y < 5) return y === 4 ? '#6a4224' : '#a8743f';                                                                                        // the flap
      if (y === 6 && (x === 6 || x === 7)) return P.gold;                                                                                       // the snap
      if (x === 0 || y === 12) return '#6a4224';
      return (x + y) % 6 === 0 ? '#8a5a32' : '#9a6838';
    }, { outline: P.ink });
    const place = () => {
      const sat = document.querySelector('.a42-satchel'), sw = sat ? sat.getBoundingClientRect().width : 0;
      b.style.right = 'calc(env(safe-area-inset-right,0px) + ' + (16 + sw) + 'px)';
      const pr = b.getBoundingClientRect();
      bar.style.right = b.style.right; bar.style.bottom = 'calc(env(safe-area-inset-bottom,0px) + ' + (26 + Math.max(24, pr.height) + 8) + 'px)';
    };
    const draw = () => {
      const have = T.list(); b.hidden = !have.length; if (!have.length) { bar.hidden = true; return; }
      b.setAttribute('aria-label', 'Tool pouch: ' + have.length + (have.length === 1 ? ' tool' : ' tools') + (T.held ? '. In hand: ' + T.defs[T.held].name : ''));
      b.setAttribute('aria-expanded', String(open)); b.classList.toggle('on', !!T.held);
      blit(b, pouchSprite(), Math.max(2, Math.round(A42.S * 0.5)));
      bar.hidden = !open; bar.replaceChildren();
      have.forEach(id => {
        const s2 = document.createElement('button'); s2.type = 'button'; s2.className = 'a42-toolslot'; s2.setAttribute('aria-pressed', String(T.held === id));
        s2.setAttribute('aria-label', T.defs[id].name + (T.held === id ? ' (in hand, tap to put away)' : ''));
        s2.title = T.defs[id].name;
        const c = A42.canvas(18, 18); c.getContext('2d').drawImage(toolIcon(id), 0, 0); blit(s2, c, Math.max(2, Math.round(A42.S * 0.5)));
        s2.addEventListener('click', e => { e.stopPropagation(); T.toggle(id); });
        bar.appendChild(s2);
      });
      place();
      // what is in hand: the cursor on a computer, a badge at the top on a touch screen
      const ico = T.held ? toolIcon(T.held) : null;
      cur.style.display = 'none'; badge.style.display = 'none';
      document.documentElement.classList.toggle('a42-tool-on', !!T.held && ptype === 'mouse');
      if (ico && ptype === 'mouse') { const c = A42.canvas(18, 18); c.getContext('2d').drawImage(ico, 0, 0); blit(cur, c, Math.max(2, Math.round(A42.S * 0.6))); cur.style.display = 'block'; }
      if (ico && ptype !== 'mouse') {
        const c = A42.canvas(18, 18); c.getContext('2d').drawImage(ico, 0, 0); blit(badge, c, 2);
        const t = document.createElement('span'); t.textContent = T.defs[T.held].name.toUpperCase() + ' IN HAND, TAP IT AGAIN TO PUT AWAY'; badge.appendChild(t); badge.style.display = 'flex';
      }
    };
    A42.ui._toolsChanged = draw; A42.ui._toolsOpen = v => { open = v; draw(); };
    b.addEventListener('click', e => { e.stopPropagation(); open = !open; if (!open && T.held) T.put(); sfx.play('swoosh'); draw(); });
    addEventListener('pointermove', e => {
      if (e.pointerType && e.pointerType !== ptype) { ptype = e.pointerType === 'mouse' ? 'mouse' : 'touch'; if (T.held) draw(); }
      if (T.held && ptype === 'mouse') {
        const hot = T.defs[T.held].hot, k = Math.max(2, Math.round(A42.S * 0.6));
        cur.style.transform = 'translate(' + Math.round(e.clientX - (hot[0] + 1) * k) + 'px,' + Math.round(e.clientY - (hot[1] + 1) * k) + 'px)';
        cur.style.display = A42.ui.isDialogOpen() ? 'none' : 'block';
      }
    }, { passive: true });
    addEventListener('keydown', e => { if (e.key === 'Escape' && T.held && !A42.ui.isDialogOpen()) T.put(); });
    addEventListener('pointerdown', e => { if (e.pointerType && e.pointerType !== 'mouse' && ptype === 'mouse') { ptype = 'touch'; draw(); } }, { passive: true, capture: true });
    uiItems.push(draw); if (T.list().length) open = false; draw();
    return b;
  };

  /** shows when the time of day has been changed away from the real clock */
  A42.ui.timeBadge = function () {
    injectCSS2();
    const b = document.createElement('button'); b.className = 'a42-timebadge'; b.type = 'button'; b.hidden = true;
    root().appendChild(b);
    const draw = () => {
      if (A42.watch && A42.watch.fixed() && A42.track) A42.track.keepTimeWatch();      // mended once: it follows the traveler through a reset from now on
      const o = A42.time.override(), watch = !!(A42.watch && A42.watch.owned());      // the mended time watch is always on show
      b.hidden = !o && !watch;
      if (!o && !watch) return;
      b.setAttribute('aria-label', watch ? 'Your time watch. Tap it to change the time of day.' : 'Time is set to ' + o + '. Dial 0 in the phone booth to return to real time.');
      const icon = watch ? A42.watch.icon('fixed') : A42.sprite(11, 11, (x, y) => {
        const d = Math.hypot(x - 5, y - 5);
        if (d > 5.2) return null;
        if (d > 4.2) return P.red;
        if ((x === 5 && y >= 2 && y <= 5) || (y === 5 && x >= 5 && x <= 7)) return P.ink;
        return P.cloudHi;
      }, { outline: P.ink });
      blit(b, icon, Math.max(2, Math.round(A42.S * 0.5)));
      const sat = document.querySelector('.a42-satchel');
      const sw = sat ? sat.getBoundingClientRect().width : 0, pc = document.querySelector('.a42-pouch'), pw = pc && !pc.hidden ? pc.getBoundingClientRect().width + 8 : 0;
      b.style.right = 'calc(env(safe-area-inset-right,0px) + ' + (14 + sw + pw) + 'px)';
    };
    b.addEventListener('click', e => {
      e.stopPropagation();
      if (A42.watch && A42.watch.owned()) {      // the time watch: any time of day, from anywhere
        const cur = A42.time.get(), set = p => () => { A42.sfx.play('timewarp'); A42.time.set(p); if (A42.fx) A42.fx.flash('#ffffff', 0.35, 0.6); setTimeout(() => { if (A42.ui._onTimeChange) A42.ui._onTimeChange(); else global.location.reload(); }, 450); };
        A42.ui.dialog({ title: 'THE TIME WATCH', text: ['Its little hands do not point at hours. They point at the sky.', 'Right now it is ' + cur + (A42.time.override() ? ', because you said so.' : ', by your own clock.')], buttons: [
          { label: 'Dawn', primary: cur === 'dawn', onPress: set('dawn') }, { label: 'Day', primary: cur === 'day', onPress: set('day') },
          { label: 'Dusk', primary: cur === 'dusk', onPress: set('dusk') }, { label: 'Night', primary: cur === 'night', onPress: set('night') },
          { label: 'My own time', alt: true, onPress: set('now') }
        ] });
        return;
      }
      A42.ui.dialog({ title: 'TIME ADJUSTED', text: ['You\'ve set the world to ' + A42.time.override() + '.', 'Dial 0 in the red phone booth to go back to your own time.'], buttons: [{ label: 'Back to my time now', onPress: () => { A42.time.set('now'); if (A42.ui._onTimeChange) A42.ui._onTimeChange(); } }, { label: 'Keep it', alt: true }] });
    });
    A42.ui._timeBadge = draw;
    uiItems.push(draw); draw();
    return b;
  };

  function glyphCanvas(idx, col) {
    const W = A42.world; if (!W || !W.glyphs[idx]) return null;
    const rows = W.glyphs[idx];
    return A42.sprite(7, 7, (x, y) => rows[y][x] === '#' ? (col || P.sky5) : null);
  }
  A42.ui.glyphCanvas = glyphCanvas;

  /** a plain wrapped parcel, used for any item that doesn't have its own drawing yet */
  let parcel = null;
  function parcelIcon() {
    if (parcel) return parcel;
    return (parcel = A42.sprite(12, 12, (x, y) => {
      if (y < 2 || y > 11 || x < 1 || x > 10) return null;
      if (x === 5 || x === 6 || y === 6) return P.red;
      return (x + y) % 4 === 0 ? '#c49a4a' : '#d8b070';
    }, { outline: P.ink }));
  }
  /** centre any icon on a square, so every gallery tile stays the same shape */
  function squareIcon(ic) {
    const s = Math.max(ic.width, ic.height, 16), c = A42.canvas(s, s);
    c.getContext('2d').drawImage(ic, Math.floor((s - ic.width) / 2), Math.floor((s - ic.height) / 2));
    return c;
  }
  /** the leaderboard window */
  A42.ui.board = async function () {
    const box = document.createElement('div'); box.textContent = 'Asking the guest book keeper...'; box.className = 'a42-muted';
    A42.ui.dialog({ title: 'THE LEADERBOARD', content: box, buttons: [{ label: 'Done', primary: true }] });
    const r = await A42.track.get('/board');
    box.replaceChildren(); box.className = '';
    if (!r || !r.ok) { box.className = 'a42-muted'; box.textContent = 'The board can\'t be reached right now. Try again in a bit.'; return; }
    const fmt = d => { try { return new Date(d).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }); } catch (e) { return ''; } };
    const stat = document.createElement('div'); stat.style.cssText = 'display:flex;gap:10px;margin:0 0 12px;';
    [[r.started, 'JOURNEYS STARTED'], [r.finished, 'JOURNEYS FINISHED']].forEach(([n, l]) => {
      const c = document.createElement('div'); c.style.cssText = 'flex:1;text-align:center;padding:10px 6px;border:2px solid ' + P.gold + ';border-radius:6px;background:' + P.ink + ';';
      const big = document.createElement('div'); big.textContent = String(n); big.style.cssText = 'font:700 26px/1.1 ui-monospace,Menlo,Consolas,monospace;color:' + P.goldHi + ';';
      const sm = document.createElement('div'); sm.textContent = l; sm.style.cssText = 'font:700 11px/1.3 system-ui,sans-serif;letter-spacing:.08em;margin-top:4px;';
      c.append(big, sm); stat.appendChild(c);
    });
    box.appendChild(stat);
    const list = (title, rows) => {
      const h = document.createElement('h3'); h.textContent = title; h.style.cssText = 'margin:10px 0 6px;font:700 13px/1.2 system-ui,sans-serif;letter-spacing:.08em;';
      box.appendChild(h);
      if (!rows.length) { const p = document.createElement('p'); p.className = 'a42-muted'; p.textContent = 'Nobody yet. The book is waiting.'; box.appendChild(p); return; }
      rows.forEach((e, i) => {
        const row = document.createElement('div'); row.style.cssText = 'display:flex;align-items:center;gap:4px;padding:3px 0;font:600 15px/1.3 system-ui,sans-serif;';
        const n = document.createElement('span'); n.textContent = (i + 1) + '.'; n.style.cssText = 'width:24px;opacity:.7;flex:none;';
        const f = A42.track.flag(e.c); const nm = document.createElement('span'); nm.textContent = (e.n || 'A nameless traveler') + (e.cap ? ' \u2605' : ''); nm.style.cssText = 'flex:1;overflow-wrap:anywhere;';
        const d = document.createElement('span'); d.textContent = fmt(e.d); d.style.cssText = 'opacity:.7;font-size:13px;flex:none;';
        row.append(n); if (f) row.appendChild(f); row.append(nm, d); box.appendChild(row);
      });
    };
    list('THE FIRST FIVE TO FINISH, EVER', r.first || []);
    list('THE TEN MOST RECENT', r.recent || []);
  };

  /** the gallery: items grid + notes */
  A42.ui.gallery = function () {
    const W = A42.world;
    const wrap = document.createElement('div');
    const tabs = document.createElement('div'); tabs.className = 'a42-tabs'; tabs.setAttribute('role', 'tablist');
    const tItems = document.createElement('button'), tNotes = document.createElement('button'), tBadges = document.createElement('button');
    [tItems, tNotes, tBadges].forEach((t, i) => { t.className = 'a42-tab'; t.type = 'button'; t.setAttribute('role', 'tab'); t.textContent = ['ITEMS', 'NOTES', 'BADGES'][i]; if (i < 2 || (A42.track && A42.track.online())) tabs.appendChild(t); });
    const pane = document.createElement('div');
    wrap.append(tabs, pane);
    function showItems() {
      tItems.setAttribute('aria-selected', 'true'); tNotes.setAttribute('aria-selected', 'false'); tBadges.setAttribute('aria-selected', 'false');
      pane.replaceChildren();
      const cnt = document.createElement('p'); cnt.className = 'a42-count'; cnt.textContent = A42.inv.count() + ' OF ' + A42.inv.total() + ' COLLECTED';
      const grid = document.createElement('div'); grid.className = 'a42-grid';
      const det = document.createElement('div'); det.className = 'a42-detail'; det.setAttribute('aria-live', 'polite');
      det.textContent = 'Tap an item to look at it.';
      (W ? W.items : []).forEach((it, i) => {
        const got = A42.inv.has(it.id);
        const t = document.createElement('button'); t.type = 'button'; t.className = 'a42-tile' + (got ? ' got' : '');
        t.setAttribute('aria-label', got ? it.name : 'Item ' + (i + 1) + ', not found yet');
        t.appendChild(squareIcon(got ? (W.icon && W.icon(it.id)) || parcelIcon() : A42.textCanvas('?', { color: '#5a55a8' })));
        t.addEventListener('click', () => {
          grid.querySelectorAll('.a42-tile').forEach(e => e.setAttribute('aria-pressed', 'false'));
          t.setAttribute('aria-pressed', 'true');
          det.replaceChildren();
          if (got) { const b = document.createElement('b'); b.textContent = it.name; det.append(b, document.createElement('br'), it.desc);
            if (it.id === 'a37' && A42.watch && !A42.watch.fixed()) det.append(document.createElement('br'), 'Parts found: ' + (2 - A42.watch.missing().length) + ' of 2 (the lens takes the bag of sand\'s place). Bring it, and both parts, to a workbench.'); }
          else { const sc = W.scene(it.scene); det.textContent = 'Not found yet. ' + (sc && sc.hint ? sc.hint : 'Somewhere out there.'); }
        });
        grid.appendChild(t);
      });
      // the watch's missing parts, once you have the watch: not collectibles, just what it needs
      let parts = null;
      if (A42.watch && A42.watch.has() && !A42.watch.fixed()) {
        parts = document.createElement('div'); parts.className = 'a42-slots'; parts.style.cssText = 'align-items:center;margin:8px 0 2px;';
        const lab = document.createElement('span'); lab.className = 'a42-muted'; lab.textContent = 'WATCH PARTS'; lab.style.cssText = 'font:700 12px/1.2 system-ui,sans-serif;letter-spacing:.08em;margin-right:4px;';
        parts.appendChild(lab);
        ['resistor'].forEach(k => {      // the lens is not listed here: it sits in the bag of sand's slot in the grid
          const got = A42.watch.got(k), sl = document.createElement('div'); sl.className = 'a42-slot' + (got ? ' got' : '');
          sl.setAttribute('aria-label', got ? A42.watch.NAMES[k] : 'Part not found yet'); sl.title = got ? A42.watch.NAMES[k] : 'Not found yet';
          if (got) sl.appendChild(squareIcon(A42.watch.partIcon(k))); else sl.textContent = '?';
          parts.appendChild(sl);
        });
      }
      pane.append(cnt, grid); if (parts) pane.appendChild(parts); pane.appendChild(det);
    }
    function showNotes() {
      tItems.setAttribute('aria-selected', 'false'); tNotes.setAttribute('aria-selected', 'true'); tBadges.setAttribute('aria-selected', 'false');
      pane.replaceChildren();
      const box = document.createElement('div'); box.className = 'a42-notes';
      let any = false;
      Object.keys(W ? W.addresses : {}).forEach(k => {
        const ad = W.addresses[k];
        const found = ad.glyphs.map((g, i) => A42.notes.has('gate.' + k + '.' + (i + 1)));
        if (!found.some(Boolean)) return;
        any = true;
        const h = document.createElement('h3'); h.textContent = 'GATE ADDRESS: ' + (found.every(Boolean) ? ad.name.toUpperCase() : 'UNKNOWN WORLD') + ' (' + found.filter(Boolean).length + '/6)';
        const stone = W.stones && W.stones[k];
        if (stone) { const sw = document.createElement('i'); sw.setAttribute('aria-hidden', 'true'); sw.style.cssText = 'display:inline-block;width:12px;height:12px;margin-right:8px;vertical-align:-1px;border:2px solid #1a1726;border-radius:3px;background:' + stone.base + ';box-shadow:inset 2px 2px 0 ' + stone.hi + ',inset -3px -3px 0 ' + stone.dk; h.prepend(sw); }
        const row = document.createElement('div'); row.className = 'a42-slots'; if (stone) row.setAttribute('aria-label', 'Symbols cut into ' + stone.name);
        ad.glyphs.forEach((g, i) => {
          const s = document.createElement('div'); s.className = 'a42-slot' + (found[i] ? ' got' : '');
          s.setAttribute('aria-label', 'Symbol ' + (i + 1) + (found[i] ? ': ' + W.glyphNames[g] : ': missing'));
          if (found[i]) s.appendChild(glyphCanvas(g, P.goldHi));
          row.appendChild(s);
        });
        box.append(h, row);
      });
      const phr = (W && W.phrases ? W.phrases : []).filter(ph => A42.notes.has('phrase.' + ph.id));
      if (phr.length) {
        any = true;
        const h = document.createElement('h3'); h.textContent = 'ALIEN PHRASES (' + phr.length + '/' + W.phrases.length + ')'; box.appendChild(h);
        phr.forEach(ph => { const p = document.createElement('p'); p.style.margin = '0 0 6px'; const b = document.createElement('b'); b.textContent = ph.alien; b.style.letterSpacing = '.08em'; p.append(b, document.createElement('br')); const s = document.createElement('span'); s.className = 'a42-muted'; s.textContent = 'Found: ' + ph.where + '. ' + ((A42.inv.has('a41') || A42.inv.has('a43')) ? 'Meaning: ' + ph.meaning : 'Meaning: unknown. Something in an ear might help.'); p.appendChild(s); box.appendChild(p); });
      }
      if (A42.captain && A42.captain.hasSpyglass()) {
        any = true;
        const h = document.createElement('h3'); h.textContent = 'A SCRAP IN THE SPYGLASS CASE'; box.appendChild(h);
        const p = document.createElement('p'); p.style.margin = '0 0 6px'; p.textContent = A42.captain.HINT; box.appendChild(p);
      }
      if (!any) { const p = document.createElement('p'); p.className = 'a42-muted'; p.textContent = 'No notes yet. Strange symbols and alien phrases turn up on walls, signs, posts and scraps of paper. Click one to copy it here.'; box.appendChild(p); }
      pane.appendChild(box);
    }
    function showBadges() {
      tItems.setAttribute('aria-selected', 'false'); tNotes.setAttribute('aria-selected', 'false'); tBadges.setAttribute('aria-selected', 'true');
      pane.replaceChildren();
      const box = document.createElement('div'); box.className = 'a42-notes'; pane.appendChild(box);
      let mine = A42.track ? A42.track._j('ach', {}) : {};
      Promise.all([A42.track.reg(), A42.track.badges().catch(() => { })]).then(([reg]) => {
        mine = A42.track._j('ach', {});
        if (!reg) { const p = document.createElement('p'); p.className = 'a42-muted'; p.textContent = 'The badge list can\'t be reached right now.'; box.appendChild(p); return; }
        const got = reg.achievements.filter(a => mine[a.key]).length;
        const c = document.createElement('p'); c.className = 'a42-count'; c.textContent = got + ' OF ' + reg.achievements.length + ' BADGES'; box.appendChild(c);
        reg.achievements.forEach(a => {
          const has = !!mine[a.key], p = document.createElement('p'); p.style.cssText = 'margin:0 0 8px;' + (has ? '' : 'opacity:.6;');
          const b = document.createElement('b'); b.textContent = (has ? '\u2605 ' : '\u2606 ') + (has || !a.hidden ? a.title : '???');
          p.append(b, document.createElement('br'), document.createTextNode(has || !a.hidden ? a.desc : 'A secret. Keep exploring.'));
          box.appendChild(p);
        });
      });
    }
    tItems.addEventListener('click', showItems); tNotes.addEventListener('click', showNotes); tBadges.addEventListener('click', showBadges);
    showItems();
    A42.ui.dialog({ title: 'CONTENTS: IMPROBABLY LARGE', content: wrap });
  };


  /* ======================================================================
   * SHARED SCENERY (the same mountains, hills and pines as Little Pondering)
   * ==================================================================== */
  A42.art = {
    /** a tiered pixel pine; base is the ground line at x */
    pine(g, x, base, h, cols, outline) {
      const c0 = (cols && cols[0]) || '#2f6b3a', c1 = (cols && cols[1]) || '#1f4f2a', c2 = (cols && cols[2]) || '#3f8a48', ol = outline || '#231c3a';
      const R = (xx, yy, w, hh, c) => { g.fillStyle = c; g.fillRect(Math.round(xx), Math.round(yy), Math.round(w), Math.round(hh)); };
      R(x - 1, base - Math.min(4, h * 0.15), 2, Math.min(4, h * 0.15), '#5e3a20');
      const tiers = Math.max(2, Math.round(h / 12)), trunk = Math.min(4, h * 0.15);
      for (let t = 0; t < tiers; t++) {
        const ty = base - trunk - (t * (h - trunk)) / tiers, th = (h - trunk) / tiers + Math.min(5, h * 0.12), w = (1 - t / tiers) * h * 0.42 + 1;
        for (let r = 0; r < th; r++) {
          const half = (r / th) * w, yy = Math.round(ty - th + r);
          R(x - half - 1, yy, half * 2 + 2, 1, ol);
          R(x - half, yy, half, 1, c2);
          R(x, yy, half, 1, r % 3 === 0 ? c1 : c0);
        }
      }
    },
    /** a pine on its own little canvas (cached by height); the trunk base is at the bottom centre */
    pineSprite(h, cols) {
      h = Math.max(4, Math.round(h));
      const key = h + '|' + (cols ? cols.join() : '');
      this._pc = this._pc || {};
      if (this._pc[key]) return this._pc[key];
      const w = Math.ceil(h * 0.9) + 4, c = A42.canvas(w, h + 2);
      this.pine(c.getContext('2d'), Math.floor(w / 2), h + 1, h, cols);
      return (this._pc[key] = c);
    },
    /** snow-capped blue mountain range, w x h, peaks between top[0] and top[1] (fractions of h); loops seamlessly */
    mountains(w, h, opt) {
      opt = opt || {};
      const rnd = A42.seeded(opt.seed || 11), peaks = [], n = Math.max(3, Math.round(w / 72)), tp = opt.top || [0.12, 0.34];
      for (let i = 0; i < n; i++) peaks.push([i * (w / n) + rnd() * 40, h * (tp[0] + rnd() * (tp[1] - tp[0])), 0.7 + rnd() * 0.5]);
      const top = x => { let t = 1e9; for (const p of peaks) for (const o of [-w, 0, w]) t = Math.min(t, p[1] + Math.abs(x - p[0] - o) * p[2]); return t + Math.sin(x * 0.7) * 1.2; };
      const nearest = x => { let best = 0, bd = 1e9; for (const p of peaks) for (const o of [-w, 0, w]) { const d = Math.abs(x - p[0] - o); if (d < bd) { bd = d; best = p[0] + o; } } return best; };
      return A42.sprite(w, h, (x, y) => {
        const t = top(x); if (y < t) return null;
        const b = A42.bayer(x, y), right = x > nearest(x);
        if (y < t + 9 + Math.sin(x * 1.3) * 3) return right ? (b < 0.5 ? '#c6cbe8' : '#dfe3f6') : '#f2f4ff';
        if (right) return b < 0.35 ? '#7c81aa' : '#6a6f98';
        return y > h * 0.61 + b * 10 ? '#7c81aa' : '#8a8fb8';
      });
    },
    /** the battered little ship from Little Pondering's landing pad, at any scale (1 = 92 x 44) */
    ship(scale) {
      scale = scale || 1;
      this._sc = this._sc || {};
      const key = Math.round(scale * 100);
      if (this._sc[key]) return this._sc[key];
      const W0 = 92, H0 = 44, w = Math.round(W0 * scale), h = Math.round(H0 * scale), ol = '#231c3a';
      const top = x => 22 - 11 * Math.pow(Math.sin(Math.PI * clamp((x - 6) / 80, 0, 1)), 0.6);
      const c = A42.sprite(w, h, (px, py) => {
        const x = (px + 0.5) / scale, y = (py + 0.5) / scale;
        if (x >= 22 && x <= 38 && y < top(x) && y >= top(x) - (38 - x) * 0.55 - 1) return y < top(x) - 3 ? '#e08a3a' : '#b8bcc8';
        if (x < 10 && y >= 13 && y <= 29) return x < 2 ? '#4a4e5e' : (Math.abs(y - 13) < 1 / scale || Math.abs(y - 29) < 1 / scale) ? '#6a7080' : '#8a90a0';
        if (x < 6 || x > 88) return null;
        const t = top(x), bot = 30 + Math.sin(Math.PI * (x - 6) / 82) * 3;
        if (y < t || y > bot) return null;
        if (x > 84 && (y < t + (x - 84) * 1.5 || y > bot - (x - 84) * 0.8)) return null;
        if (x >= 62 && x <= 78 && y >= t + 2 && y <= t + 6 + (x - 62) * 0.15) return y < t + 3 ? '#e0f4ff' : '#7fd0f0';
        if (y >= 23 && y <= 25.5) return '#e08a3a';
        if (Math.abs((x % 13)) < 1 / scale) return '#8a90a0';
        return y < t + 3 ? '#d6dae4' : y > bot - 4 ? '#8a90a0' : '#b8bcc8';
      }, { outline: ol });
      return (this._sc[key] = c);
    },
    /** rolling green hills with a ridge of small pines; ridge sits around ridgeY; loops seamlessly.
     *  opt: seed, pineMin, pineMax (pine heights), pineEvery (one pine per this many pixels) */
    hills(w, h, ridgeY, opt) {
      opt = opt || {};
      const rnd = A42.seeded(opt.seed || 23), TAU2 = Math.PI * 2;
      const ridge = x => ridgeY + Math.sin(x / w * TAU2 * 2) * 10 + Math.sin(x / w * TAU2 * 5 + 1) * 5;
      const c = A42.sprite(w, h, (x, y) => {
        const r = ridge(x); if (y < r) return null;
        const b = A42.bayer(x, y);
        if (y < r + 3) return b < 0.6 ? '#6aa85a' : '#5a9a4e';
        return y < r + 20 + b * 6 ? '#4f8f4a' : '#447f40';
      });
      const g = c.getContext('2d');
      const pmin = opt.pineMin || 8, pmax = opt.pineMax || 18, every = opt.pineEvery || 11;
      for (let i = 0; i < Math.round(w / every); i++) { const x = rnd() * w, ph = pmin + rnd() * (pmax - pmin); this.pine(g, Math.round(x), Math.round(ridge(x)) + 3, ph, ['#2f6438', '#25522e', '#3b7643']); }
      return c;
    }
  };


  /* ======================================================================
   * ROOM: shared engine for interior scenes (Ten Forward, the diner, ...)
   * ==================================================================== */
  /**
   * A42.room({
   *   width: 320,                 room width in pixels (height is 180 unless you pass height, floor usually at y 150)
   *   height, fit: true           a room that is one picture: the scale is chosen so all of it shows at once, nothing scrolls (phones too)
   *   height, viewH: 180          a tall room that scrolls up and down as well as across: viewH is how much height one screenful is meant to show (startY centres the first view)
   *   label: 'aria label',
   *   build(g, RW, RH),           paint the static room once
   *   live(g, ox, oy, t, dt),     draw moving things each frame (room coords + ox/oy)
   *   hotspots: () => [{ id, x, y, w, h, label, act, when }],
   *   update(dt, t),
   *   top: '#colour', side: '#colour'   fill above / beside the room on tall or very wide screens
   * })
   * Handles scaling, panning (drag + arrows on narrow screens), hover labels,
   * tap-once-to-name / tap-twice-to-use on phones, and a keyboard list of places.
   */
  A42.room = function (o) {
    const RW = o.width || 320, RH = o.height || 180, VIEWH = o.viewH || RH, TALL = RH > VIEWH;
    let belowC = null, base = null, camX = 0, camTarget = null, camV = 0, camY = 0, camTargetY = null, camVY = 0, drag = null, hover = null, selected = null, armed = null, t = 0;
    const api = { ox: 0, oy: 0, t: 0 };
    injectCSS();
    const css3 = document.createElement('style');
    css3.textContent = `.a42-nav{position:fixed;z-index:6;top:50%;transform:translateY(-50%);background:none;border:0;padding:6px;cursor:pointer;opacity:.85;}
      .a42-nav:hover{opacity:1}.a42-nav:focus-visible{outline:2px solid ${P.gold};outline-offset:2px}.a42-nav canvas{image-rendering:pixelated;display:block}
      .a42-nav[hidden]{display:none!important}.a42-navl{left:calc(env(safe-area-inset-left,0px) + 2px)}.a42-navr{right:calc(env(safe-area-inset-right,0px) + 2px)}`;
    document.head.appendChild(css3);
    const navL = document.createElement('button'), navR = document.createElement('button');
    navL.className = 'a42-nav a42-navl'; navR.className = 'a42-nav a42-navr';
    navL.type = navR.type = 'button'; navL.setAttribute('aria-label', 'Look left'); navR.setAttribute('aria-label', 'Look right');
    document.body.append(navL, navR);
    let navU = null, navD = null;
    if (TALL) {
      css3.textContent += `.a42-navu,.a42-navd{left:50%;transform:translateX(-50%);padding:4px 10px}.a42-navu{top:calc(env(safe-area-inset-top,0px) + 56px)}.a42-navd{top:auto;bottom:calc(env(safe-area-inset-bottom,0px) + 4px)}`;
      navU = document.createElement('button'); navD = document.createElement('button');
      navU.className = 'a42-nav a42-navu'; navD.className = 'a42-nav a42-navd'; navU.type = navD.type = 'button';
      navU.setAttribute('aria-label', 'Look up'); navD.setAttribute('aria-label', 'Look down');
      document.body.append(navU, navD);
    }
    const arrowIconV = dir => A42.sprite(11, 7, (x, y) => { const yy = dir < 0 ? y : 6 - y; return Math.abs(x - 5) <= yy && yy <= 5 && Math.abs(x - 5) >= yy - 2 ? P.cloudHi : null; }, { outline: P.ink });
    const arrowIcon = dir => A42.sprite(7, 11, (x, y) => { const xx = dir < 0 ? x : 6 - x; return Math.abs(y - 5) <= xx && xx <= 5 && Math.abs(y - 5) >= xx - 2 ? P.cloudHi : null; }, { outline: P.ink });
    const places = document.createElement('nav'); places.className = 'a42-sr'; places.setAttribute('aria-label', 'Things to look at');
    document.body.appendChild(places);
    const maxCam = () => Math.max(0, RW - A42.W);
    const clampCam = x => clamp(x, 0, maxCam());
    const vscroll = () => TALL && RH > A42.H;                 // a tall room on a screen too short to show all of it
    const maxCamY = () => vscroll() ? RH - A42.H : 0;
    const clampY = y => clamp(y, 0, maxCamY());
    const live = () => (o.hotspots ? o.hotspots() : []).filter(h => !h.when || h.when());
    api.hotspots = live; A42._room = api;   // the room's live hotspots (handy for automated checks)
    const toRoom = (sx, sy) => [sx - api.ox, sy - api.oy];
    function hitAt(sx, sy) {
      const [x, y] = toRoom(sx, sy), list = live();
      for (let i = list.length - 1; i >= 0; i--) { const h = list[i]; if (x >= h.x && x < h.x + h.w && y >= h.y && y < h.y + h.h) return h; }
      return null;
    }
    function step(dir) { camTarget = clampCam(camX + dir * Math.max(40, A42.W * 0.75)); camV = 0; sfx.play('blip'); }
    function stepY(dir) { camTargetY = clampY(camY + dir * Math.max(40, A42.H * 0.75)); camVY = 0; sfx.play('blip'); }
    api.centerOn = (x, y) => { camTarget = clampCam(x - A42.W / 2); if (y != null && TALL) camTargetY = clampY(y - A42.H / 2); };
    api.pan = dx => { if (maxCam() <= 0) return; camTarget = null; camV = 0; camX = clampCam(camX + dx); };     // the spyglass pans the room with the lens
    A42._pan = api.pan;
    api.panY = dy => { if (maxCamY() <= 0) return; camTargetY = null; camVY = 0; camY = clampY(camY + dy); };
    A42._panY = api.panY;
    navL.addEventListener('click', () => step(-1)); navR.addEventListener('click', () => step(1));
    if (TALL) { navU.addEventListener('click', () => stepY(-1)); navD.addEventListener('click', () => stepY(1)); }
    function buildPlaces() {
      places.replaceChildren();
      (o.hotspots ? o.hotspots() : []).forEach(h => {
        const b = document.createElement('button'); b.type = 'button'; b.textContent = h.label;
        b.addEventListener('focus', () => { api.centerOn(h.x + h.w / 2, h.y + h.h / 2); selected = h.id; });
        b.addEventListener('blur', () => { if (selected === h.id) selected = null; });
        b.addEventListener('click', () => { if (!h.when || h.when()) h.act(); });
        places.appendChild(b);
      });
    }
    api.refreshPlaces = buildPlaces;
    function drawLabel(g, h) {
      const tc = A42.textCanvas(A42.ui.labelFor(h, armed), { color: P.cloudHi });
      const w = tc.width + 8, hh = tc.height + 5;
      const x = clamp(Math.round(api.ox + h.x + h.w / 2 - w / 2), 4, A42.W - w - 4);
      let y = api.oy + h.y - hh - 4; if (h.labelBelow || y < A42.insets.t + 4) y = api.oy + h.y + h.h + 3;
      A42.px.rrect(g, x - 1, y - 1, w + 2, hh + 2, 3, '#000000');
      A42.px.rrect(g, x, y, w, hh, 2, P.ink);
      g.fillStyle = P.gold; g.fillRect(x + 2, y + hh - 1, w - 4, 1);
      g.drawImage(tc, x + 4, y + 2);
      if (armed === h.id) A42.ui.tapAgainTag(g, x, y + hh + 3, w);
    }
    A42.stage({
      drag: true,
      scale: o.fit ? (vw, vh) => Math.max(1, Math.min(6, Math.floor(Math.min(vw / RW, vh / RH)))) : (vw, vh) => Math.max(2, Math.min(Math.floor(vh / VIEWH), Math.round(vw / 150))),   // fit: the whole room always shows, no scrolling
      label: o.label,
      resize(W, H) {
        if (!base) { base = A42.canvas(RW, RH); o.build(base.getContext('2d'), RW, RH); buildPlaces(); }
        const sc = Math.max(2, Math.round(A42.S * 0.6));
        A42.ui.blit(navL, arrowIcon(-1), sc); A42.ui.blit(navR, arrowIcon(1), sc);
        camX = clampCam(o.startX != null ? o.startX - W / 2 : RW / 2 - W / 2);
        if (TALL) { A42.ui.blit(navU, arrowIconV(-1), sc); A42.ui.blit(navD, arrowIconV(1), sc); camY = clampY(o.startY != null ? o.startY - H / 2 : RH / 2 - H / 2); camTargetY = null; }
      },
      update(dt) {
        t += dt; api.t = t;
        if (camTarget != null) { const d = camTarget - camX; camX += d * Math.min(1, dt * 7); if (Math.abs(d) < 0.3) { camX = camTarget; camTarget = null; } }
        else if (!drag && Math.abs(camV) > 1) { camX += camV * dt; camV *= Math.pow(0.04, dt); }
        camX = clampCam(camX);
        if (TALL) {
          if (camTargetY != null) { const d = camTargetY - camY; camY += d * Math.min(1, dt * 7); if (Math.abs(d) < 0.3) { camY = camTargetY; camTargetY = null; } }
          else if (!drag && Math.abs(camVY) > 1) { camY += camVY * dt; camVY *= Math.pow(0.04, dt); }
          camY = clampY(camY);
          navU.hidden = camY <= 0.5 || maxCamY() <= 0; navD.hidden = camY >= maxCamY() - 0.5;
        }
        navL.hidden = camX <= 0.5; navR.hidden = camX >= maxCam() - 0.5;
        o.update && o.update(dt, t);
      },
      draw(g, W, H) {
        const extra = H - RH; api.oy = vscroll() ? -Math.round(camY) : extra - Math.floor(extra * 0.45);   // on tall screens, split the spare height between ceiling and floor
        api.ox = W > RW ? Math.round((W - RW) / 2) : -Math.round(camX);
        g.fillStyle = o.side || P.ink; g.fillRect(0, 0, W, H);
        if (api.oy > 0) { if (typeof o.top === 'function') o.top(g, api.ox, api.oy, RW, t); else { g.fillStyle = o.top || o.side || P.ink; g.fillRect(api.ox, 0, RW, api.oy); } }
        g.drawImage(base, api.ox, api.oy);
        if (api.oy + RH < H) { if (Array.isArray(o.below)) { const bh = H - api.oy - RH; if (!belowC || belowC.height !== bh) { belowC = A42.canvas(RW, bh); const bg = belowC.getContext('2d'); for (let y = 0; y < bh; y++) for (let x = 0; x < RW; x++) { bg.fillStyle = A42.bayer(x, y) < 0.3 ? o.below[0] : o.below[1]; bg.fillRect(x, y, 1, 1); } } g.drawImage(belowC, api.ox, api.oy + RH); } else if (o.below) o.below(g, api.ox, api.oy + RH, RW, H - api.oy - RH); else for (let y = api.oy + RH; y < H; y += 20) g.drawImage(base, 0, 155, RW, 20, api.ox, y, RW, 20); }   // more floor below
        o.live && o.live(g, api.ox, api.oy, t);
        o.shade && o.shade(g, api.ox, api.oy, t, RW, RH);   // darkness goes over the world but under the labels
        if (hover && ((hover.when && !hover.when()) || !live().some(h => h.id === hover.id))) hover = null;   // a hotspot that just went away loses its label
        const lab = A42.ui.isDialogOpen() ? null : hover || (selected && live().find(h => h.id === selected));
        if (lab) drawLabel(g, lab);
        o.overlay && o.overlay(g, W, H, t);
      },
      pointer(type, x, y, e) {
        if (A42.tools) A42.tools.ptr = { x, y };
        if (A42.ui.isDialogOpen()) return;
        if (type === 'down') { drag = { x, y, moved: 0, type: e.pointerType }; camTarget = null; camV = 0; camTargetY = null; camVY = 0; return; }
        if (type === 'move' && drag) {
          const dx = x - drag.x, dy = y - drag.y; drag.x = x; drag.y = y; drag.moved += Math.abs(dx) + (TALL ? Math.abs(dy) : 0);
          if (drag.moved > 3 && maxCam() > 0) { camX = clampCam(camX - dx); camV = -dx / 0.016; }
          if (drag.moved > 3 && maxCamY() > 0) { camY = clampY(camY - dy); camVY = -dy / 0.016; }
          hover = drag.moved > 3 ? null : hitAt(x, y); return;
        }
        if (type === 'move') { hover = hitAt(x, y); return; }
        if ((type === 'up' || type === 'cancel') && drag) {
          const d = drag; drag = null;
          if (type === 'cancel' || d.moved > 4) return;
          camV = 0;
          if (o.click && o.click(x - api.ox, y - api.oy)) return;
          const h = hitAt(x, y);
          if (!h) { selected = null; return; }
          if (A42.tools && A42.tools.held) { selected = null; armed = null; if (A42.tools.leavesAlone(h)) h.act(); else A42.tools.apply(h); return; }   // a tool in hand: exits still work, everything else is a use
          if (A42.ui.tapArms(h, selected, d.type)) { selected = h.id; armed = h.id; hover = h; sfx.play('blip'); return; }
          selected = null; armed = null; h.act();
        }
      },
      hover(x, y) { return !!hitAt(x, y) || !!(o.hoverExtra && o.hoverExtra(x - api.ox, y - api.oy)); },
      key(e) {
        if (A42.ui.isDialogOpen()) return;
        if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
        if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
        if (TALL && e.key === 'ArrowUp') { e.preventDefault(); stepY(-1); }
        if (TALL && e.key === 'ArrowDown') { e.preventDefault(); stepY(1); }
      }
    });
    return api;
  };

  /** a seated townsperson, 18x36, built from options:
   *  {skin, hair:'bun'|'neat'|'beehive'|'short', hat:'cap'|'straw', beard, eyes, look:-1|0|1, glasses, shirt, plaid, overalls, coat, steth, apron, tie, legs, ink} */
  A42.art.person = function (o) {
    return A42.sprite(18, 36, (x, y) => {
      const cx = 9, hx = x - cx, hy = y - 10;
      const head = Math.hypot(hx / 4.6, hy / 5.2) < 1;
      // hats and hair, drawn over the head
      if (o.hat === 'cap') { if (y >= 3 && y <= 6 && Math.abs(hx) <= 5) return y === 3 ? '#e85a5a' : '#c8343e'; if (y === 7 && hx >= -5 && hx <= 8) return '#8a1f2a'; }
      if (o.hat === 'straw') { if (y >= 2 && y <= 5 && Math.abs(hx) <= 4) return '#e8c868'; if (y === 6 && Math.abs(hx) <= 8) return '#c8a040'; }
      if (o.hair === 'bun') { if (Math.hypot(hx / 3, (y - 2.5) / 2) < 1) return '#c8c8d0'; if (head && hy < -2.5) return '#d8d8e0'; if (head && Math.abs(hx) >= 4 && hy < 1) return '#c8c8d0'; }
      if (o.hair === 'neat') { if (head && hy < -3) return '#2a2230'; if (head && hy < -1.6 && hx < -1) return '#2a2230'; }
      if (o.hair === 'short') { if (head && hy < -2.6) return o.hairCol || '#6a4a2a'; if (head && Math.abs(hx) >= 4 && hy < 0) return o.hairCol || '#6a4a2a'; }
      if (o.hair === 'beehive') { if (Math.hypot(hx / 4.6, (y - 3) / 4) < 1 && y < 8) return '#e8a040'; if (head && hy < -2.5) return '#e8a040'; }
      if (head) {
        if (o.beard && hy > 1.5) return o.beard;
        if (y === 10 && (x === cx - 2 + (o.look || 0) || x === cx + 2 + (o.look || 0))) return o.eyes || '#1a1726';
        if (o.glasses && y === 10 && Math.abs(hx) >= 1 && Math.abs(hx) <= 3) return '#e8f4ff';   // the whole lens is white, so eyes can glance about behind it
        if (y === 13 && Math.abs(hx) <= 1) return '#a85a4a';
        return o.skin || '#f0c8a0';
      }
      // neck
      if (y === 15 && Math.abs(hx) <= 1) return o.skin || '#f0c8a0';
      // torso and arms
      if (y >= 16 && y <= 27 && Math.abs(hx) <= 6) {
        if (o.coat) { if (Math.abs(hx) <= 1 && y < 22) return o.shirt; if (o.steth && ((y === 16 && Math.abs(hx) === 2) || (y > 16 && y < 22 && Math.abs(hx) === 3))) return '#6a6a78'; return y === 27 ? '#c8ccd4' : '#ffffff'; }
        if (o.overalls && Math.abs(hx) <= 3 && y >= 19) return y === 19 ? '#2f5fb8' : '#3a6ac8';
        if (o.overalls && Math.abs(hx) === 3 && y < 19) return '#2f5fb8';
        if (o.plaid) return ((Math.floor(x / 2) + Math.floor(y / 2)) % 2) ? o.shirt : o.plaid;
        if (o.apron && Math.abs(hx) <= 3 && y >= 20) return '#ffffff';
        if (o.tie && hx === 0 && y < 25) return o.tie;
        if (o.tie && Math.abs(hx) === 1 && y === 16) return '#ffffff';
        return o.shirt;
      }
      if (y >= 18 && y <= 25 && Math.abs(hx) === 7) return o.skin || '#f0c8a0';          // hands at the sides
      // legs dangling from the stool
      if (y >= 28 && y <= 33 && (hx === -3 || hx === -2 || hx === 2 || hx === 3)) return o.legs || '#3a4a6a';
      if (y >= 34 && y <= 35 && (hx >= -4 && hx <= -2 || hx >= 2 && hx <= 4)) return '#2a1a10';
      return null;
    }, { outline: o.ink || '#231c2a' });
  };

  /** a tiny 3x5 pixel font for small labels painted into scenes: A42.microText(g, 'DO NOT TOUCH', x, y, colour); returns the width */
  const MICRO = { A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111', F: '111100110100100', G: '011100101101011',
    H: '101101111101101', I: '111010010010111', J: '001001001101010', K: '101101110101101', L: '100100100100111', M: '101111111101101', N: '110101101101101',
    O: '010101101101010', P: '110101110100100', Q: '010101101110011', R: '110101110101101', S: '011100010001110', T: '111010010010010', U: '101101101101111',
    V: '101101101101010', W: '101101111111101', X: '101101010101101', Y: '101101010010010', Z: '111001010100111', 0: '111101101101111', 1: '010110010010111',
    2: '110001010100111', 3: '110001010001110', 4: '101101111001001', 5: '111100110001110', 6: '011100111101111', 7: '111001010010010', 8: '111101111101111', 9: '111101111001110', ':': '000010000010000', '.': '000000000000010' };
  A42.microMeasure = text => String(text).length * 4 - 1;
  A42.microText = function (g, text, x, y, col) {
    g.fillStyle = col || '#ffffff';
    String(text).toUpperCase().split('').forEach((ch, i) => { const m = MICRO[ch]; if (!m) return; for (let k = 0; k < 15; k++) if (m[k] === '1') g.fillRect(Math.round(x) + i * 4 + (k % 3), Math.round(y) + Math.floor(k / 3), 1, 1); });
    return A42.microMeasure(text);
  };


  /* ======================================================================
   * THE CAPTAIN'S LOG: a hidden thread, separate from the 42 items.
   * Nothing to see here. Watch the sky.
   * Everything lives under a42.captain.* so "turn back time" wipes it.
   * ==================================================================== */
  A42.captain = {
    LOG: {
      1: { bearing: 8, where: 'the bridge window', text: 'Through the bridge window: a galleon under full sail, gliding over the mountains where no ship should float. Painted on its stern, a number: 8.' },
      2: { bearing: 3, where: 'the desert sky', text: 'Between the two suns: a galleon, sails glowing amber in the heat. A brass number on its prow: 3.' },
      3: { bearing: 6, where: 'the sky over the woods', text: 'Above the trees, sliding past the moon: a galleon, running quiet. Its flag shows one amber eye over the number 6.' },
      4: { bearing: 7, where: 'the time stream', text: 'Sailing the wrong way down the time stream: a galleon, every lantern lit. One lantern on its stern blinks, seven times, then stops.' }
    },
    BYTES: ['01010011', '01000011'],
    // a very gentle nudge, written in the spyglass case: four places to look up
    HINT: 'In a neat, slanting hand: "Shy ships keep odd harbours. Look up where captains look out, where two suns argue, where the moon hides in the trees, and where time runs like a river."',
    seen(n) { return A42.store.get('captain.seen.' + n) === '1'; },
    count() { return [1, 2, 3, 4].filter(n => this.seen(n)).length; },
    complete() { return this.count() === 4; },
    hasSpyglass() { return A42.store.get('captain.spyglass') === '1'; },
    _due: null, _pinged: false,
    /** the sky ship that is passing right now on this page, if the player has the spyglass to see it */
    due() { const d = this._due; return d && this.hasSpyglass() && d.sailing() ? d : null; },
    /** tapping the spyglass raises it: the sky goes dim and a large lens follows the pointer (or a dragging finger).
     *  Shy ships, and the odd stranger, only show inside the glass. Tap with one in the circle to spot it. Tap the tool again, or press the button, to lower it. */
    scope: null,
    skyHere() { return !!this._sky || /(^|\/)(town|index|desert|woods|darkwoods|pyramids|lanternworld|phonebooth|bridge)\.html$/.test(location.pathname) || /\/$/.test(location.pathname); },
    look() {
      const self = this;
      if (this.scope) { this.lower(); return; }
      const st = document.querySelector('canvas.a42-stage');
      if (!st) { A42.sfx.play('blip'); A42.ui.toast('THE SPYGLASS', 'has nothing here to look through itself at.', A42.tools.icon('spyglass')); return; }
      if (A42.tools.held) A42.tools.put();
      const Z = 2, cv = document.createElement('canvas'), g = cv.getContext('2d');
      cv.className = 'a42-scope'; cv.style.cssText = 'position:fixed;left:0;top:0;z-index:4;image-rendering:pixelated;touch-action:none;cursor:none;';
      st.parentNode.insertBefore(cv, st.nextSibling);
      cv.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
      const tip = document.createElement('div');
      tip.style.cssText = 'position:fixed;left:50%;top:calc(env(safe-area-inset-top,0px) + 10px);transform:translateX(-50%);z-index:7;background:#0a0a24;border:2px solid #e8c85a;border-radius:6px;padding:6px 10px;color:#ffe9a8;font:700 12px/1.3 system-ui,sans-serif;letter-spacing:.05em;text-align:center;pointer-events:none;max-width:86vw;';
      const lower = document.createElement('button'); lower.type = 'button'; lower.className = 'a42-pbtn alt'; lower.textContent = 'Lower the spyglass';
      lower.style.cssText += ';position:fixed;left:50%;bottom:calc(env(safe-area-inset-bottom,0px) + 16px);transform:translateX(-50%);z-index:7;';
      document.body.appendChild(tip); document.body.appendChild(lower);
      const sc = this.scope = { cv, tip, lower, cx: 0, cy: 0, r: 0, ptype: 'mouse', find: null, findWait: 5 + Math.random() * 5, flash: 0, dwell: 0, raf: 0, t0: performance.now(), mask: null, circ: null, rim: null, lastR: 0, lastT: performance.now(), blank: 0, drag: null };
      const fit = () => {
        const W = A42.W, H = A42.H, S = A42.S;
        if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; cv.style.width = W * S + 'px'; cv.style.height = H * S + 'px'; g.imageSmoothingEnabled = false; if (!sc.cx) { sc.cx = W / 2; sc.cy = H * 0.34; } }
        const r = Math.max(34, Math.round(Math.min(W, H) * 0.36));
        if (r !== sc.lastR) {                                  // the lens mask and its brass rim, redrawn only when the size changes
          sc.lastR = sc.r = r; const D = r * 2 + 2, m = A42.canvas(D, D), rim = A42.canvas(D, D), mg = m.getContext('2d'), rg = rim.getContext('2d');
          for (let y = 0; y < D; y++) for (let x = 0; x < D; x++) {
            const d = Math.hypot(x - r + 0.5, y - r + 0.5);
            if (d <= r - 3) { mg.fillStyle = '#000'; mg.fillRect(x, y, 1, 1); }
            else if (d <= r) { rg.fillStyle = d > r - 1 ? '#3a2408' : d > r - 2 ? '#e8c85a' : '#9a7424'; rg.fillRect(x, y, 1, 1); }
            else if (d <= r + 1) { rg.fillStyle = '#1a1008'; rg.fillRect(x, y, 1, 1); }
            if (d > r - 8 && d <= r - 3 && A42.bayer(x, y) < (d - (r - 8)) / 5 * 0.55) { rg.fillStyle = '#0a0a14'; rg.fillRect(x, y, 1, 1); }      // the glass darkens toward the rim
          }
          rg.fillStyle = '#e8c85a'; [[r, 4, 1, 5], [r, D - 9, 1, 5], [4, r, 5, 1], [D - 9, r, 5, 1]].forEach(([x, y, w, h]) => rg.fillRect(x, y, w, h));   // crosshair ticks
          rg.fillStyle = 'rgba(255,255,255,0.4)'; rg.fillRect(Math.round(r * 0.45), Math.round(r * 0.3), 7, 1); rg.fillRect(Math.round(r * 0.36), Math.round(r * 0.36), 1, 6);
          sc.mask = m; sc.rim = rim; sc.lc = A42.canvas(D, D); sc.fc = A42.canvas(64, 64); sc.sc = A42.canvas(48, 40);
        }
        sc.cx = Math.max(0, Math.min(W, sc.cx)); sc.cy = Math.max(0, Math.min(H, sc.cy));
      };
      fit();
      const touchy = () => sc.ptype !== 'mouse';
      const what = self.skyHere() ? 'THE SKY' : 'THE ROOM', setTip = () => { tip.textContent = touchy() ? 'DRAG TO SWEEP ' + what + '. TAP TO PUT THE SPYGLASS DOWN.' : 'MOVE TO SWEEP ' + what + '. CLICK TO PUT THE SPYGLASS DOWN.'; };
      setTip();
      const toStage = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / A42.S, (e.clientY - r.top) / A42.S]; };
      cv.addEventListener('pointerdown', e => { sc.ptype = e.pointerType === 'mouse' ? 'mouse' : 'touch'; setTip(); const [x, y] = toStage(e); sc.drag = { x, y, x0: x, y0: y, moved: 0 }; try { cv.setPointerCapture(e.pointerId); } catch (er) { } if (!touchy()) { sc.cx = x; sc.cy = y; } });
      cv.addEventListener('pointermove', e => {
        const [x, y] = toStage(e);
        if (e.pointerType === 'mouse') { sc.ptype = 'mouse'; sc.cx = x; sc.cy = y; if (sc.drag) sc.drag.moved = Math.max(sc.drag.moved, Math.hypot(x - sc.drag.x0, y - sc.drag.y0)); return; }
        if (sc.drag) {
          const dx = x - sc.drag.x, dy = y - sc.drag.y; sc.drag.x = x; sc.drag.y = y; sc.drag.moved += Math.abs(dx) + Math.abs(dy);
          // the lens goes where the finger goes; push it past the edge of its box and the scene scrolls instead
          const lo = sc.r * 0.5, hi = A42.W - sc.r * 0.5, nx = sc.cx + dx * 1.25;
          if (nx > hi) { if (A42._pan) A42._pan(nx - hi); sc.cx = hi; } else if (nx < lo) { if (A42._pan) A42._pan(nx - lo); sc.cx = lo; } else sc.cx = nx;
          const loY = sc.r * 0.5, hiY = A42.H - sc.r * 0.5, ny = sc.cy + dy * 1.25;
          if (ny > hiY) { if (A42._panY) A42._panY(ny - hiY); sc.cy = hiY; } else if (ny < loY) { if (A42._panY) A42._panY(ny - loY); sc.cy = loY; } else sc.cy = ny;
        }
      });
      cv.addEventListener('pointerup', e => { const d = sc.drag; sc.drag = null; if (d && d.moved < 2.5) self.lower(); });
      cv.addEventListener('pointercancel', () => { sc.drag = null; });
      lower.addEventListener('click', e => { e.stopPropagation(); self.lower(); });
      sc.key = e => {
        if (A42.ui.isDialogOpen()) return;
        const k = e.key, step = 6;
        if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); self.lower(); return; }
        const lo = sc.r * 0.5, hi = A42.W - sc.r * 0.5;
        if (k === 'ArrowLeft') { if (sc.cx - step < lo && A42._pan) A42._pan(-step); else sc.cx -= step; } else if (k === 'ArrowRight') { if (sc.cx + step > hi && A42._pan) A42._pan(step); else sc.cx += step; }
        else if (k === 'ArrowUp') { if (sc.cy - step < sc.r * 0.5 && A42._panY) A42._panY(-step); else sc.cy -= step; } else if (k === 'ArrowDown') { if (sc.cy + step > A42.H - sc.r * 0.5 && A42._panY) A42._panY(step); else sc.cy += step; }
        else if (k === 'Enter' || k === ' ') { self.lower(); } else return;
        e.preventDefault(); e.stopPropagation();
      };
      addEventListener('keydown', sc.key, true);
      A42.sfx.play('swoosh'); A42.say(self.skyHere() ? 'You raise the spyglass. Sweep the sky, and hold the lens on anything that turns up.' : 'You raise the spyglass. Sweep the room, and hold the lens on anything that turns up.');
      const frame = now => {
        if (self.scope !== sc) return;
        const dt = Math.min(0.1, (now - sc.lastT) / 1000); sc.lastT = now; fit();
        self._scopeDraw(g, st, dt, (now - sc.t0) / 1000);
        sc.raf = requestAnimationFrame(frame);
      };
      sc.raf = requestAnimationFrame(frame);
    },
    lower() {
      const sc = this.scope; if (!sc) return; this.scope = null;
      cancelAnimationFrame(sc.raf); removeEventListener('keydown', sc.key, true);
      sc.cv.remove(); sc.tip.remove(); sc.lower.remove();
      A42.sfx.play('swoosh'); A42.say('Spyglass lowered.');
    },
    /** is the thing at stage position (x, y) inside the lens right now? */
    _inView(x, y) { const sc = this.scope; return !!sc && Math.hypot(x - sc.cx, y - sc.cy) * 2 < sc.r * 0.92; },
    /** whatever stays in the circle for half a second is spotted, with no tap needed: the ship goes in the log, a stranger gets a toast. A tap puts the glass down. */
    _autoSpot(dt) {
      const sc = this.scope; if (!sc) return;
      const d = this._due, p = d && d.stagePos && d.sailing() ? d.stagePos() : null;
      const inShip = !!(p && this._inView(p.cx, p.cy)), f = sc.find, inFind = !!(f && !f.seen && this._inView(f.x, f.y));
      if (inShip || inFind) sc.dwell = Math.min(0.6, sc.dwell + dt); else sc.dwell = Math.max(0, sc.dwell - dt * 2);
      if (sc.dwell >= 0.5) {
        sc.dwell = 0;
        if (inShip) { if (d.confirm(true)) sc.flash = 0.35; }
        else if (inFind) { f.seen = true; sc.flash = 0.35; A42.sfx.play('sparkle'); A42.ui.toast(f.t[0], A42.pick(f.t.slice(1)), A42.tools.icon('spyglass')); }
      }
    },
    /** a sky stranger every so often, so the sky is never quite empty: it exists only in the glass */
    FINDS: {
      ufo: { w: 32, h: 20, t: ['A UFO', 'A very small flying saucer, parked in the sky and looking lost. It sees you looking, flashes its lights once, politely, and goes.', 'A saucer, no bigger than a bus, with a row of chasing lights. It tips an imaginary hat.', 'A flying saucer. It has a parking ticket on the dome. Nobody knows who wrote it.'] },
      jelly: { w: 30, h: 44, t: ['A SKY JELLY', 'A pale, glowing jellyfish with long tendrils, drifting through the air as if it owned it. It does not look like it is from here. It does not seem to mind.', 'Something with a soft bell and far too many tendrils swims past, through nothing. It pulses once at you and goes on its way.', 'A tendril creature, luminous and slow, quite at home in thin air. It leaves a faint hum behind it.'] },
      balloon: { w: 14, h: 30, t: ['A RED BALLOON', 'A single red balloon, drifting. It does not look lost. It looks like it has somewhere to be.', 'A lone balloon with a tiny note tied to its string. You cannot read it. It is probably a complaint.'] },
      dust: { w: 20, h: 16, t: ['A DUST BUNNY', 'A dust bunny, drifting through the air with total confidence. It has two tiny dark eyes and no plans. It is, on reflection, a very good dust bunny.', 'A ball of fluff, floating past as if it paid rent. You decide not to mention it to anyone.'] },
      moth: { w: 22, h: 16, t: ['A MOTH', 'A very small moth, flapping with great purpose toward nothing at all. It stops, looks at the lens, and decides you are the lamp.', 'A moth, drifting through the room. It has the posture of someone who knows where the light is, and is wrong.'] },
      cloud: { w: 48, h: 28, t: ['A CLOUD', 'A cloud, shaped almost exactly like a galleon under full sail. It is very pleased with itself. It is, strictly, only a cloud.', 'It is a cloud. It looks a great deal like a ship. A very smug one.'] }
    },
    _drawFind(g, f, t) {
      const R = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); };
      const ell = (cx, cy, rx, ry, c) => { for (let y = -ry; y <= ry; y++) { const w = Math.round(rx * Math.sqrt(1 - (y * y) / (ry * ry + 0.01))); R(cx - w, cy + y, w * 2 + 1, 1, c); } };
      if (f.type === 'ufo') {
        const wob = Math.round(Math.sin(t * 3) * 1);
        ell(16, 8 + wob, 7, 6, '#12141f'); ell(16, 8 + wob, 6, 5, '#9ae0ff'); R(12, 5 + wob, 3, 1, '#e8fbff');
        ell(16, 13 + wob, 15, 5, '#12141f'); ell(16, 13 + wob, 14, 4, '#aeb4c4'); R(3, 14 + wob, 26, 2, '#5a6078');
        for (let i = 0; i < 6; i++) R(5 + i * 4, 13 + wob, 2, 1, (i + Math.floor(t * 5)) % 3 === 0 ? '#ffe58a' : '#7dffe0');
        if (Math.sin(t * 1.3) > 0.7) for (let y = 17; y < 20; y++) for (let x = 11 - (y - 17); x <= 21 + (y - 17); x++) if (A42.bayer(x, y) < 0.5) R(x, y + wob, 1, 1, '#fff4b0');
      } else if (f.type === 'jelly') {
        const pul = Math.sin(t * 2.4), bh = 8 + Math.round(pul * 1.2);
        for (let i = 0; i < 6; i++) { const x0 = 7 + i * 3; for (let y = 0; y < 26 + (i % 3) * 3; y++) { const x = x0 + Math.round(Math.sin(t * 2 + i + y * 0.28) * (1 + y * 0.09)); R(x, 14 + y, 1, 1, y > 18 ? '#80e0ff' : i % 2 ? '#b060d8' : '#d890f0'); } }
        for (let y = -bh; y <= 0; y++) { const w = Math.round(11 * Math.sqrt(1 - (y * y) / (bh * bh + 0.01))); R(15 - w - 1, 14 + y, w * 2 + 3, 1, '#2a1040'); R(15 - w, 14 + y, w * 2 + 1, 1, y < -bh + 2 ? '#e8b0ff' : '#c070e8'); }
        for (let i = 0; i < 4; i++) R(10 + i * 4, 10 + (i % 2) + Math.round(pul), 2, 2, '#ff90d0');
        R(5, 14, 21, 1, '#f0c0ff');
      } else if (f.type === 'balloon') {
        ell(7, 7, 5, 6, '#3a0810'); ell(7, 7, 4, 5, '#e8283c'); R(5, 4, 2, 2, '#ff8a96'); R(6, 13, 3, 2, '#3a0810');
        for (let y = 0; y < 14; y++) R(7 + Math.round(Math.sin(t * 2 + y * 0.4) * 1.3), 15 + y, 1, 1, '#fff6e0');
        R(5 + Math.round(Math.sin(t * 2 + 5) * 1.3), 25, 4, 4, '#fff6e0');
      } else if (f.type === 'dust') {
        const b = Math.round(Math.sin(t * 2) * 1);
        for (let i = 0; i < 22; i++) { const a = i / 22 * Math.PI * 2, rr = 6 + ((i * 7) % 3), x = 10 + Math.cos(a) * rr, y = 8 + b + Math.sin(a) * rr * 0.75; R(x, y, 2, 2, i % 2 ? '#a8a4b0' : '#c8c4d0'); }
        ell(10, 8 + b, 5, 4, '#b8b4c0'); R(7, 7 + b, 2, 2, '#1a1820'); R(12, 7 + b, 2, 2, '#1a1820');
      } else if (f.type === 'moth') {
        const w = Math.sin(t * 22) > 0 ? 1 : 0, y = 8 + Math.round(Math.sin(t * 3) * 1);
        R(10, y - 1, 2, 6, '#5a4a3a'); R(9, y - 3, 1, 2, '#3a2a1a'); R(12, y - 3, 1, 2, '#3a2a1a');
        for (let i = 0; i < 6; i++) { const wy = y - 3 + (w ? -i % 2 : i % 2); R(3 + i, wy + (i >> 1), 7 - i, 3, i % 2 ? '#d8c8a8' : '#e8dcc0'); R(12, wy + (i >> 1), 7 - i, 3, i % 2 ? '#d8c8a8' : '#e8dcc0'); }
      } else {
        ell(24, 21, 20, 4, '#ffffff'); ell(14, 12, 7, 9, '#ffffff'); ell(25, 10, 7, 10, '#ffffff'); ell(35, 13, 6, 8, '#ffffff'); ell(24, 16, 18, 6, '#ffffff');
        for (let x = 6; x < 42; x++) if (A42.bayer(x, 22) < 0.6) R(x, 23, 1, 2, '#c8d8f0'); R(8, 24, 32, 1, '#c8d8f0'); R(7, 18, 36, 1, '#e4ecfa');
      }
    },
    _scopeDraw(g, st, dt, t) {
      const sc = this.scope, W = A42.W, H = A42.H, r = sc.r, Z = 2, D = r * 2 + 2;
      const d = this._due && this._due.sailing() ? this._due : null;
      // the sky strangers: one at a time, only while the captain is not about, never in scenes where the sky is only a window
      if (!d && !this._maskScene) {
        if (!sc.find) { sc.findWait -= dt; if (sc.findWait <= 0) { const set = this.skyHere() ? ['ufo', 'jelly', 'balloon', 'cloud'] : ['dust', 'moth', 'ufo', 'balloon'], ty = set[Math.floor(Math.random() * set.length)], F = this.FINDS[ty], dir = Math.random() < 0.5 ? 1 : -1; sc.find = { type: ty, w: F.w, h: F.h, t: F.t, x: dir > 0 ? -F.w : W + F.w, y: H * (0.1 + Math.random() * 0.22), vx: dir * (ty === 'balloon' ? 7 : ty === 'cloud' ? 6 : ty === 'jelly' ? 9 : ty === 'dust' ? 5 : ty === 'moth' ? 12 : 16), base: 0, ph: Math.random() * 6, seen: false }; sc.find.base = sc.find.y; } }
        else { const f = sc.find; f.x += f.vx * dt; f.y = f.base + Math.sin(t * 0.8 + f.ph) * (f.type === 'balloon' ? 4 : 3); if (f.x < -f.w * 2 || f.x > W + f.w * 2) { sc.find = null; sc.findWait = 9 + Math.random() * 14; } }
      } else if (sc.find) { sc.find = null; }
      // a mouse near either edge scrolls the scene, so the whole sky can be swept without putting the glass down
      if (sc.ptype === 'mouse' && A42._pan) { const zone = W * 0.14, sp = 150; if (sc.cx < zone) A42._pan(-sp * (1 - sc.cx / zone) * dt); else if (sc.cx > W - zone) A42._pan(sp * (1 - (W - sc.cx) / zone) * dt); }
      if (sc.ptype === 'mouse' && A42._panY) { const zone = H * 0.14, sp = 150; if (sc.cy < zone) A42._panY(-sp * (1 - sc.cy / zone) * dt); else if (sc.cy > H - zone) A42._panY(sp * (1 - (H - sc.cy) / zone) * dt); }
      this._autoSpot(dt);
      g.clearRect(0, 0, W, H);
      g.fillStyle = 'rgba(2,4,14,0.8)'; g.fillRect(0, 0, W, H);
      const lg = sc.lc.getContext('2d'); lg.imageSmoothingEnabled = false; lg.globalCompositeOperation = 'source-over';
      lg.clearRect(0, 0, D, D); lg.fillStyle = '#06101e'; lg.fillRect(0, 0, D, D);
      const ox0 = sc.cx - (r - 1) / Z, oy0 = sc.cy - (r - 1) / Z;
      lg.drawImage(st, 0, 0, st.width, st.height, -ox0 * Z, -oy0 * Z, st.width * Z, st.height * Z);
      const put = (img, x, y, w, h, flip) => { lg.save(); if (flip) { lg.translate(Math.round((x + w - ox0) * Z), Math.round((y - oy0) * Z)); lg.scale(-1, 1); lg.drawImage(img, 0, 0, w * Z, h * Z); } else lg.drawImage(img, Math.round((x - ox0) * Z), Math.round((y - oy0) * Z), w * Z, h * Z); lg.restore(); };
      // the shy ship, seen only here, and only where the scene's own sky shows
      if (d && d.stagePos) {
        const p = d.stagePos(), fg = sc.sc.getContext('2d'); fg.globalCompositeOperation = 'source-over'; fg.clearRect(0, 0, 48, 40);
        fg.drawImage(this.shipFrame(t, 1), 0, 0);
        if (d.mask && d.mask.canvas) { fg.globalCompositeOperation = 'destination-in'; fg.drawImage(d.mask.canvas, d.mask.x + p.ox - p.x, d.mask.y + p.oy - p.y); fg.globalCompositeOperation = 'source-over'; }
        put(sc.sc, p.x, p.y, 48, 40, d.flip);
      }
      if (sc.find) {
        const f = sc.find, fg = sc.fc.getContext('2d'); fg.clearRect(0, 0, 64, 64); this._drawFind(fg, f, t);
        put(sc.fc, f.x - f.w / 2, f.y - f.h / 2, 64, 64, false);
      }
      lg.globalCompositeOperation = 'destination-in'; lg.drawImage(sc.mask, 0, 0); lg.globalCompositeOperation = 'source-over';
      const lx = Math.round(sc.cx) - r, ly = Math.round(sc.cy) - r;
      g.drawImage(sc.lc, lx, ly); g.drawImage(sc.rim, lx, ly);
      if (sc.dwell > 0.02) { const n = Math.round(sc.dwell / 0.5 * 48); g.fillStyle = '#ffe58a'; for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + i / 48 * Math.PI * 2; g.fillRect(Math.round(sc.cx + Math.cos(a) * (r + 3)), Math.round(sc.cy + Math.sin(a) * (r + 3)), 2, 2); } }
      if (sc.flash > 0) { sc.flash -= dt; g.fillStyle = 'rgba(255,240,180,' + Math.max(0, sc.flash) * 0.9 + ')'; g.beginPath(); g.arc(Math.round(sc.cx), Math.round(sc.cy), r - 3, 0, Math.PI * 2); g.fill(); }
    },
    /** how long until the next sighting on a page: rare without the spyglass, regular with it */
    nextWait(n, first) {
      if (A42.flag('galleon')) return 2;
      if (first) return 6 + Math.random() * 10;       // counted only while the spyglass is raised: the first pass comes soon after you start looking
      return 25 + Math.random() * 25;                 // and after that never sooner than 25 seconds of looking apart
    },
    /** record a sighting (n = 1..4) and tell the player what they saw */
    sight(n) {
      const first = !this.seen(n);
      A42.store.set('captain.seen.' + n, '1');
      A42.sfx.play('sparkle');
      if (first) A42.ui.toast('A GALLEON!', this.LOG[n].text + ' Someone has written it in the log on the bridge.', null);
      else A42.ui.toast('THE GALLEON', 'sails on, lanterns glowing, as shy as ever. You already logged this one.', null);
    },
    /** the sky galleon: a sailing galleon with a brass rocket booster on the stern and an alien lift pod under the keel.
     *  shipFrame(t, scale) redraws the animated version (flame, rim lights, glow) into a reused canvas;
     *  galleon(scale) is a still copy for pages that just need a picture. */
    _shipBody: null,
    shipBody() {
      if (this._shipBody) return this._shipBody;
      return (this._shipBody = A42.sprite(34, 28, (x, y) => {
        // hull
        if (y >= 16 && y <= 21) { const inset = Math.max(0, y - 18) * 2; if (x >= 3 + inset && x <= 26 - Math.max(0, y - 19)) return y === 16 ? '#e8b040' : (x % 5 === 1 && y === 18 ? '#ffcf5a' : '#5a3418'); }
        if (y >= 13 && y <= 15 && x >= 21 && x <= 27) return y === 13 ? '#e8b040' : '#6a3e1e';      // stern castle
        if (y === 12 && x === 27) return '#ffcf5a';                                               // stern lantern
        if ((x === 9 || x === 16) && y >= 2 && y <= 15) return '#3a2410';                         // masts
        const sail = (mx, top, h, w) => y >= top && y < top + h && x >= mx - w + Math.abs(y - top - h / 2) * 0.2 && x <= mx + w - Math.abs(y - top - h / 2) * 0.2;
        if (sail(9, 3, 5, 4) || sail(9, 9, 5, 5) || sail(16, 2, 5, 4) || sail(16, 8, 6, 5)) return (x + y) % 4 === 0 ? '#e8dcc0' : '#fff2d8';
        if (y >= 9 && y <= 14 && x >= 0 && x <= 4 && x >= 4 - (y - 9)) return '#fff2d8';         // jib
        if (y === 1 && (x === 16 || x === 17)) return '#ffb020';                                   // pennant
        // the booster: a short brass cylinder bolted to the stern, and a dark flared nozzle
        if (y >= 16 && y <= 19 && x >= 27 && x <= 29) return y === 16 ? '#f0d27a' : y === 19 ? '#7a5418' : '#c8962e';
        if (x >= 30 && x <= 31 && y >= 15 && y <= 20) return x === 31 && (y === 15 || y === 20) ? null : '#3a3e4a';
        // the lift pod under the keel: two struts and a flat disc
        if ((x === 10 || x === 19) && y >= 22 && y <= 23) return '#4a4e5a';
        if (y >= 24 && y <= 26) { const half = y === 25 ? 9 : 7; if (Math.abs(x - 14.5) <= half) return y === 24 ? '#7a8098' : y === 26 ? '#2e3246' : '#4e5470'; }
        return null;
      }, { outline: '#1a1008' }));
    },
    _frames: {},
    shipFrame(t, scale) {
      const s = scale || 1, W = 42, H = 36;
      let f = this._frames[s];
      if (!f) { const base = A42.canvas(W, H), big = s === 1 ? base : A42.canvas(W * s, H * s); f = this._frames[s] = { base, big }; }
      const g = f.base.getContext('2d'), R = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
      g.clearRect(0, 0, W, H);
      // anti-gravity glow under the pod: a soft cone of teal light
      for (let y = 27; y < H; y++) { const w = Math.max(1, 13 - (y - 27) * 1.6), a = 0.35 * (1 - (y - 27) / 9); for (let x = Math.round(15 - w); x <= Math.round(15 + w); x++) if (A42.bayer(x, y + Math.floor(t * 8)) < a) R(x, y, 1, 1, '#7dffe0'); }
      g.drawImage(this.shipBody(), 0, 0);
      // the pod's rim lights chase around
      for (let i = 0; i < 6; i++) R(7 + i * 3, 25, 1, 1, (i + Math.floor(t * 6)) % 3 === 0 ? '#7dffe0' : (i % 2 ? '#c890f2' : '#3a8a7a'));
      R(14, 26, 2, 1, '#c8fff4');
      // warm halos round the lanterns
      g.fillStyle = 'rgba(255,207,90,0.35)'; [[27, 12], [6, 18], [11, 18], [16, 18], [21, 18]].forEach(([x, y]) => g.fillRect(x - 1, y - 1, 3, 3));
      // the booster flame flickers: a hot white-blue core, an orange tail
      const len = 4 + Math.round(Math.abs(Math.sin(t * 23)) * 3);
      for (let i = 0; i < len; i++) { const w = i < 2 ? 3 : i < len - 2 ? 2 : 1; R(32 + i, 17 - (w >> 1) + 1, 1, w, i < 1 ? '#ffffff' : i < 3 ? '#9ae0ff' : i < len - 1 ? '#ffb020' : '#ff6a2a'); }
      if (s === 1) return f.base;
      const bg = f.big.getContext('2d'); bg.imageSmoothingEnabled = false; bg.clearRect(0, 0, f.big.width, f.big.height); bg.drawImage(f.base, 0, 0, f.big.width, f.big.height);
      return f.big;
    },
    galleon(scale) {
      const key = 'gal' + (scale || 1); if (this[key]) return this[key];
      const src = this.shipFrame(0.3, scale), c = A42.canvas(src.width, src.height); c.getContext('2d').drawImage(src, 0, 0);
      return (this[key] = c);
    },
    /** a page-side helper: call update(dt) every frame; when it's sailing, k runs 0..1 across the sky */
    sailer(n) {
      const self = this, o = { k: -1, wait: self.nextWait(n, true), dur: 28, logged: false };
      o.update = dt => { if (o.k >= 0) { o.k += dt / o.dur; if (o.k > 1) { o.k = -1; o.logged = false; o.wait = self.nextWait(n); } } else { o.wait -= dt; if (o.wait <= 0) { o.k = 0; o.logged = false; } } };
      o.visible = () => o.k >= 0;
      o.n = n;
      return o;
    },
    /** everything a room page needs for one sky: draw(g, ox, oy) each frame, and hotspot() in the hotspot list.
     *  o = { y, x0, x1, scale, flip (sail left to right), clip: [x, y, w, h] in room coords } */
    skyShip(n, o) {
      const self = this, s = this.sailer(n), sc = o.scale || 1; this._sky = true; if (o.mask) this._maskScene = true;
      const api = {
        pos() { const k = Math.max(0, s.k), x = o.flip ? o.x0 + (o.x1 - o.x0) * k : o.x1 - (o.x1 - o.x0) * k; return { x: Math.round(x), y: Math.round(o.y + Math.sin(k * Math.PI * 3) * 2) }; },
        /** the galleon is never drawn in the sky: it is only ever seen through the spyglass. This keeps its schedule (it only runs while the glass is raised) and tells the glass where it is. */
        draw(g, ox, oy) {
          api._ox = ox || 0; api._oy = oy || 0;
          if (!self.hasSpyglass() || !self.scope) { if (self._due === api) self._due = null; return; }
          s.update(0.016);
          if (s.visible()) self._due = api; else if (self._due === api) self._due = null;
        },
        sailing: () => s.visible() && !!self.scope, n, flip: !!o.flip, mask: o.mask || null, progress: () => Math.max(0, s.k),
        /** where the sprite sits on the stage right now: top left, and centre */
        stagePos() { const p = api.pos(); return { x: p.x + api._ox, y: p.y + api._oy, ox: api._ox, oy: api._oy, cx: p.x + api._ox + 20, cy: p.y + api._oy + 16 }; },
        /** the player has the ship in the glass and taps: it goes in the log, once per passing, and the ship sails on */
        confirm(quiet) {
          if (s.logged) return false;
          s.logged = true; self.sight(n); return true;
        },
        /** kept for older pages: logged, and the passing is over */
        catch() { self.sight(n); s.k = -1; s.wait = self.nextWait(n); if (self._due === api) self._due = null; },
        hotspot() { const p = api.pos(), sp = self.galleon(sc); return { id: 'galleon', x: p.x - 2, y: p.y - 2, w: sp.width + 4, h: sp.height + 4, label: 'A Ship in the Sky', act: () => { self.sight(n); s.k = -1; s.wait = self.nextWait(n); }, when: () => false }; }   // never clickable in the sky: it is only seen through the spyglass
      };
      return api;
    },
    /** the log, as a dialog body */
    logContent() {
      const box = document.createElement('div');
      [1, 2, 3, 4].forEach(n => {
        const p = document.createElement('p'); p.style.margin = '0 0 8px';
        if (this.seen(n)) { const b = document.createElement('b'); b.textContent = 'Bearing ' + n + ' of 4: ' + this.LOG[n].bearing + '. '; p.append(b, this.LOG[n].text); }
        else { p.className = 'a42-muted'; p.textContent = 'Bearing ' + n + ' of 4: (a blank line, waiting)'; }
        box.appendChild(p);
      });
      if (this.complete()) { const p = document.createElement('p'); p.style.margin = '6px 0 0'; p.innerHTML = '<b>In a different hand, underneath:</b> Four bearings: 8, 3, 6, 7. Two by two, they spell a name. The captain signs that name in lights, on the pier by the lake, after dark. Set it on the brass switches.'; box.appendChild(p); }
      else if (!this.hasSpyglass()) { const p = document.createElement('p'); p.className = 'a42-muted'; p.textContent = 'Margin note: the galleon is shy, and cannot be seen at all without a spyglass. There was one in the cargo hold, in a small crate with a brass stamp. The lid is nailed down hard.'; box.appendChild(p); }
      else { const p = document.createElement('p'); p.className = 'a42-muted'; p.textContent = 'Margin note: shy ships only show in the glass. Raise the spyglass where the case says to look, sweep the sky slowly, and tap when something is in the circle. It will wait for you. Not for ever.'; box.appendChild(p); }
      return box;
    }
  };


  /* ======================================================================
   * THE TRAVELERS' RECORD: screen names, finishes, the guest book and the tin box.
   * Talks to the site's Worker at /api. Everything fails quietly: played from
   * a file, a preview, or with the API down, the game behaves exactly as before.
   * The player id and name live under "a42player.*" (not "a42.*"), so they
   * survive "turn back time" and resets can be counted.
   * ==================================================================== */
  const PKEY = 'a42player.';
  const pget = k => { try { return global.localStorage.getItem(PKEY + k); } catch (e) { return null; } };
  const pset = (k, v) => { try { global.localStorage.setItem(PKEY + k, v); } catch (e) { } };
  A42.track = {
    API: '/api',
    online: () => false,   // REFERRAL.EXE: no tracking, no record, no network calls to a site API
    id() {
      let id = pget('id');
      if (!id || !/^[a-f0-9-]{36}$/.test(id)) {
        id = (global.crypto && global.crypto.randomUUID) ? global.crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); });
        pset('id', id);
      }
      return id;
    },
    name() { return pget('name') || ''; },
    asked() { return pget('asked') === '1'; },
    /** the same rules the server uses: letters, numbers, spaces and a little punctuation, 20 characters at most */
    clean(n) { return String(n || '').normalize('NFKC').replace(/[^A-Za-z0-9 .'_!?&-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 20); },
    async post(path, body) {
      if (!this.online()) return null;
      try {
        const r = await fetch(this.API + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ id: this.id(), ver: this.ver() }, body || {})), keepalive: true });
        if (r.ok) { const j = await r.json().catch(() => ({})); if (j && j.forget) { this.wipeAll(); global.location.href = 'index.html'; } if (j && j.stale) this.freshStart(j.version); return j; }
        return (r.status === 400 || r.status === 429) ? await r.json().catch(() => ({ ok: false })) : null;
      } catch (e) { return null; }
    },
    /* ---------- tracking v2: arrival, milestones, saved journey, traveler code ---------- */
    GAME: 'a42',
    _j(k, d) { try { const v = pget(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    _cfg: null,
    /** is recording switched on at the moment? (the maker can pause it; the guest book still works) */
    async on() {
      if (!this.online()) return false;
      if (this._cfg === null) { const c = await this.config(); this._cfg = c && c.ok ? !!(c.tracking && (!c.games || c.games[this.GAME] !== false)) : false; }
      return this._cfg;
    },
    _cfgP: null,
    /** the site's settings, asked for once per page (recording on or off, and the current save version) */
    config() { if (!this._cfgP) this._cfgP = this.get('/config'); return this._cfgP; },
    /* ---------- save version: the keeper's full wipe starts everyone fresh ---------- */
    ver() { return pget('ver'); },
    /** anything on this browser that counts as a journey (the device's own sound and settings do not) */
    hasJourney() {
      try { return !!pget('id') || Object.keys(global.localStorage).some(k => k.indexOf('a42.') === 0 && k !== 'a42.sound' && k !== 'a42.settings' && k !== 'a42.forgot'); } catch (e) { return false; }
    },
    /** the first thing every page does: is this browser's journey from the current save version? If not, it is wiped and starts fresh. */
    async checkVersion() {
      if (!this.online()) return;
      const c = await this.config(), cur = c && c.ok ? Number(c.saveVersion) : 0;
      if (!cur) return;                                          // couldn't ask: leave everything alone
      const mine = pget('ver');
      if (mine === null) { if (cur === 1 || !this.hasJourney()) pset('ver', String(cur)); else this.freshStart(cur); }   // the first version adopts what is already here
      else if (Number(mine) !== cur) this.freshStart(cur);
    },
    /**
     * is the person looking at this page signed in as the keeper? Cloudflare Access only lets the keeper through /api/admin/*,
     * so a plain visitor gets a redirect or an error here, which counts as no.
     */
    async isKeeper() {
      if (this._keeper !== undefined) return this._keeper;
      try {
        const r = await fetch(this.API + '/admin/me', { credentials: 'same-origin', redirect: 'manual', cache: 'no-store' });
        this._keeper = !!(r.ok && (await r.json()).ok);
      } catch (e) { this._keeper = false; }
      return this._keeper;
    },
    /**
     * is the whole site closed for maintenance? Every page asks (the same answer as the version check).
     * A visitor is sent to the closed street. The keeper, signed in, goes straight through and sees a small CLOSED tag instead.
     * (?keeper=1 does the same for a browser that is not signed in: handy, and harmless, because the closing is only a courtesy.)
     */
    async checkClosed() {
      if (!this.online()) return;
      // Cloudflare serves closed.html at /closed, so match both spellings or the closed page redirects to itself forever
      const page = (global.location.pathname.split('/').pop() || 'index.html').replace(/\.html$/, '').toLowerCase();
      if (page === 'closed' || page === 'rockbottom') return;   // the closed street, and the hole game it leads to, are always open
      if (/^\/admin(\/|$)/i.test(global.location.pathname)) return;   // the keeper's console is not part of the game: it is never closed, and never gets the game's tag or its page lock
      let pass = false;
      try {
        if (/[?&]keeper=1(&|$)/.test(global.location.search)) global.sessionStorage.setItem('a42.keeper', '1');
        pass = global.sessionStorage.getItem('a42.keeper') === '1';
      } catch (e) { }
      const c = await this.config();
      if (!(c && c.ok && c.closed)) return;
      if (pass || await this.isKeeper()) {
        const tag = () => A42.ui && A42.ui.closedTag && A42.ui.closedTag();
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', tag); else tag();
        return;
      }
      // never bounce more than once every few seconds, whatever the address looks like
      try { const last = Number(global.sessionStorage.getItem('a42.closedAt') || 0); if (Date.now() - last < 4000) return; global.sessionStorage.setItem('a42.closedAt', String(Date.now())); } catch (e) { }
      global.location.replace('closed.html');
    },
    /** wipe this browser's journey, name and id (and any a42 cookies), remember the new version, and go back to the start */
    freshStart(version) {
      if (this._fresh) return; this._fresh = true;
      this.wipeAll();
      try { document.cookie.split(';').map(c => c.split('=')[0].trim()).filter(n => /^a42/i.test(n)).forEach(n => { document.cookie = n + '=; Max-Age=0; path=/'; }); } catch (e) { }
      if (version) pset('ver', String(version));
      try { global.sessionStorage.setItem('a42.fresh', '1'); } catch (e) { }
      global.location.href = 'index.html';
    },
    _reg: null,
    /** the shared list of milestones and achievements (public/games.json) */
    reg() {
      if (!this._reg) this._reg = fetch('games.json').then(r => r.json()).then(j => j.games[this.GAME]).catch(() => { this._reg = null; return null; });
      return this._reg;
    },
    arrivedHere() { return pget('arrived') === '1'; },
    /** milestones worked out from what's already saved on this browser, so nobody loses credit for earlier play */
    derive() {
      const out = Object.keys(this._j('ms', {})), n = A42.inv ? A42.inv.count() : 0;
      [1, 10, 21, 42].forEach(t => { if (n >= t) out.push('items.' + t); });
      if (store.get('captain.commissioned') === '1') out.push('captain');
      if (this.awake()) out.push('woke');
      if (store.get('basement.fixed') === '1') out.push('neville.fixed');
      if (store.get('watch.fixed') === '1') out.push('watch');
      if (store.get('cave.won') === '1') out.push('clown');
      if (store.get('pigeon.done') === '1') out.push('pigeon');
      if (this.name()) out.push('named');
      return Array.from(new Set(out.concat(this._j('msq', []))));
    },
    /** the first real step into the town: called once on the first genuine tap, click or key press there */
    watchArrival() {
      if (!this.online()) return;
      let done = false;
      const go = e => { if (done || (e && e.isTrusted === false)) return; done = true; ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(t => global.removeEventListener(t, go, true)); this.arrive(); };
      ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(t => global.addEventListener(t, go, true, { passive: true }));
    },
    async arrive() {
      let seen = false; try { seen = global.sessionStorage.getItem('a42p.arr') === '1'; } catch (e) { }
      if (seen || !(await this.on())) return;
      try { global.sessionStorage.setItem('a42p.arr', '1'); } catch (e) { }
      const r = await this.post('/arrive', { game: this.GAME, name: this.name(), ms: this.derive() });
      if (r && r.ok) { pset('arrived', '1'); this._gotAch(r.ach); this.flush(); this.sync(); }
    },
    /** note that something happened. Safe to call from anywhere, any time; it is sent once they've arrived. */
    ms(keys) {
      keys = [].concat(keys); const have = this._j('ms', {}), fresh = keys.filter(k => !have[k]);
      if (!fresh.length) return;
      fresh.forEach(k => { have[k] = Date.now(); });
      pset('ms', JSON.stringify(have));
      pset('msq', JSON.stringify(Array.from(new Set(this._j('msq', []).concat(fresh)))));
      this.flush();
    },
    _flp: null,
    flush() {
      if (this._flp) { this._again = true; return this._flp; }   // one at a time; whatever was added meanwhile goes out right after
      const done = () => { this._flp = null; if (this._again) { this._again = false; return this.flush(); } };
      this._flp = this._flush().then(done, done); return this._flp;
    },
    async _flush() {
      const q = this._j('msq', []);
      if (!q.length || !this.arrivedHere() || !(await this.on())) { if (!q.length) return; if (this._cfg === false) pset('msq', '[]'); return; }
      const r = await this.post('/milestones', { game: this.GAME, ms: q });
      if (r && r.ok) { pset('msq', JSON.stringify(this._j('msq', []).filter(k => q.indexOf(k) < 0))); this._gotAch(r.ach); }
    },
    itemsChanged(n) { [1, 10, 21, 42].forEach(t => { if (n >= t) this.ms('items.' + t); }); },
    /** which scene is this page? (town.html is 'town'; only scenes in the list count as visits) */
    async visit() {
      const base = (global.location.pathname.split('/').pop() || 'index').replace(/\.html$/, '');
      if (base === 'index' || base === 'town' || A42._gated) return;
      const key = { oracledisk: 'petunias' }[base] || base;      // the falling oracle scene was renamed: its visit keeps the old key, so earlier visits still count
      const reg = await this.reg(); if (reg && reg.milestones['visit.' + key]) this.ms('visit.' + key);
    },
    /** ask the record which badges this traveler has really earned and fill in any this browser missed (a page can close before the answer to the step that earned one arrives) */
    async badges() {
      if (!this.arrivedHere() || !(await this.on())) return;
      const r = await this.post('/badges', { game: this.GAME });
      if (r && r.ok && Array.isArray(r.ach)) await this._gotAch(r.ach);
    },
    async _gotAch(keys) {
      if (!keys || !keys.length) return;
      const reg = await this.reg(), mine = this._j('ach', {});
      keys.forEach((k, i) => {
        if (mine[k]) return; mine[k] = Date.now();
        const a = reg && reg.achievements.find(x => x.key === k);
        if (a) setTimeout(() => A42.ui.toast('ACHIEVEMENT', a.title.toUpperCase(), null, { queue: true }), 600 + i * 300);
      });
      pset('ach', JSON.stringify(mine));
    },
    /* the saved journey: every "a42." key on this browser except the device's own sound and settings */
    snap() {
      const k = {};
      try { Object.keys(global.localStorage).forEach(key => { if (key.indexOf('a42.') === 0 && key !== 'a42.sound' && key !== 'a42.settings' && key !== 'a42.forgot') k[key] = global.localStorage.getItem(key); }); } catch (e) { }
      return JSON.stringify({ v: 1, k });
    },
    _dt: 0,
    dirty() { if (!this.arrivedHere()) return; clearTimeout(this._dt); this._dt = setTimeout(() => this.sync(), 15000); },
    _conflictAsked: false,
    _syncing: null,
    sync(force) {
      // one at a time: two saves racing each other used to look like "another device"
      const run = () => this._sync(force);
      this._syncing = (this._syncing || Promise.resolve()).then(run, run);
      return this._syncing;
    },
    async _sync(force) {
      if (!this.arrivedHere() || !(await this.on())) return;
      const snap = this.snap(); if (snap.length > 23000) return;
      const r = await this.post('/sync', { game: this.GAME, snap, base: Number(pget('saveAt')) || 0, force: !!force, tc: pget('tc') || undefined });
      if (r && r.ok) pset('saveAt', String(r.at));
      else if (r && r.conflict && !this._conflictAsked) { this._conflictAsked = true; this._conflict(r); }
    },
    _conflict(r) {
      A42.ui.dialog({ title: 'ANOTHER DEVICE SAVED', text: ['A newer copy of this journey was saved from somewhere else (' + (r.items || 0) + ' items in it). Which one do you want to keep?'], buttons: [
        { label: 'Use the newer one', primary: true, onPress: async () => { const p = await this.post('/pull', { game: this.GAME }); if (p && p.ok) { this.adopt(p.snap); pset('saveAt', String(p.at)); global.location.href = 'town.html'; } } },
        { label: 'Keep this one', alt: true, onPress: () => this.sync(true) }
      ] });
    },
    /** replace this browser's journey with a saved one */
    adopt(snap) {
      try {
        const j = JSON.parse(snap); if (!j || typeof j.k !== 'object') return false;
        Object.keys(global.localStorage).filter(k => k.indexOf('a42.') === 0 && k !== 'a42.sound' && k !== 'a42.settings').forEach(k => global.localStorage.removeItem(k));
        Object.keys(j.k).forEach(k => { if (k.indexOf('a42.') === 0 && typeof j.k[k] === 'string' && k !== 'a42.sound' && k !== 'a42.settings') global.localStorage.setItem(k, j.k[k]); });
        return true;
      } catch (e) { return false; }
    },
    /** forget everything this browser knows about the traveler (used by "Forget me" and when the keeper deletes a record) */
    wipeAll() {
      try { Object.keys(global.localStorage).filter(k => (k.indexOf('a42.') === 0 && k !== 'a42.sound' && k !== 'a42.settings') || k.indexOf('a42player.') === 0).forEach(k => global.localStorage.removeItem(k)); } catch (e) { }
      try { global.sessionStorage.clear(); } catch (e) { }
    },
    /** traveler code: make one (shown once on this screen and kept here so it can be shown again) */
    async makeCode() { const r = await this.post('/code', {}); if (r && r.ok && r.code) { pset('tc', r.code); return r.code; } return ''; },
    async useCode(code) {
      const r = await this.post('/restore', { code });
      if (!r) return 'Couldn\'t reach the record just now. Try again in a moment.';
      if (!r.ok) return r.error || 'That code didn\'t work.';
      if (r.snap) this.adopt(r.snap);
      try { global.sessionStorage.removeItem('a42p.bdg'); } catch (e) { }   // so the next page asks which badges this journey already has
      pset('id', r.id); pset('name', r.name || ''); pset('asked', '1'); pset('arrived', '1'); pset('saveAt', String(r.at || 0)); pset('tc', code.toUpperCase()); pset('ms', '{}'); pset('msq', '[]');
      return '';
    },
    async get(path) {
      if (!this.online()) return null;
      try { const r = await fetch(this.API + path, { cache: 'no-store' }); return r.ok ? await r.json() : null; } catch (e) { return null; }
    },
    setName(n) { const c = this.clean(n); pset('name', c); pset('asked', '1'); this.post('/hello', { name: c }); return c; },
    /** like setName, but waits to hear whether the record accepts it: resolves to an error message, or '' when it's fine */
    async trySetName(n) {
      const c = this.clean(n), res = await this.post('/hello', { name: c });
      if (res && res.ok === false) return res.error || 'That name won\'t fit in the book. Try another?';
      pset('name', c); pset('asked', '1'); return '';
    },
    // turn back time: the record forgets the saved journey, then this browser's empty one replaces anything still in flight (no false "another device saved" clash)
    reset() { clearTimeout(this._dt); this._conflictAsked = true; this.post('/reset', {}).then(() => { pset('saveAt', '0'); this._conflictAsked = false; return this.sync(true); }).catch(() => { }); },
    // send anything still waiting first (like the visit to the end), so the finish never races ahead of the steps that led to it
    async complete() { try { await this.flush(); } catch (e) { } this.post('/complete', { name: this.name() }); },
    /** the dive in the Loading Room: this traveler has gone in (kept with the name, so it survives turning back time) */
    awake() { return pget('awake') === '1'; },
    /** the mended time watch is kept with the traveler, so it survives turning back time (the item itself does not: it has to be found and mended again) */
    keepsTimeWatch() { return pget('timewatch') === '1'; },
    keepTimeWatch() { pset('timewatch', '1'); },
    wake() { const first = !this.awake(); pset('awake', '1'); if (first) this.post('/wake', {}); },
    captain(crew, code) { this.post('/captain', { crew: this.clean(crew), code: /^SC-[0-9A-Z]{4}-[0-9A-Z]{4}$/.test(code || '') ? code : '' }); },
    /** enter a traveler code to carry on a journey from another device */
    codeDialog(then) {
      const box = document.createElement('div');
      const inp = document.createElement('input'); inp.type = 'text'; inp.maxLength = 20; inp.autocomplete = 'off'; inp.autocapitalize = 'characters'; inp.spellcheck = false; inp.placeholder = 'TC-XXXX-XXXX-XXXX'; inp.setAttribute('aria-label', 'Traveler code');
      inp.style.cssText = 'width:100%;box-sizing:border-box;font:700 18px/1.2 ui-monospace,Menlo,Consolas,monospace;letter-spacing:.06em;padding:10px 12px;border-radius:8px;border:2px solid ' + P.gold + ';background:' + P.ink + ';color:' + P.goldHi + ';margin:4px 0 8px;';
      const err = document.createElement('p'); err.className = 'a42-muted'; err.setAttribute('aria-live', 'polite'); err.style.margin = '0';
      box.append(inp, err);
      let dlg = null, busy = false;
      const go = async () => {
        if (busy) return; busy = true; err.textContent = 'Looking...';
        const bad = await this.useCode(inp.value); busy = false;
        if (bad) { err.textContent = bad; inp.focus(); return; }
        dlg.close(); global.location.href = 'town.html';
      };
      dlg = A42.ui.dialog({ title: 'TRAVELER CODE', text: ['Type the code from your other device. This browser will pick up that journey: the items, the notes and your name. Anything already saved here is replaced.'], content: box, buttons: [
        { label: 'Continue the journey', primary: true, keepOpen: true, onPress: go },
        { label: 'Never mind', alt: true, onPress: () => { if (then) setTimeout(then, 300); } }
      ] });
      inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
      setTimeout(() => { try { inp.focus(); } catch (e) { } }, 60);
    },
    /** show this traveler's code (made on first use) */
    async showCode() {
      let code = pget('tc') || '';
      if (!code) { if (!this.arrivedHere()) { A42.ui.toast('NOT YET', 'Walk into Little Pondering first, then come back for a code.', null); return; } code = await this.makeCode(); }
      if (!code) { A42.ui.toast('NO CODE', 'The record couldn\'t be reached, or saving is paused. Try again later.', null); return; }
      this.sync(true);
      const box = document.createElement('div');
      const c = document.createElement('div'); c.textContent = code; c.style.cssText = 'font:700 22px/1.3 ui-monospace,Menlo,Consolas,monospace;letter-spacing:.08em;text-align:center;padding:12px;border-radius:8px;border:2px dashed ' + P.gold + ';background:' + P.ink + ';color:' + P.goldHi + ';user-select:all;overflow-wrap:anywhere;';
      box.appendChild(c);
      A42.ui.dialog({ title: 'YOUR TRAVELER CODE', text: ['Keep this somewhere safe. Type it on another device (it is on the name screen, and in settings) to carry on from where you are now. Anyone with the code can pick up your journey, so treat it like a key.'], content: box, buttons: [
        { label: 'Copy', keepOpen: true, onPress: () => { try { navigator.clipboard.writeText(code); A42.ui.toast('COPIED', code, null); } catch (e) { } } },
        { label: 'New code', alt: true, keepOpen: true, onPress: async () => { const n = await this.makeCode(); if (n) { c.textContent = n; code = n; } } },
        { label: 'Done', primary: true }
      ] });
    },
    /** delete the record and wipe this browser */
    forgetMe() {
      A42.ui.dialog({ title: 'FORGET ME?', text: ['This deletes your record, your saved journey, your achievements and your guest book entries from the record, and wipes this browser. The game starts again from the beginning. It can\'t be undone.'], buttons: [
        { label: 'Forget me', primary: true, onPress: async () => { const r = await this.post('/forget', {}); this.wipeAll(); if (!r) A42.ui.toast('DONE ON THIS DEVICE', 'The record couldn\'t be reached, so only this browser was wiped.', null); setTimeout(() => { global.location.href = 'index.html'; }, r ? 0 : 1800); } },
        { label: 'Keep everything', alt: true }
      ] });
    },
    /** ask for a screen name once, with a short, friendly note about what's recorded */
    ask(then, opt) {
      const change = !!(opt && opt.change);
      if (this.asked() && !change) { if (then) then(); return; }
      const box = document.createElement('div');
      const inp = document.createElement('input'); inp.type = 'text'; inp.maxLength = 20; inp.autocomplete = 'nickname'; inp.placeholder = 'e.g. Ada Starwright'; inp.setAttribute('aria-label', 'Your traveler name'); if (change) inp.value = this.name();
      inp.style.cssText = 'width:100%;box-sizing:border-box;font:600 18px/1.2 system-ui,sans-serif;padding:10px 12px;border-radius:8px;border:2px solid ' + P.gold + ';background:' + P.ink + ';color:' + P.goldHi + ';margin:4px 0 8px;';
      const note = document.createElement('p'); note.className = 'a42-muted'; note.style.fontSize = '0.86em';
      note.append('Little Pondering keeps a record of travelers: your name (or none), when you start, the things you find, a saved copy of your journey, and roughly which city and country you play from. Your IP address is never kept. If you reach the end, your name, the date and your country\'s flag go into a guest book that other players can see. ');
      const a = document.createElement('a'); a.href = 'privacy.html'; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'What we record'; a.style.color = P.goldHi; note.appendChild(a);
      const err = document.createElement('p'); err.className = 'a42-muted'; err.setAttribute('aria-live', 'polite'); err.style.margin = '0';
      box.append(inp, err, note);
      if (!change) {
        const have = document.createElement('button'); have.type = 'button'; have.textContent = 'I have a traveler code'; have.style.cssText = 'background:none;border:0;padding:6px 0 0;color:' + P.goldHi + ';text-decoration:underline;font:600 14px system-ui,sans-serif;cursor:pointer;display:block;';
        have.addEventListener('click', () => { dlg.close(); setTimeout(() => A42.track.codeDialog(then), 150); });
        box.appendChild(have);
      }
      let dlg = null;
      let busy = false;
      const save = async () => {
        if (busy) return;
        const c = this.clean(inp.value); if (c.length < 2) { err.textContent = 'At least two letters or numbers, please.'; inp.focus(); return; }
        if (change && c === this.name()) { dlg.close(); if (then) setTimeout(then, 300); return; }
        busy = true; err.textContent = '';
        const bad = await this.trySetName(c); busy = false;
        if (bad) { err.textContent = bad; inp.focus(); return; }
        dlg.close();
        A42.ui.toast(change ? 'NAME CHANGED' : 'WELCOME, ' + c.toUpperCase(), change ? 'You are now ' + c + '. The guest book has been quietly corrected.' : 'Little Pondering will remember you. Probably.', null);
        if (then) setTimeout(then, 300);
      };
      const cur = this.name();
      dlg = A42.ui.dialog(change ? {
        title: 'YOUR TRAVELER NAME', text: [cur ? 'The record has you down as ' + cur + '. Spelled it wrong, or fancy a new one? Any guest book entries you\'ve already earned change with it.' : 'You\'re traveling nameless at the moment. Give a name and the record will start using it.'], content: box, buttons: [
          { label: 'Save', primary: true, keepOpen: true, onPress: save },
          { label: 'Never mind', alt: true, onPress: () => { if (then) setTimeout(then, 300); } }
        ] } : {
        title: 'WHO GOES THERE?', text: ['A sign by the road says: ALL TRAVELERS MUST GIVE A NAME. ANY NAME. WE ARE NOT FUSSY.'], content: box, buttons: [
          { label: 'That\'s me', primary: true, keepOpen: true, onPress: save },
          { label: 'Stay nameless', alt: true, onPress: () => { pset('asked', '1'); this.post('/hello', { name: '' }); if (then) setTimeout(then, 300); } }
        ] });
      inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); save(); } });
      setTimeout(() => { try { inp.focus(); } catch (e) { } }, 60);
    },
    // flags come from one small sprite sheet (flags.png, made from the MIT-licensed flag-icons set): 20 per row, 40x30 each
    FLAGS: 'adaeafagaialamaoaqarasatauawaxazbabbbdbebfbgbhbibjblbmbnbobqbrbsbtbvbwbybzcacccdcfcgchcickclcmcncocpcrcucvcwcxcyczdedgdjdkdmdodzeceeegehereseteufifjfkfmfofrgagbgdgegfggghgiglgmgngpgqgrgsgtgugwgyhkhmhnhrhthuicidieiliminioiqirisitjejmjojpkekgkhkikmknkpkrkwkykzlalblclilklrlsltlulvlymamcmdmemfmgmhmkmlmmmnmompmqmrmsmtmumvmwmxmymznancnenfngninlnonpnrnunzompapcpepfpgphpkplpmpnprpsptpwpyqarerorsrurwsasbscsdsesgshsisjskslsmsnsosrssstsvsxsysztctdtftgthtjtktltmtntotrtttvtwtzuaugumunusuyuzvavcvevgvivnvuwfwsxkxxyeytzazmzw',
    flag(cc) {
      cc = String(cc || '').toLowerCase();
      if (!/^[a-z]{2}$/.test(cc)) return null;
      const i = this.FLAGS.match(/../g).indexOf(cc); if (i < 0) return null;
      const el = document.createElement('span'); el.setAttribute('role', 'img'); el.setAttribute('aria-label', cc.toUpperCase()); el.title = cc.toUpperCase();
      el.style.cssText = 'display:inline-block;width:20px;height:15px;border-radius:2px;vertical-align:-2px;margin-right:6px;box-shadow:0 0 0 1px rgba(0,0,0,.4);flex:none;' +
        'background:url(flags.png) ' + (-(i % 20) * 20) + 'px ' + (-Math.floor(i / 20) * 15) + 'px / 400px ' + (Math.ceil(this.FLAGS.length / 2 / 20) * 15) + 'px no-repeat;';
      return el;
    }
  };

  global.addEventListener('pagehide', () => { if (A42.track && A42.track._dt) { clearTimeout(A42.track._dt); A42.track._dt = 0; A42.track.sync(); } });

  /* ======================================================================
   * THE MOON: the same phase as the real one tonight, the right way round
   * for the visitor's half of the world (lit on the right while waxing in the
   * north, on the left in the south). The phase is the same everywhere on
   * Earth; only which side is lit changes with the hemisphere.
   * ==================================================================== */
  A42.moon = {
    SYNODIC: 29.530588853,                       // days from new moon to new moon
    REF: Date.UTC(2000, 0, 6, 18, 14) / 864e5,   // a known new moon
    /** 0 = new, 0.25 = first quarter, 0.5 = full, 0.75 = last quarter */
    phase(ms) { const p = ((ms || Date.now()) / 864e5 - this.REF) / this.SYNODIC; return p - Math.floor(p); },
    /** how much of the disc is lit, 0..1 */
    lit(ms) { return (1 - Math.cos(2 * Math.PI * this.phase(ms))) / 2; },
    /** southern hemisphere? Remembered from the site's server (rough location), else a guess from the time zone */
    south() {
      try { const v = global.localStorage.getItem('a42player.hemi'); if (v === 'S' || v === 'N') return v === 'S'; } catch (e) { }
      let tz = ''; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { }
      return /^(Australia|Antarctica|Pacific\/(Auckland|Chatham|Fiji|Tongatapu|Apia|Noumea|Port_Moresby|Efate|Guadalcanal|Rarotonga|Tahiti)|America\/(Argentina|Sao_Paulo|Santiago|Montevideo|Asuncion|La_Paz|Lima|Bahia|Recife|Fortaleza|Belem|Manaus|Cuiaba|Campo_Grande|Porto_Velho|Rio_Branco|Maceio|Araguaina|Punta_Arenas|Noronha)|Africa\/(Johannesburg|Maputo|Harare|Lusaka|Windhoek|Gaborone|Maseru|Mbabane|Luanda|Lubumbashi|Blantyre|Dar_es_Salaam|Kinshasa|Nairobi)|Indian\/(Mauritius|Reunion|Antananarivo|Mayotte|Comoro))/.test(tz);
    },
    /** draw the moon as it is tonight. o = { lit, dark (unlit side, or null to leave it out), crater } */
    draw(g, cx, cy, r, o) {
      o = o || {};
      const p = this.phase(), k = Math.cos(2 * Math.PI * p), wax = p < 0.5, s = this.south() ? -1 : 1, rr = r * r + r * 0.8;
      for (let y = -r; y <= r; y++) {
        const w = Math.sqrt(Math.max(0, r * r - y * y));
        for (let x = -r; x <= r; x++) {
          if (x * x + y * y > rr) continue;
          const xs = x * s, on = wax ? xs >= k * w - 0.3 : xs <= -k * w + 0.3;
          let c = on ? o.lit || '#fff6d8' : o.dark;
          if (on && o.crater && ((x === -2 && y === -1) || (x === 2 && y === 2) || (x === 1 && y === -3) || (x === -1 && y === 3))) c = o.crater;
          if (c) { g.fillStyle = c; g.fillRect(Math.round(cx + x), Math.round(cy + y), 1, 1); }
        }
      }
    }
  };
  // learn the hemisphere from the site (once a day): the moon is the right way round from the next scene on
  (function () {
    if (!A42.track || !A42.track.online()) return;
    try { const at = Number(global.localStorage.getItem('a42player.hemiAt') || 0); if (Date.now() - at < 864e5) return; } catch (e) { return; }
    A42.track.get('/sky').then(r => { if (r && r.ok && (r.hemi === 'S' || r.hemi === 'N')) { try { global.localStorage.setItem('a42player.hemi', r.hemi); global.localStorage.setItem('a42player.hemiAt', String(Date.now())); } catch (e) { } } });
  })();

  /* ======================================================================
   * FORGET EVERYTHING: a man in a black suit wipes your progress
   * ==================================================================== */
  /** wipes items, notes, time and every scene's remembered state (keeps the sound setting) */
  A42.wipeProgress = function () {
    try {
      const keep = { 'a42.sound': 1, 'a42.settings': 1 };
      Object.keys(global.localStorage).filter(k => k.indexOf('a42.') === 0 && !keep[k]).forEach(k => global.localStorage.removeItem(k));
    } catch (e) { /* storage blocked: nothing to wipe */ }
    if (A42.inv) A42.inv.reset(); if (A42.notes) A42.notes.reset();
  };
  /** the confirm dialog, then the agent, the flash, and back to the start */
  A42.forget = function () {
    const small = document.createElement('p'); small.className = 'a42-muted'; small.style.fontSize = '0.82em'; small.style.marginTop = '0';
    small.textContent = 'This resets your progress: every item, note and clue you have found.';
    A42.ui.dialog({ title: 'TURN BACK TIME', text: ['Are you sure you want to forget everything?'], content: small, buttons: [
      { label: 'Yes', primary: true, onPress: () => setTimeout(agent, 250) },
      { label: 'No', alt: true }
    ] });
  };
  function agentSprite(armUp) {
    // an original fellow in a black suit, white shirt, thin black tie and very dark glasses
    return A42.sprite(30, 48, (x, y) => {
      const cx = 15, hx = x - cx;
      if (y <= 15 && Math.hypot(hx / 6, (y - 9) / 7) < 1) {
        if (y < 6 || (y < 9 && Math.abs(hx) > 4)) return '#1e1a18';                        // short dark hair
        if (y >= 9 && y <= 10 && Math.abs(hx) <= 5) return y === 9 && (hx === -3 || hx === 2) ? '#4a4a5a' : '#0a0a0e';   // glasses
        if (y === 13 && Math.abs(hx) <= 1) return '#8a4a3a';
        return '#e8b890';
      }
      if (y === 16 && Math.abs(hx) <= 2) return '#e8b890';
      if (y >= 17 && Math.abs(hx) <= 9 - (y > 40 ? 0 : 0)) {
        if (Math.abs(hx) <= 2 && y <= 26) return hx === 0 ? (y === 17 ? '#0a0a0e' : '#14141a') : '#f4f4f4';   // shirt and tie
        if (Math.abs(hx) === 3 && y <= 22) return '#26262e';                                // lapels
        return '#16161c';
      }
      // arms: the right one down, the left one raised holding the device
      if (!armUp && (hx === -10 || hx === -11) && y >= 18 && y <= 34) return y >= 33 ? '#e8b890' : '#16161c';
      if (armUp && hx >= -12 && hx <= -10 && y >= 8 && y <= 22) return y <= 9 ? '#e8b890' : '#16161c';
      if ((hx === 10 || hx === 11) && y >= 18 && y <= 34) return y >= 33 ? '#e8b890' : '#16161c';
      if (armUp && hx >= -13 && hx <= -9 && y >= 2 && y <= 7) return y === 2 ? '#ff3a3a' : '#c8ccd8';   // the little silver device
      return null;
    }, { outline: '#000000' });
  }
  function agent() {
    A42.sfx.play('press');
    const c = document.createElement('canvas'); c.setAttribute('aria-hidden', 'true');
    c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:60;image-rendering:pixelated;pointer-events:auto;';
    document.body.appendChild(c);
    const S = Math.max(2, A42.S || 3), W = Math.ceil(global.innerWidth / S), H = Math.ceil(global.innerHeight / S);
    c.width = W; c.height = H; const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    const down = agentSprite(false), up = agentSprite(true);
    const K = Math.max(2, Math.min(Math.floor((H * 0.9) / 48), Math.floor((W * 0.9) / 30))), AW = 30 * K, AH = 48 * K;   // big: he fills most of the screen
    A42.say('A man in a black suit and dark glasses steps in front of you and holds up a small silver device. Look at the light, please.');
    const t0 = performance.now(); let flashed = false;
    const frame = now => {
      const t = (now - t0) / 1000; g.clearRect(0, 0, W, H);
      g.fillStyle = 'rgba(10,10,20,' + Math.min(0.55, t * 1.2) + ')'; g.fillRect(0, 0, W, H);
      const rise = 1 - Math.pow(1 - Math.min(1, t / 0.55), 3), ax = Math.round(W / 2 - AW / 2), ay = Math.round(H - (AH - K * 4) * rise);
      g.drawImage(t > 1.3 ? up : down, ax, ay, AW, AH);
      if (t > 0.6 && t < 1.9) {
        const lines = A42.font.wrap('Look at the light, please.', Math.max(40, W - 20), 's'), tw = Math.max(...lines.map(l => A42.font.measure(l))) + 10, bh = lines.length * 10 + 3;
        const bx = W - tw - 4 > ax + AW - K * 6 ? ax + AW - K * 6 : Math.max(4, W - tw - 4), by = W - tw - 4 > ax + AW - K * 6 ? Math.max(4, ay + K * 4) : Math.max(4, ay - bh - 4);
        A42.px.rrect(g, bx - 1, by - 1, tw + 2, bh + 2, 3, '#000000'); A42.px.rrect(g, bx, by, tw, bh, 2, '#ffffff');
        lines.forEach((l, k) => g.drawImage(A42.textCanvas(l, { color: '#000000' }), bx + 5, by + 2 + k * 10));
      }
      if (t > 1.6 && t < 1.75) { g.fillStyle = '#ffffff'; g.fillRect(ax + K, ay + K, 6 * K, 3 * K); g.fillRect(ax - K * 2, ay + K * 2, 10 * K, K); }    // the device glints
      if (t > 1.8) {
        if (!flashed) { flashed = true; if (A42.track) A42.track.reset(); A42.sfx.play('timewarp'); A42.sfx.noise(0.6, { vol: 0.25, from: 6000, to: 1200, type: 'highpass' }); A42.wipeProgress(); try { global.sessionStorage.setItem('a42.forgot', '1'); } catch (e) { } }
        g.fillStyle = 'rgba(255,255,255,' + Math.min(1, (t - 1.8) / 0.15) + ')'; g.fillRect(0, 0, W, H);
      }
      if (t > 2.9) { global.location.href = 'index.html'; return; }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }
  // after the keeper's full wipe, the first page you land on says so, once
  try { if (global.sessionStorage.getItem('a42.fresh')) { global.sessionStorage.removeItem('a42.fresh'); setTimeout(() => A42.ui && A42.ui.toast && A42.ui.toast('A FRESH START', 'The whole world has been reset. Every journey, name and badge was cleared, yours too. Everything begins again.', null), 900); } } catch (e) { }
  if (A42.track && A42.track.checkVersion) A42.track.checkVersion().catch(() => { });
  if (A42.track && A42.track.checkClosed) A42.track.checkClosed().catch(() => { });
  // after a reset, whichever page you land on mentions it once
  try { if (global.sessionStorage.getItem('a42.forgot')) { global.sessionStorage.removeItem('a42.forgot'); setTimeout(() => A42.ui && A42.ui.toast && A42.ui.toast('HUH', 'You have the strangest feeling you\'ve forgotten something. Something about a satchel.', null), 1400); } } catch (e) { }

  /* ======================================================================
   * GATE WORLDS: the stone ring, its rippling surface, and dialling home
   * ==================================================================== */
  /** a stone ring standing on the ground: centre cx, cy; outer radius r */
  A42.art.ringGate = function (g, cx, cy, r, o) {
    o = o || {};
    const st = o.stone || '#8a8378', hi = o.hi || '#b3aa9e', dk = o.dark || '#5a544c', ol = o.outline || '#231c3a', chev = o.chevron || '#e8a040', w = Math.max(5, Math.round(r * 0.2));
    for (let y = -r - 1; y <= r + 1; y++) for (let x = -r - 1; x <= r + 1; x++) {
      const d = Math.hypot(x, y); if (d > r + 0.6 || d < r - w - 0.6) continue;
      const edge = d > r - 0.4 || d < r - w + 0.4;
      g.fillStyle = edge ? ol : (y < -r * 0.3 && x < 0 ? hi : (y > r * 0.3 ? dk : st)); g.fillRect(cx + x, cy + y, 1, 1);
    }
    // carved symbols round the ring, and nine chevrons
    for (let i = 0; i < 36; i++) { const a = i / 36 * Math.PI * 2, rr = r - w / 2; g.fillStyle = dk; g.fillRect(Math.round(cx + Math.cos(a) * rr), Math.round(cy + Math.sin(a) * rr), 1, 1); }
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI / 2 + i / 9 * Math.PI * 2, x = Math.round(cx + Math.cos(a) * (r - 1)), y = Math.round(cy + Math.sin(a) * (r - 1));
      g.fillStyle = ol; g.fillRect(x - 2, y - 2, 5, 5); g.fillStyle = chev; g.fillRect(x - 1, y - 1, 3, 3);
    }
  };
  /** the shimmering surface inside a ring; k from 0 (shut) to 1 (fully open) */
  A42.art.horizon = function (g, cx, cy, r, t, k) {
    const rr = r * Math.max(0, Math.min(1, k)); if (rr < 1) return;
    for (let y = -Math.ceil(rr); y <= rr; y++) for (let x = -Math.ceil(rr); x <= rr; x++) {
      const d = Math.hypot(x, y); if (d > rr) continue;
      const w = Math.sin(d * 0.8 - t * 6 + Math.atan2(y, x) * 2);
      g.fillStyle = w > 0.5 ? '#c8f0ff' : w > -0.2 ? '#6ab8f0' : '#3a78d0'; g.fillRect(cx + x, cy + y, 1, 1);
    }
  };
  /** the dial pedestal by every gate: one button, it only knows the way home */
  A42.ui.dialHome = function (onDial) {
    A42.ui.dialog({ title: 'THE DIAL', text: ['A stone pedestal with a ring of symbols. Somebody has painted a little arrow on one of them and written HOME.'], buttons: [
      { label: 'Dial home', primary: true, onPress: () => { A42.sfx.play('gate'); if (onDial) onDial(); setTimeout(() => A42.go('town.html#gate', { sound: false }), 1500); } },
      { label: 'Stay a while', alt: true }
    ] });
  };

  /** where the Long Shot Drive takes you: usually the falling disk, 1 in 20 the Guide,
   *  but if the pyramid crystal is sitting in its dial and you have the pyramid world's star data, straight to its landing pad */
  A42.improbableDestination = function () {
    if (store.get('pyramids.crystal') === 'dial' && store.get('pyramids.stardata') === '1') { store.set('pyramids.arrival', 'ship'); return 'pyramids.html'; }   // only once you've been there and copied its star data
    return A42.chance(20) ? 'askguide.html' : 'oracledisk.html';
  };

  /**
   * Doors that only open once you've earned them. Put A42.gate() right after the kit scripts in a page that
   * has to be reached the proper way. Anyone who gets there early (a typed address, a bookmark, the back button)
   * is whisked away to the clown's cave. Each rule is the unlock the game already saves, or any item from that
   * scene (so nobody who played before these flags existed is turned away). Add ?dev=cjm to the address to skip it.
   */
  A42.gate = function (file) {
    const S = k => store.get(k), H = id => A42.inv.has(id);
    const dialed = k => S('gate.dialed.' + k) === '1';
    const RULES = {
      'cargohold.html': () => S('corridor.door') === 'open' || H('a11') || H('a12'),
      'galleon.html': () => S('captain.heading') === '1' || S('captain.commissioned') === '1',
      'desert.html': () => dialed('desert') || H('a17') || H('a18'),
      'ocean.html': () => dialed('ocean') || H('a21') || H('a22'),
      'pyramids.html': () => dialed('pyramids') || H('a19') || H('a20') || S('pyramids.arrival') === 'ship' || !!S('pyramids.crystal'),
      'earfish.html': () => { for (let i = 1; i <= 40; i++) if (!H('a' + String(i).padStart(2, '0'))) return H('a41') || H('a42') || S('end.watched') === '1'; return true; },
      'darkwoods.html': () => S('darkwoods.open') === '1' || !!S('woods.ring') || S('lantern.arrive') === '1' || Number(S('cave.n') || 0) > 0 || S('end.watched') === '1' || S('box.done') === '1' || S('cave.won') === '1' || H('a42'),
      'lanternworld.html': () => dialed('lantern') || S('lantern.arrive') === '1' || S('lantern.open') === '1' || !!S('lantern.moth') || !!S('lantern.tune'),
      'phonebooth.html': () => S('phone.answered') === '1' || H('a37') || H('a38'),
      'loadingroom.html': () => S('booth.exit') === '1' || S('loading.entered') === '1' || S('loading.met') === '1' || (A42.track && A42.track.awake())
    };
    const rule = RULES[file];
    if (!rule || String(A42.param('dev', '')).toLowerCase() === 'cjm') return true;
    let ok = true; try { ok = !!rule(); } catch (e) { ok = true; }
    if (ok) return true;
    A42._gated = true;
    document.documentElement.style.cssText += ';visibility:hidden;background:#000';
    global.location.replace('cave.html');
    return false;
  };

  /** standard page chrome for a scene: mark, credit, sound, satchel, time badge */
  A42.chrome = function () {
    A42.ui.mark('A42'); A42.ui.credit('i-01000011-01001010', 'https://i-01000011-01001010.dev/');
    const s = A42.ui.soundToggle(); A42.ui.satchel(); A42.ui.pouch(); A42.ui.timeBadge();
    if (A42.track) {
      A42.track.visit();
      // catch up on badges earned elsewhere (another device, a lost answer): once per visit to the site, not on every page
      try { if (!global.sessionStorage.getItem('a42p.bdg')) { global.sessionStorage.setItem('a42p.bdg', '1'); setTimeout(() => A42.track.badges().catch(() => { }), 2500); } } catch (e) { }
    }
    return s;
  };

  global.A42 = A42;
})(window);

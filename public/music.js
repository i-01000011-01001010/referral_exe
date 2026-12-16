/* REFERRAL.EXE background music.
 *
 * A soft synthesized arrangement after Pachelbel's Canon in D (a public domain composition, 1680s). It is played live
 * by the browser's own Web Audio synth, so there is no recording to license and no audio file to download.
 *
 * It rides on the kit's sound switch: nothing plays until the visitor has turned sound on and the browser has
 * had its first tap. The "music" setting (settings window) switches just the music off while keeping the sound
 * effects. The page calls A42.music.quiet(true) at the crash and quiet(false) when the disk falls again.
 *
 * To use a recording instead later, replace the scheduler below with an <audio loop> element routed the same way.
 */
(function () {
  'use strict';
  const A42 = window.A42;
  if (!A42 || !A42.sfx) return;
  const sfx = A42.sfx;

  const BEAT = 0.95;                 // seconds per beat: a slow, easy pace
  const BAR = BEAT * 4;
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  // D A Bm F#m G D G A, the Canon's eight-chord ground
  const BASS = [50, 45, 47, 42, 43, 38, 43, 45];
  const UP = [[62, 66, 69], [61, 64, 69], [62, 66, 71], [61, 66, 69], [59, 62, 67], [62, 66, 69], [59, 62, 67], [61, 64, 69]];
  const TUNE = [78, 76, 74, 73, 71, 69, 71, 73, 74, 73, 71, 69, 67, 66, 67, 64];   // two half notes a bar

  let bus = null, playing = false, hushed = false, bar = 0, nextAt = 0, timer = null, musicOn = A42.store.get('music') !== 'off';

  function makeBus(c) {
    const out = c.createGain(); out.gain.value = 0.0001; out.gain.setTargetAtTime(1.25, c.currentTime, 0.5);   // music level: raise to make it louder
    const dry = c.createGain(), wet = c.createGain(), verb = c.createConvolver();
    dry.gain.value = 0.8; wet.gain.value = 0.35;
    const len = Math.floor(c.sampleRate * 2.2), ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    verb.buffer = ir;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200;
    lp.connect(dry); lp.connect(verb); verb.connect(wet); dry.connect(out); wet.connect(out); out.connect(sfx.master);
    return { out, input: lp };
  }
  function note(c, b, m, at, dur, type, vol, attack) {
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.value = hz(m);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(vol, at + (attack || 0.02));
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g); g.connect(b.input); o.start(at); o.stop(at + dur + 0.05);
  }
  function scheduleBar(c, b, n, at) {
    const i = n % 8, cycle = Math.floor(n / 8) % 5, up = UP[i];
    note(c, b, BASS[i], at, BAR * 1.05, 'sine', 0.11, 0.05);
    note(c, b, BASS[i] + 12, at, BAR * 1.05, 'sine', 0.03, 0.08);
    up.forEach(m => note(c, b, m - 12, at, BAR * 1.1, 'triangle', 0.018, 0.25));   // a soft pad under everything
    if (cycle === 1 || cycle === 3) {
      const pat = [0, 1, 2, 1];
      for (let k = 0; k < 8; k++) note(c, b, up[pat[k % 4]], at + k * BEAT / 2, BEAT * 1.4, 'triangle', 0.04, 0.012);
    }
    if (cycle === 2 || cycle === 3) {
      const t = (n % 8) * 2, tune = [TUNE[(t) % 16], TUNE[(t + 1) % 16]];
      tune.forEach((m, k) => note(c, b, m, at + k * BEAT * 2, BEAT * 2.2, 'sine', 0.075, 0.03));
    }
  }
  function stopBus() {
    if (!bus) return;
    const old = bus, c = sfx.ctx;
    try { old.out.gain.cancelScheduledValues(c.currentTime); old.out.gain.setTargetAtTime(0.0001, c.currentTime, 0.18); } catch (e) { }
    setTimeout(() => { try { old.out.disconnect(); } catch (e) { } }, 1800);
    bus = null; playing = false;
  }
  function tick() {
    const c = sfx.ctx;
    const want = musicOn && !hushed && !sfx.muted && !sfx.locked && c && c.state === 'running' && !document.hidden;
    if (!want) { if (playing) stopBus(); return; }
    if (!playing) { bus = makeBus(c); playing = true; bar = 0; nextAt = c.currentTime + 0.3; }
    while (nextAt < c.currentTime + 1.6) { scheduleBar(c, bus, bar, nextAt); bar++; nextAt += BAR; }
  }
  timer = setInterval(tick, 250);
  document.addEventListener('visibilitychange', tick);

  A42.music = {
    isOn() { return musicOn; },
    set(on) { musicOn = !!on; A42.store.set('music', on ? 'on' : 'off'); tick(); },
    quiet(q) { hushed = !!q; if (hushed) { tick(); } },
    /** true while it is actually making sound (for tests) */
    playing() { return playing; }
  };
})();

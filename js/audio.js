/* ============================================================
 * NEON MINER · WebAudio 全合成音效 + 赛博 BGM（零资源文件）
 * ============================================================ */
const GameAudio = (() => {
  let ctx = null;
  let master = null;
  let bgmGain = null;
  let muted = false;
  let bgmOn = false;
  let bgmTimer = null;
  let bgmNext = 0;
  let bgmStep = 0;
  const live = new Set();

  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.55;
    master.connect(ctx.destination);
    bgmGain = ctx.createGain();
    bgmGain.gain.value = 0.55;
    bgmGain.connect(master);
    return ctx;
  }

  function unlock() {
    const c = ensure();
    if (c && c.state === 'suspended') c.resume().catch(() => {});
  }

  function now() { return ctx ? ctx.currentTime : 0; }

  /* 单音：正弦/方波/锯齿 + 频率滑移 + 指数衰减 */
  function tone(opts) {
    if (!ctx || muted) return;
    const t0 = now() + (opts.delay || 0);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = opts.type || 'sine';
    osc.frequency.setValueAtTime(opts.freq, t0);
    if (opts.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.to), t0 + opts.dur);
    const vol = (opts.vol == null ? 0.2 : opts.vol);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + (opts.attack || 0.008));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + opts.dur);
    osc.connect(g);
    g.connect(opts.bus || master);
    osc.start(t0);
    osc.stop(t0 + opts.dur + 0.05);
  }

  /* 噪声爆：用于爆炸 / 抓取*/
  function noise(opts) {
    if (!ctx || muted) return;
    const t0 = now() + (opts.delay || 0);
    const dur = opts.dur || 0.25;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filt = ctx.createBiquadFilter();
    filt.type = opts.filter || 'bandpass';
    filt.frequency.setValueAtTime(opts.freq || 900, t0);
    if (opts.to) filt.frequency.exponentialRampToValueAtTime(Math.max(40, opts.to), t0 + dur);
    filt.Q.value = opts.q || 1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(opts.vol == null ? 0.3 : opts.vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filt); filt.connect(g); g.connect(master);
    src.start(t0);
  }

  /* ---------------- 音效 ---------------- */
  const sfx = {
    shoot() { tone({ freq: 720, to: 260, dur: 0.16, type: 'sawtooth', vol: 0.16 }); tone({ freq: 1400, to: 600, dur: 0.09, type: 'square', vol: 0.06 }); },
    swing() { tone({ freq: 300, to: 520, dur: 0.07, type: 'triangle', vol: 0.05 }); },
    grab() { tone({ freq: 180, to: 90, dur: 0.14, type: 'square', vol: 0.14 }); noise({ dur: 0.09, freq: 500, vol: 0.12 }); },
    miss() { tone({ freq: 140, to: 70, dur: 0.22, type: 'sine', vol: 0.1 }); },
    collect(v) {
      const base = v >= 500 ? 660 : v >= 250 ? 520 : v >= 100 ? 440 : 330;
      tone({ freq: base, dur: 0.12, type: 'triangle', vol: 0.2 });
      tone({ freq: base * 1.5, dur: 0.18, type: 'sine', vol: 0.14, delay: 0.07 });
      if (v >= 250) tone({ freq: base * 2, dur: 0.24, type: 'sine', vol: 0.1, delay: 0.14 });
    },
    junk() { tone({ freq: 110, to: 60, dur: 0.3, type: 'square', vol: 0.12 }); noise({ dur: 0.18, freq: 300, vol: 0.14 }); },
    datapack() { [880, 1100, 1320, 1760].forEach((f, i) => tone({ freq: f, dur: 0.1, type: 'square', vol: 0.07, delay: i * 0.06 })); },
    explode() { noise({ dur: 0.6, freq: 1400, to: 60, vol: 0.5 }); tone({ freq: 110, to: 30, dur: 0.55, type: 'sawtooth', vol: 0.3 }); },
    emp() { tone({ freq: 1600, to: 120, dur: 0.42, type: 'sine', vol: 0.22 }); noise({ dur: 0.3, freq: 3000, to: 800, vol: 0.2, filter: 'highpass' }); },
    tick() { tone({ freq: 1200, dur: 0.05, type: 'square', vol: 0.05 }); },
    alarm() { tone({ freq: 880, dur: 0.16, type: 'square', vol: 0.1 }); tone({ freq: 660, dur: 0.16, type: 'square', vol: 0.1, delay: 0.18 }); },
    buy() { tone({ freq: 660, dur: 0.09, type: 'square', vol: 0.1 }); tone({ freq: 990, dur: 0.14, type: 'triangle', vol: 0.12, delay: 0.08 }); },
    deny() { tone({ freq: 200, to: 120, dur: 0.18, type: 'square', vol: 0.1 }); },
    click() { tone({ freq: 520, to: 760, dur: 0.06, type: 'triangle', vol: 0.08 }); },
    win() { [523, 659, 784, 1047, 1319].forEach((f, i) => { tone({ freq: f, dur: 0.28, type: 'triangle', vol: 0.16, delay: i * 0.09 }); tone({ freq: f * 2, dur: 0.22, type: 'sine', vol: 0.07, delay: i * 0.09 }); }); },
    lose() { [440, 349, 277, 196].forEach((f, i) => { tone({ freq: f, dur: 0.4, type: 'sawtooth', vol: 0.14, delay: i * 0.16 }); }); noise({ dur: 0.5, freq: 200, vol: 0.12, delay: 0.5 }); },
    victory() { [523, 659, 784, 1047, 1319, 1568, 2093].forEach((f, i) => { tone({ freq: f, dur: 0.5, type: 'triangle', vol: 0.16, delay: i * 0.1 }); tone({ freq: f / 2, dur: 0.5, type: 'square', vol: 0.06, delay: i * 0.1 }); }); },
  };

  function play(name, arg) {
    ensure();
    if (!ctx || muted) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const fn = sfx[name];
    if (fn) fn(arg);
  }

  /* ---------------- BGM：赛博合成器循环 ---------------- */
  const SCALE = [0, 3, 5, 7, 10]; // 小调五声
  const ROOT = 55; // A1
  const BASS_PATTERN = [0, 0, 7, 0, 5, 0, 7, 3];
  const ARP_PATTERN = [0, 7, 12, 15, 12, 7, 19, 15, 0, 7, 12, 17, 15, 12, 10, 7];
  const STEP = 0.155; // ≈ 96 BPM 的 16 分音符

  function noteAt(semi, oct) {
    return ROOT * Math.pow(2, (semi + oct * 12) / 12);
  }

  function scheduleStep(step, t) {
    if (!ctx) return;
    if (step % 4 === 0) {
      const b = noteAt(BASS_PATTERN[(step / 4) % BASS_PATTERN.length], 0);
      playTone(b, t, 'sawtooth', 0.1, 0.5, 320);
      playTone(b / 2, t, 'sine', 0.16, 0.55, 180);
    }
    if (step % 2 === 0) {
      const a = noteAt(ARP_PATTERN[step % ARP_PATTERN.length], 2);
      playTone(a, t, 'square', 0.035, 0.18, 1400);
    }
    if (step % 8 === 4) playTone(noteAt(ARP_PATTERN[(step + 3) % ARP_PATTERN.length], 3), t, 'triangle', 0.03, 0.22, 2200);
    if (step % 8 === 0) hat(t, 0.05);
    if (step % 8 === 4) hat(t, 0.03);
  }

  function playTone(freq, t, type, vol, dur, cutoff) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = cutoff;
    osc.type = type; osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(f); f.connect(g); g.connect(bgmGain);
    osc.start(t); osc.stop(t + dur + 0.05);
  }

  function hat(t, vol) {
    if (!ctx || muted) return;
    const dur = 0.045;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 6000;
    const g = ctx.createGain(); g.gain.value = vol;
    src.connect(hp); hp.connect(g); g.connect(bgmGain);
    src.start(t);
  }

  function bgmTick() {
    if (!ctx || !bgmOn) return;
    if (bgmNext < ctx.currentTime) bgmNext = ctx.currentTime + 0.05;
    while (bgmNext < ctx.currentTime + 0.25) {
      scheduleStep(bgmStep, bgmNext);
      bgmStep = (bgmStep + 1) % 64;
      bgmNext += STEP;
    }
  }

  function startBgm() {
    ensure();
    if (!ctx || bgmOn) return;
    bgmOn = true;
    bgmNext = ctx.currentTime + 0.1;
    bgmStep = 0;
    bgmTimer = setInterval(bgmTick, 60);
  }

  function stopBgm() {
    bgmOn = false;
    if (bgmTimer) { clearInterval(bgmTimer); bgmTimer = null; }
  }

  function setMuted(v) {
    muted = !!v;
    if (master) master.gain.setTargetAtTime(muted ? 0 : 0.55, ctx.currentTime, 0.02);
  }

  function isMuted() { return muted; }

  function duck(on) {
    if (!bgmGain || !ctx) return;
    bgmGain.gain.setTargetAtTime(on ? 0.18 : 0.55, ctx.currentTime, 0.15);
  }

  return { unlock, play, startBgm, stopBgm, setMuted, isMuted, duck, ensure };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = { GameAudio };

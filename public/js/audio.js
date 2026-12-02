// Procedural ambience: wind, the sea below, fire, footsteps, and a stone reverb indoors. No samples.
export class Ambience {
  constructor() { this.vol = 1; this.bedVol = 1; this.ctx = null; this.env = { indoor: 0, fire: 0 }; this.cur = { indoor: 0, fire: 0 }; this.pop = 0; }
  /** How loud everything is (0…1), and the place itself against the rest (0…1.5). */
  setVolume(all = this.vol, bed = this.bedVol) {
    this.vol = all; this.bedVol = bed; if (!this.ctx) return; const t = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(t); this.master.gain.setTargetAtTime(0.55 * all, t, 0.06); this.bed.gain.setTargetAtTime(bed, t, 0.06);
  }
  start() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const ctx = this.ctx = new AC(), sr = ctx.sampleRate;
    { const wake = () => { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); }; for (const ev of ['touchend', 'pointerup', 'keydown']) addEventListener(ev, wake, { passive: true }); }      // (a phone's browser lets sound start only on a finger lifted: the first one that is)
    const noise = ctx.createBuffer(1, sr * 3, sr), d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noise = noise;
    this.master = ctx.createGain(); this.master.gain.value = 0; this.master.connect(ctx.destination);
    this.master.gain.linearRampToValueAtTime(0.55 * this.vol, ctx.currentTime + 4);
    this.bed = ctx.createGain(); this.bed.gain.value = this.bedVol; this.bed.connect(this.master);      // wind, sea, fire and the room go through here: the place itself, against everything else
    const src = (rate = 1) => { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; s.playbackRate.value = rate; s.start(0, Math.random() * 2); return s; };
    const filt = (type, f, q = 0.7) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
    const lfo = (f, depth, target) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f; g.gain.value = depth; o.connect(g); g.connect(target); o.start(); };
    // wind: two bands that swell independently
    this.wind = ctx.createGain(); this.wind.gain.value = 0.5; this.wind.connect(this.bed);
    for (const [f, q, g, lf] of [[320, 0.5, 0.16, 0.07], [760, 0.9, 0.07, 0.11], [1900, 1.4, 0.022, 0.17]]) { const b = filt('bandpass', f, q), gn = ctx.createGain(); gn.gain.value = g; src(0.7 + Math.random() * 0.5).connect(b); b.connect(gn); gn.connect(this.wind); lfo(lf, g * 0.6, gn.gain); lfo(lf * 0.37, f * 0.25, b.frequency); }
    // sea: slow surf far below
    this.sea = ctx.createGain(); this.sea.gain.value = 0.5; this.sea.connect(this.bed);
    { const b = filt('lowpass', 420, 0.3), gn = ctx.createGain(); gn.gain.value = 0.16; src(0.5).connect(b); b.connect(gn); gn.connect(this.sea); lfo(0.09, 0.09, gn.gain); lfo(0.053, 0.05, gn.gain); }
    // room tone indoors
    this.room = ctx.createGain(); this.room.gain.value = 0; this.room.connect(this.bed);
    { const b = filt('lowpass', 150, 0.2), gn = ctx.createGain(); gn.gain.value = 0.2; src(0.4).connect(b); b.connect(gn); gn.connect(this.room); }
    // fire bed
    this.fire = ctx.createGain(); this.fire.gain.value = 0; this.fire.connect(this.bed);
    { const b = filt('bandpass', 520, 0.4), gn = ctx.createGain(); gn.gain.value = 0.2; src(1.1).connect(b); b.connect(gn); gn.connect(this.fire); lfo(3.1, 0.08, gn.gain); }
    // reverb for steps and pops: a decaying burst of noise as the impulse
    const len = Math.floor(sr * 3.2), ir = ctx.createBuffer(2, len, sr);
    for (let c = 0; c < 2; c++) { const x = ir.getChannelData(c); for (let i = 0; i < len; i++) x[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6) * (i < sr * 0.012 ? i / (sr * 0.012) : 1); }
    this.verb = ctx.createConvolver(); this.verb.buffer = ir; this.wet = ctx.createGain(); this.wet.gain.value = 0.05; this.verb.connect(this.wet); this.wet.connect(this.master);
  }
  burst(freq, q, gain, dur, type = 'bandpass') {
    const ctx = this.ctx, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime;
    s.buffer = this.noise; f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master); g.connect(this.verb);
    s.start(t, Math.random() * 2, dur + 0.05);
  }
  step(run) {
    if (!this.ctx) return;
    const v = run ? 0.16 : 0.1;
    this.burst(900 + Math.random() * 500, 1.2, v, 0.09); this.burst(150 + Math.random() * 40, 0.8, v * 1.4, 0.12, 'lowpass');
  }
  update(dt, env) {
    if (!this.ctx) return;
    const c = this.cur, k = Math.min(1, dt * 1.6);
    c.indoor += (env.indoor - c.indoor) * k; c.fire += (env.fire - c.fire) * k;
    const t = this.ctx.currentTime;
    this.wind.gain.setTargetAtTime(0.55 * (1 - 0.8 * c.indoor), t, 0.3);
    this.sea.gain.setTargetAtTime(0.5 * (1 - 0.88 * c.indoor), t, 0.3);
    this.room.gain.setTargetAtTime(0.5 * c.indoor, t, 0.3);
    this.wet.gain.setTargetAtTime(0.05 + 0.5 * c.indoor, t, 0.3);
    this.fire.gain.setTargetAtTime(0.5 * c.fire, t, 0.2);
    this.pop -= dt;
    if (c.fire > 0.05 && this.pop < 0) { this.pop = 0.05 + Math.random() * 0.5; this.burst(2500 + Math.random() * 3500, 3, 0.07 * c.fire * Math.random(), 0.03); }
  }
}

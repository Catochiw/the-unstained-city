// Lighting moods. The bake stores sky light, bounced key light and fire light separately, so the whole scene can be
// re-lit at run time: the key light changes colour exactly, the sky and the fires are re-balanced by gains.
import * as THREE from 'three';

export const MOODS = {
  // 蚀夜 — a standing eclipse: a black sun with a pale corona, cold silver light, mist, fire and lit windows.
  eclipse: {
    label: '蚀夜', sub: 'ECLIPSE',
    sun: [0.47, 0.57, 0.80], zenith: [0.0055, 0.0085, 0.022], horizon: [0.070, 0.058, 0.066], glow: [0.30, 0.15, 0.07], ground: [0.004, 0.007, 0.013],
    skyGain: [0.08, 0.095, 0.145], torch: 1.3, window: 1.0, stars: 1, eclipse: 1, halo: 0.2, phase: 0.45, cloudLit: 0.42, glass: 1.5,
    fog: [0.0036, -52, 44, 0.00042], vol: 0.6, key: 0.118, expMin: 0.55, expMax: 2.6, bloom: 0.085, thresh: 0.85,
    grade: [1.12, 1.10, 0.6], shadowTint: [-0.010, 0.003, 0.020], highTint: [0.010, 0.002, -0.010], flame: 0.34, emit: 0.3, grain: 0.03, leaf: [0.22, 0.27, 0.36],
  },
  // 暮金 — the last hour of sun: warm stone, long shadows.
  dusk: {
    label: '暮金', sub: 'GOLDEN DUSK',
    sun: null /* as baked */, zenith: [0.12, 0.205, 0.43], horizon: [0.56, 0.58, 0.60], glow: [1.0, 0.56, 0.26], ground: [0.10, 0.13, 0.17],
    skyGain: [1, 1, 1], torch: 1.0, window: 0.0, stars: 0, eclipse: 0, halo: 1, phase: 0.72, cloudLit: 1, glass: 1.0,
    fog: [0.0019, -45, 38, 0.00016], vol: 0.34, key: 0.235, expMin: 0.22, expMax: 9, bloom: 0.055, thresh: 1.6,
    grade: [1.08, 1.34, 0.38], shadowTint: [-0.012, 0.0, 0.016], highTint: [0.012, 0.004, -0.012], flame: 1.0, emit: 1.0, grain: 0.022, leaf: [1.2, 1.0, 0.8],
  },
};

const KEYS = ['sun', 'zenith', 'horizon', 'glow', 'ground', 'skyGain', 'torch', 'window', 'stars', 'eclipse', 'halo', 'phase', 'cloudLit', 'glass', 'fog', 'vol', 'key', 'expMin', 'expMax', 'bloom', 'thresh', 'grade', 'shadowTint', 'highTint', 'flame', 'emit', 'grain', 'leaf'];
const arr = (v) => (Array.isArray(v) ? v.slice() : [v]);

export class Mood {
  /** ctx: { ATMOS, materials, post, sky, fx } — bakedSun is the key-light colour the bake was made with. */
  constructor(ctx, bakedSun) {
    this.ctx = ctx; this.baked = bakedSun.slice(); this.name = null; this.cur = null; this.target = null;
  }
  resolve(name) { const m = MOODS[name] || MOODS.eclipse, o = {}; for (const k of KEYS) o[k] = arr(k === 'sun' && !m.sun ? this.baked : m[k]); return o; }
  set(name, instant = false) {
    this.name = MOODS[name] ? name : 'eclipse'; this.target = this.resolve(this.name);
    if (instant || !this.cur) { this.cur = this.resolve(this.name); this.apply(); this.ctx.post.mAdapt.uniforms.uInit.value = 1; }
  }
  next() { const n = Object.keys(MOODS); this.set(n[(n.indexOf(this.name) + 1) % n.length]); return MOODS[this.name]; }
  update(dt) {
    if (!this.cur || !this.target) return;
    let moving = false; const k = 1 - Math.exp(-dt * 1.3);
    for (const key of KEYS) { const c = this.cur[key], t = this.target[key]; for (let i = 0; i < c.length; i++) { const d = t[i] - c[i]; if (Math.abs(d) > 1e-5 * (1 + Math.abs(t[i]))) { c[i] += d * k; moving = true; } else c[i] = t[i]; } }
    if (moving) this.apply();
  }
  apply() {
    const { ATMOS, materials, post, sky, fx } = this.ctx, c = this.cur, g = materials.global;
    ATMOS.sunColor.setRGB(...c.sun); ATMOS.zenith.setRGB(...c.zenith); ATMOS.horizon.setRGB(...c.horizon); ATMOS.glow.setRGB(...c.glow); ATMOS.ground.setRGB(...c.ground);
    g.uGainSky.value.set(...c.skyGain); g.uGainSun.value.set(c.sun[0] / this.baked[0], c.sun[1] / this.baked[1], c.sun[2] / this.baked[2]);
    g.uGainTorch.value = c.torch[0]; g.uWindowGlow.value = c.window[0]; g.uEmitGain.value = c.emit[0];
    sky.uniforms.uStars.value = c.stars[0]; sky.uniforms.uEclipse.value = c.eclipse[0]; sky.uniforms.uCloudLit.value = c.cloudLit[0];
    ATMOS.halo.value = c.halo[0]; post.mComp.uniforms.uPhase.value = c.phase[0]; g.uGlassGain.value = c.glass[0];
    post.fog.set(...c.fog); post.mComp.uniforms.uVol.value = c.vol[0];
    const a = post.mAdapt.uniforms; a.uKey.value = c.key[0]; a.uMin.value = c.expMin[0]; a.uMax.value = c.expMax[0];
    const f = post.mFinal.uniforms; f.uBloom.value = c.bloom[0]; f.uGrain.value = c.grain[0]; f.uGrade.value.set(...c.grade); f.uShadowTint.value.set(...c.shadowTint); f.uHighTint.value.set(...c.highTint);
    post.threshold = c.thresh[0];
    if (fx) { fx.gain.value = c.flame[0]; if (fx.leafLight) fx.leafLight.value.set(...c.leaf); }
  }
}

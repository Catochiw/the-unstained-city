// The light a fight throws. Where steel meets steel, or a blow lands, the armour, the paving and the blades close by
// are lit for a few frames: two point lights in the surface shader (materials.js: uPL / uPLC), unshadowed, each on
// for an instant and dying away. Sparks#flash fires them (see sparks.js), so everything that already flashes also lights.
export class ImpactLights {
  /** global: the surface shader's shared uniforms (Materials#global) */
  constructor(global) {
    this.g = global; this.pl = global.uPL.value; this.pc = global.uPLC.value; this.gain = 6;       // gain: how bright a flash of power 1 is at dusk (HDR, against a sun of about 3.7)
    this.s = [0, 1].map(() => ({ t: 0, life: 0, r: 0, g: 0, b: 0 }));
  }
  _now(s) { if (s.life <= 0) return 0; const f = Math.max(0, 1 - s.t / s.life); return f * f * Math.max(s.r, s.g, s.b); }
  /** A flash at pos ([x,y,z], world). col: its colour (any scale: only the hue is taken); o: { power (about 1), life (s), reach (m) } */
  flash(pos, col, o = {}) {
    // as bright as the place: under the eclipse the eye is wide open, and the same flash would burn the picture out
    const lum = (u) => (u && u.value ? 0.3 * (u.value.r ?? u.value.x) + 0.59 * (u.value.g ?? u.value.y) + 0.11 * (u.value.b ?? u.value.z) : 0), lvl = Math.max(0.3, Math.min(1.1, 0.2 + 0.3 * lum(this.g.uSunColor) + 0.25 * lum(this.g.uHorizon)));
    const i = this._now(this.s[0]) <= this._now(this.s[1]) ? 0 : 1, s = this.s[i], m = Math.max(col[0], col[1], col[2], 1e-3), k = this.gain * lvl * (o.power ?? 1) / m;
    s.t = 0; s.life = o.life ?? 0.14; s.r = col[0] * k; s.g = col[1] * k; s.b = col[2] * k;
    this.pl[i].set(pos[0], pos[1], pos[2], o.reach ?? 5.5); this._write(i);
  }
  _write(i) { const s = this.s[i], f = s.life > 0 ? Math.max(0, 1 - s.t / s.life) : 0, k = f * f; this.pc[i].set(s.r * k, s.g * k, s.b * k); }
  update(dt) { for (let i = 0; i < 2; i++) { const s = this.s[i]; if (s.life <= 0) continue; s.t += dt; if (s.t >= s.life) { s.life = 0; this.pc[i].set(0, 0, 0); } else this._write(i); } }
  /** Is anything lit just now (0..1 of the brightest)? */
  get level() { return Math.min(1, Math.max(this._now(this.s[0]), this._now(this.s[1])) / this.gain); }
}

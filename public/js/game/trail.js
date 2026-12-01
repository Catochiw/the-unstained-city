// The streak a blade leaves in the air: a ribbon drawn through the last few places the edge has been.
//
// It is a thin white-hot line where the POINT ran, with a little glow of the blade's colour close behind it; it fades
// with age, and it is only there while the blade is really moving (a blade that drifts leaves nothing). The pilgrim's
// is thin, quick and pale; a foe's is broader, warmer and hangs a moment longer.
//
// A foe's is seen from where the blow is aimed. Measured on the warden's cuts: its point goes at 10–30 m/s, starts
// some four metres off and ends BEHIND the eye, outside the view for the last third of the blow. So what shows is the
// arc the point draws as the blow is let go — which is the part worth showing — and within arm's length the streak
// thins to nothing, so that steel sweeping through the pilgrim's own head never becomes a sheet across the view.
// (Laying the glow along the blade instead was tried: from the eye that is either nothing or the sheet.)
import * as THREE from 'three';

export class Trail {
  static env = null;       // the shared sky uniforms (main.js sets it once): how dark the scene is
  /** o: { color [r,g,b] (HDR), life (s a sample lasts), max (samples kept), viewmodel (the pilgrim's own: drawn in the thin slice of depth at the eye) } */
  constructor(scene, o = {}) {
    this.life = o.life ?? 0.16; this.max = o.max ?? 40; this.sub = 4; this.t = 0; this.own = !!o.viewmodel;
    this.speed = this.own ? [1.5, 7] : [3.5, 13];                 // tip speed (m/s) at which the streak begins to show / shows fully
    // samples in a ring: inner end, tip, time, how fast the tip was going (0..1), and whether the streak was cut after it
    this.sa = new Float32Array(this.max * 3); this.sb = new Float32Array(this.max * 3); this.st = new Float32Array(this.max); this.sk = new Float32Array(this.max); this.se = new Uint8Array(this.max); this.head = 0; this.count = 0;
    const nv = this.max * (this.sub + 1) * 2;
    this.pos = new Float32Array(nv * 3); this.att = new Float32Array(nv * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aT', new THREE.BufferAttribute(this.att, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setIndex(new THREE.BufferAttribute(new Uint16Array(this.max * this.sub * 6), 1).setUsage(THREE.DynamicDrawUsage)); geo.setDrawRange(0, 0); geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: !o.viewmodel, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      uniforms: { uCol: { value: new THREE.Vector3(...(o.color || [6, 5.4, 4.2])) }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uGain: { value: 1 }, uMood: { value: 1 }, uShape: { value: new THREE.Vector3(...(this.own ? [26, 6.0, 0.12] : [16, 7.0, 0.16])) } },   // uShape: sharpness of the hot line, of the glow behind it, the glow's weight (kept narrow: a streak, never a sheet)
      defines: o.viewmodel ? { VIEWMODEL: 1 } : {},
      vertexShader: `attribute vec3 aT; varying vec3 vT; varying float vZ; void main(){ vT = aT; vec4 mv = modelViewMatrix * vec4(position, 1.0); vZ = -mv.z; gl_Position = projectionMatrix * mv;
        #ifdef VIEWMODEL
          gl_Position.z = (-1.0 + (gl_Position.z / gl_Position.w + 1.0) * 0.1) * gl_Position.w;
        #endif
      }`,
      // vT.x: age 0 (now) … 1 (gone) · vT.y: 0 at the inner end of the glowing part, 1 at the tip · vT.z: how fast the blade was going there (0..1)
      // (every input is clamped: a value a hair below zero at the ribbon's edge made pow() return not-a-number, which the
      // bloom then smeared into a dashed black line along the streak)
      fragmentShader: `uniform vec3 uCol, uTint, uShape; uniform float uGain, uMood; varying vec3 vT; varying float vZ;
        void main(){
          float age = clamp(vT.x, 0.0, 1.0), v = clamp(vT.y, 0.0, 1.0), sp = clamp(vT.z, 0.0, 1.0), live = 1.0 - age;
          float k = sp * uGain * smoothstep(0.0, 0.04, age + 0.02), dim = uMood * uMood * uMood;   // (under a dark sky the eye has opened, and what is a breath of light at dusk would be a pale sheet: the soft part is all but put out)
          float core = pow(v, uShape.x) * live * (0.4 + 0.6 * uMood);            // the white-hot line where the point ran: it goes first
          float body = pow(v, uShape.y) * uShape.z * live * live * dim;          // the air it cut, close behind the line and thinning with age
          #ifndef VIEWMODEL
            k *= smoothstep(0.35, 1.1, vZ);     // a foe's streak that sweeps through the eye itself would wash over the whole view: within arm's length it thins out
          #endif
          vec3 c = uCol * uTint * (body + core * 0.5) + vec3(1.0, 0.96, 0.9) * (core * 2.2);
          if ((core + body) * k < 0.002) discard;
          gl_FragColor = vec4(c * k, 1.0); }` });
    this.mesh = new THREE.Mesh(geo, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; this.mesh.matrixAutoUpdate = false; scene.add(this.mesh);
    this._a = new Float32Array(3); this._b = new Float32Array(3);
  }
  /** Tint the streak (an element on the blade): [r, g, b] about 1, or null for none. */
  tint(c) { const u = this.mat.uniforms.uTint.value; if (c) u.set(c[0], c[1], c[2]); else u.set(1, 1, 1); }
  _i(k) { return (this.head - this.count + k + this.max * 2) % this.max; }     // index of the k-th oldest sample
  /** Add where the blade is now: a = inner end of the glowing part, b = the tip (world [x,y,z] or Vector3). */
  push(a, b) {
    const i = this.head, ax = a.x ?? a[0], ay = a.y ?? a[1], az = a.z ?? a[2], bx = b.x ?? b[0], by = b.y ?? b[1], bz = b.z ?? b[2];
    let k = 0;
    if (this.count) { const j = (i - 1 + this.max) % this.max, dt = this.t - this.st[j]; if (!this.se[j] && dt > 1e-4) { const sp = Math.hypot(bx - this.sb[j * 3], by - this.sb[j * 3 + 1], bz - this.sb[j * 3 + 2]) / dt, u = (sp - this.speed[0]) / (this.speed[1] - this.speed[0]); k = u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u); if (this.sk[j] === 0 && this.count === 1) this.sk[j] = k; } }
    this.sa[i * 3] = ax; this.sa[i * 3 + 1] = ay; this.sa[i * 3 + 2] = az; this.sb[i * 3] = bx; this.sb[i * 3 + 1] = by; this.sb[i * 3 + 2] = bz; this.st[i] = this.t; this.sk[i] = k; this.se[i] = 0;
    this.head = (i + 1) % this.max; if (this.count < this.max) this.count++;
  }
  /** The blade stopped cutting: what comes next is a new streak. */
  cut() { if (this.count) this.se[(this.head - 1 + this.max) % this.max] = 1; }
  clear() { this.count = 0; }
  update(dt) {
    this.t += dt;
    if (Trail.env) { const s = Trail.env.uSunColor.value; this.mat.uniforms.uMood.value = Math.max(0.55, Math.min(1, 0.5 + 0.19 * (0.3 * s.r + 0.59 * s.g + 0.11 * s.b))); }
    while (this.count && this.t - this.st[this._i(0)] > this.life) this.count--;
    const geo = this.mesh.geometry, n = this.count; if (n < 2) { geo.setDrawRange(0, 0); return; }
    // smooth the path between samples (a swing is only a handful of frames long)
    const cr = (p0, p1, p2, p3, u) => { const u2 = u * u, u3 = u2 * u; return 0.5 * ((2 * p1) + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 + (-p0 + 3 * p1 - 3 * p2 + p3) * u3); };
    const P = this.pos, A = this.att, idx = geo.index.array, sa = this.sa, sb = this.sb, sub = this.sub; let nv = 0, ii = 0;
    for (let s = 0; s < n - 1; s++) {
      const i1 = this._i(s), i2 = this._i(s + 1); if (this.se[i1]) continue;
      const i0 = s > 0 && !this.se[this._i(s - 1)] ? this._i(s - 1) : i1, i3 = s + 2 < n && !this.se[i2] ? this._i(s + 2) : i2, first = nv;
      for (let k = 0; k <= sub; k++) {
        const u = k / sub, o = nv * 6, q = nv * 6, age = Math.min(1, (this.t - (this.st[i1] + (this.st[i2] - this.st[i1]) * u)) / this.life), sp = this.sk[i1] + (this.sk[i2] - this.sk[i1]) * u;
        for (let c = 0; c < 3; c++) { P[o + c] = cr(sa[i0 * 3 + c], sa[i1 * 3 + c], sa[i2 * 3 + c], sa[i3 * 3 + c], u); P[o + 3 + c] = cr(sb[i0 * 3 + c], sb[i1 * 3 + c], sb[i2 * 3 + c], sb[i3 * 3 + c], u); }
        A[q] = age; A[q + 1] = 0; A[q + 2] = sp; A[q + 3] = age; A[q + 4] = 1; A[q + 5] = sp; nv++;
      }
      for (let k = 0; k < sub; k++) { const v = (first + k) * 2; idx[ii++] = v; idx[ii++] = v + 1; idx[ii++] = v + 2; idx[ii++] = v + 1; idx[ii++] = v + 3; idx[ii++] = v + 2; }
    }
    geo.attributes.position.needsUpdate = true; geo.attributes.aT.needsUpdate = true; geo.index.needsUpdate = true; geo.setDrawRange(0, ii);
  }
  /** Have the ribbon drawn once (far under the ground), so that the first real swing does not wait on the driver. */
  warm() { const t = this.t; for (let i = 0; i < 3; i++) { this.t = t + i * 0.01; this.push([i * 0.3, -4000, 0], [i * 0.3, -3999, 0.4 * i]); } this.t = t + 0.03; for (let k = 0; k < this.count; k++) this.sk[this._i(k)] = 1; this.update(0); this.t = t; }
  /** (kept for callers that looked at the samples) */
  get samples() { return { length: this.count }; }
}

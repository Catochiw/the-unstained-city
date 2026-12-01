// Light thrown off by a fight: sparks that streak, cool and bounce; embers that drift; dust where a blade bites the
// paving; short flashes where steel meets, rings that open and fade, the mark of a cut.
//
// Everything small is ONE instanced draw of stretched quads. A spark is drawn along its own flight (the faster, the
// longer), starts white-hot and cools through orange to a dull red, falls, and skips off the ground. Sparks and embers
// are added to the picture (they feed the bloom); dust is laid over it. Sizes are in metres, but nothing is ever drawn
// thinner than a pixel, so a spark across the bridge is still a spark.
import * as THREE from 'three';

const SPARK = 0, EMBER = 1, DUST = 2;

export class Sparks {
  constructor(scene, n = 1400) {
    this.n = n; this.next = 0; this.alive = 0; this.time = 0;
    this.lights = null;      // an ImpactLights (fightfx.js): every burst of light also lights what is near it
    this.env = null;         // the shared sky uniforms: how brightly dust is lit
    this.groundFn = null;    // (x, z, yHint) → height of the ground, for sparks to skip off (a burst may also say o.ground)
    // the simulation
    this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.c = new Float32Array(n * 4); this.life = new Float32Array(n); this.max = new Float32Array(n);
    this.g = new Float32Array(n); this.drag = new Float32Array(n); this.gy = new Float32Array(n).fill(-1e9); this.seed = new Float32Array(n); this.kind = new Uint8Array(n); this.hits = new Uint8Array(n);
    // what is drawn: the live ones, packed together
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); geo.setIndex([0, 1, 2, 0, 2, 3]);
    const inst = (name, size) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * size), size).setUsage(THREE.DynamicDrawUsage); geo.setAttribute(name, a); return a; };
    this.aPos = inst('iPos', 3); this.aVel = inst('iVel', 3); this.aCol = inst('iCol', 4); this.aLife = inst('iLife', 3);
    geo.instanceCount = 0; geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uPxAng: { value: 0.001 }, uTime: { value: 0 }, uDust: { value: 1 }, uHot: { value: 1 } },
      vertexShader: /* glsl */`
        attribute vec3 iPos; attribute vec3 iVel; attribute vec4 iCol; attribute vec3 iLife;   // iCol.a: size · iLife: age 0..1, kind, a number of its own
        uniform float uPxAng, uTime, uDust, uHot;      // uHot: how hard the glowing things burn (less under a dark sky, where the eye has opened and the same glow would flare into a bar)
        varying vec2 vQ; varying vec4 vC; varying float vH;
        void main() {
          float age = iLife.x, kind = iLife.y, seed = iLife.z;
          vec3 toCam = cameraPosition - iPos; float dist = max(length(toCam), 0.05); vec3 vd = toCam / dist;
          float sp = length(iVel); vec3 along = sp > 0.02 ? iVel / sp : vec3(0.0, 1.0, 0.0);
          vec3 side = cross(along, vd); float sl = length(side); side = sl > 0.06 ? side / sl : normalize(cross(vec3(0.0, 1.0, 0.0), vd) + vec3(1e-4, 0.0, 0.0));
          float w, len, al = 0.0; vec3 c;
          if (kind < 0.5) {                 // a spark: white-hot, then orange, then a dull red as it cools; drawn along its flight
            float hot = 1.0 - smoothstep(0.0, 0.28, age);
            w = iCol.a * 0.0015 * (1.0 - 0.4 * age); len = min(min(sp * 0.02, 0.2), dist * 0.06);   // a grain of hot steel: hair-thin, and its streak is short even at arm's length
            c = iCol.rgb * mix(vec3(1.0), vec3(1.0, 0.4, 0.1), smoothstep(0.1, 0.85, age)) * (0.45 + 1.2 * hot) + vec3(3.2, 3.0, 2.6) * hot * hot;
            c *= (1.0 - smoothstep(0.72, 1.0, age)) * uHot;
          } else if (kind < 1.5) {          // an ember: slow, carried up, guttering out
            w = iCol.a * 0.0026 * (1.0 - 0.5 * age); len = min(sp * 0.02, 0.04);
            float fl = 0.5 + 0.5 * sin(uTime * (15.0 + seed * 21.0) + seed * 40.0);
            c = iCol.rgb * mix(vec3(1.0, 0.72, 0.4), vec3(0.85, 0.16, 0.03), age) * (0.35 + 0.65 * fl) * (1.0 - smoothstep(0.55, 1.0, age)) * smoothstep(0.0, 0.07, age) * uHot;
          } else {                           // dust: a soft puff that swells and thins
            w = iCol.a * 0.075 * (0.55 + 2.8 * sqrt(age)); len = 0.0;
            c = iCol.rgb * uDust; al = 0.3 * (1.0 - age) * (1.0 - age) * smoothstep(0.0, 0.05, age);
          }
          w = max(w, dist * uPxAng * 0.85);                                      // never thinner than a pixel
          if (kind < 0.5) w = min(w, dist * uPxAng * 1.5);                       // and a spark never wider than three, however close it flies: a hair of light, not a bar
          vec3 p = iPos + side * (position.x * w) + along * (position.y * w - (0.5 - 0.5 * position.y) * len);
          vQ = position.xy; vC = vec4(c, al); vH = 1.0 + len / (2.0 * w);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */`
        varying vec2 vQ; varying vec4 vC; varying float vH;
        void main() {
          float d = length(vec2(vQ.x, max(abs(vQ.y * vH) - (vH - 1.0), 0.0)));   // distance from the streak's spine, 1 at its rim
          if (d >= 1.0) discard;
          float e = (1.0 - d) * (1.0 - d);
          if (vC.a > 0.0) { float a = vC.a * e; gl_FragColor = vec4(vC.rgb * a, a); return; }        // dust is laid over the picture
          e *= mix(0.22, 1.0, smoothstep(-1.0, 0.45, vQ.y));                    // the head burns brighter than the tail
          gl_FragColor = vec4(vC.rgb * e, 0.0);                                  // sparks and embers are added to it
        }` });
    this.mesh = new THREE.Mesh(geo, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.mesh.matrixAutoUpdate = false;
    this.mesh.onBeforeRender = (renderer, sc, camera) => { const rt = renderer.getRenderTarget(), h = rt ? rt.height : renderer.domElement.height; this.mat.uniforms.uPxAng.value = 2 * Math.tan((camera.fov || 60) * Math.PI / 360) / Math.max(1, h); };
    scene.add(this.mesh);
    // flashes: a few camera-facing quads
    this.fl = [];
    const fg = new THREE.PlaneGeometry(1, 1);
    for (let i = 0; i < 20; i++) {
      const m = new THREE.Mesh(fg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
        uniforms: { uCol: { value: new THREE.Vector3(1, 1, 1) }, uA: { value: 0 }, uKind: { value: 0 }, uU: { value: 0 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform vec3 uCol; uniform float uA, uKind, uU; varying vec2 vUv;
          void main(){ float r = length(vUv), e;
            if (uKind < 0.5) e = pow(max(0.0, 1.0 - r), 2.6);                                                            // soft burst
            else if (uKind < 1.5) { float s = max(pow(max(0.0, 1.0 - abs(vUv.x) * 9.0), 2.0) * (1.0 - abs(vUv.y)), pow(max(0.0, 1.0 - abs(vUv.y) * 9.0), 2.0) * (1.0 - abs(vUv.x))); e = s * 1.4 + pow(max(0.0, 1.0 - r * 2.2), 2.0); }   // four-pointed glint
            else if (uKind < 2.5) { float w = 0.03 + 0.1 * (1.0 - uU); e = smoothstep(w, 0.0, abs(r - 0.86)) * step(r, 1.0); }           // ring: a thin band that thins as it opens
            else {                                                                                                         // slash: a thin bowed streak drawn across in an instant; scar: the cut it leaves, cooling
              float x = vUv.x, t2 = (1.0 - x * x), d = vUv.y - 0.16 * t2 + 0.08, scar = step(3.5, uKind);
              float w = (0.012 + 0.075 * t2 * t2) * mix(1.0, 0.4, scar);
              float core = pow(max(0.0, 1.0 - abs(d) / w), 1.6), halo = pow(max(0.0, 1.0 - abs(d) / (w * 3.5)), 2.0) * 0.35;
              float front = -1.15 + 2.6 * min(1.0, uU / 0.28);
              e = (core + halo * (1.0 - scar)) * t2 * mix(1.0 - smoothstep(front - 0.3, front, x), 1.0, scar);
            }
            e *= uA; if (e < 0.003) discard; gl_FragColor = vec4(uCol * e, e); }` }));
      m.visible = false; m.frustumCulled = false; m.renderOrder = 7; scene.add(m); this.fl.push({ m, t: 0, life: 0, s0: 1, s1: 1, follow: null, a: 1, hold: 0, rot: 0 });
    }
    this.fi = 0; this.cam = null;
  }
  _put(kind, px, py, pz, vx, vy, vz, col, b, size, life, grav, drag, gy) {
    const i = this.next; this.next = (this.next + 1) % this.n;
    this.p[i * 3] = px; this.p[i * 3 + 1] = py; this.p[i * 3 + 2] = pz; this.v[i * 3] = vx; this.v[i * 3 + 1] = vy; this.v[i * 3 + 2] = vz;
    this.c[i * 4] = col[0] * b; this.c[i * 4 + 1] = col[1] * b; this.c[i * 4 + 2] = col[2] * b; this.c[i * 4 + 3] = size;
    this.life[i] = this.max[i] = life; this.g[i] = grav; this.drag[i] = drag; this.gy[i] = gy; this.kind[i] = kind; this.hits[i] = 0; this.seed[i] = Math.random();
  }
  /**
   * pos: Vector3 | [x,y,z]; dir: bias [x,y,z]; col: [r,g,b] (HDR);
   * o: { speed, spread (0..1), life, size, gravity, ground (height sparks skip off), kind ('spark' | 'ember' | 'dust'; a dim colour is taken for dust),
   *      embers (how many slow embers per spark of a large burst; 0 for none) }
   */
  burst(pos, dir, count, col = [9, 5, 1.6], o = {}) {
    const px = pos.x ?? pos[0], py = pos.y ?? pos[1], pz = pos.z ?? pos[2], sp = o.speed ?? 5, sr = o.spread ?? 0.8, lf = o.life ?? 0.45, sz = o.size ?? 1;
    const kind = o.kind === 'ember' ? EMBER : o.kind === 'dust' || (!o.kind && Math.max(col[0], col[1], col[2]) < 2.5) ? DUST : SPARK;
    const gy = o.ground ?? (this.groundFn ? this.groundFn(px, pz, py) : -1e9), R = Math.random;
    const n = kind === DUST ? Math.max(2, Math.round(count * 0.55)) : count;
    for (let k = 0; k < n; k++) {
      let x = R() * 2 - 1, y = R() * 2 - 1, z = R() * 2 - 1; const l = Math.hypot(x, y, z) || 1;
      if (kind === SPARK) {
        const s = sp * (0.3 + R() * R() * 1.6);
        this._put(SPARK, px, py, pz, (x / l * sr + dir[0] * (1 - sr * 0.5)) * s, (y / l * sr + dir[1] * (1 - sr * 0.5)) * s, (z / l * sr + dir[2] * (1 - sr * 0.5)) * s, col, 0.6 + R() * 0.9, sz * (0.6 + R() * 0.9), lf * (0.45 + R() * 1.25), o.gravity ?? 9, 1.6, gy);
      } else if (kind === EMBER) {
        const s = sp * (0.25 + R() * 0.75);
        this._put(EMBER, px + x * 0.05, py + y * 0.05, pz + z * 0.05, (x / l * sr + dir[0]) * s, (Math.abs(y) / l * sr + dir[1]) * s, (z / l * sr + dir[2]) * s, col, 0.5 + R() * 0.7, sz * (0.6 + R() * 0.8), lf * (0.6 + R() * 0.9), o.gravity ?? -0.7, 1.3, -1e9);
      } else {
        const s = sp * (0.25 + R() * 0.6);
        this._put(DUST, px + x * 0.06, py + Math.abs(y) * 0.04, pz + z * 0.06, (x / l * sr + dir[0] * 0.5) * s, (Math.abs(y) / l * sr * 0.6 + dir[1] * 0.5) * s, (z / l * sr + dir[2] * 0.5) * s, col, 0.75 + R() * 0.5, sz * (0.7 + R() * 0.7), lf * (1.3 + R() * 1.1), 0.5, 2.4, -1e9);
      }
    }
    // a large burst also leaves a few slow embers hanging in the air
    const ne = kind === SPARK && count >= 14 ? Math.min(12, Math.round(count * (o.embers ?? 0.12))) : 0;
    for (let k = 0; k < ne; k++) {
      const a = R() * 6.283, h = 0.3 + R() * 1.1, s = 0.4 + R() * 1.3;
      this._put(EMBER, px, py, pz, Math.cos(a) * s + dir[0] * 0.6, h + dir[1] * 0.5, Math.sin(a) * s + dir[2] * 0.6, col, 0.45 + R() * 0.5, sz * (0.7 + R() * 0.6), 0.7 + R() * 1.1, -0.5, 1.7, -1e9);
    }
  }
  /**
   * A short flash. kind: 'burst' | 'glint' | 'ring' | 'slash' | 'scar'.
   * o: { size (m), grow (final size / size), life (s), follow: () => [x,y,z], rot (rad, about the line of sight), alpha, hold (0..1 of its life at full strength),
   *      light: false to keep it from lighting what is near (a burst and a ring otherwise do) }
   */
  flash(pos, kind = 'burst', col = [8, 7, 5], o = {}) {
    const f = this.fl[this.fi]; this.fi = (this.fi + 1) % this.fl.length; const u = f.m.material.uniforms, px = pos.x ?? pos[0], py = pos.y ?? pos[1], pz = pos.z ?? pos[2];
    f.m.position.set(px, py, pz); f.t = 0; f.life = o.life ?? 0.12; f.s0 = o.size ?? 0.8; f.s1 = f.s0 * (o.grow ?? 1.6); f.follow = o.follow || null; f.a = o.alpha ?? 1; f.hold = o.hold || 0;
    u.uCol.value.set(col[0], col[1], col[2]); u.uKind.value = kind === 'glint' ? 1 : kind === 'ring' ? 2 : kind === 'slash' ? 3 : kind === 'scar' ? 4 : 0; u.uA.value = f.a; f.rot = o.rot || 0; f.m.visible = true;
    if (this.lights && o.light !== false && (kind === 'burst' || kind === 'ring') && col[0] + col[1] + col[2] > 0.5) {
      // flashes are sized by how far they are from the eye; the light they throw is not — undo that here
      const c = this.cam, d = c ? Math.hypot(px - c.position.x, py - c.position.y, pz - c.position.z) : 3, nk = Math.max(0.22, Math.min(1.2, d / 3));
      this.lights.flash([px, py, pz], col, { power: kind === 'ring' ? 1.25 : Math.max(0.4, Math.min(1.7, f.s0 / nk / 0.55)), life: Math.max(0.09, Math.min(0.26, 0.07 + f.life * 0.9)) });
    }
  }
  /**
   * Have every kind of thing this draws drawn once, unseen, so that the first real blow of a fight does not wait on the
   * driver: one spark, one ember and one puff of dust far under the ground, and every flash quad (with no strength).
   */
  warm(on) {
    this._warm = !!on;
    if (on) { for (const kind of ['spark', 'ember', 'dust']) this.burst([0, -4000, 0], [0, 1, 0], 2, [3, 3, 3], { kind, life: 0.2, ground: -1e9, embers: 0 }); this.update(0.001, this.cam); }
    for (const f of this.fl) if (!(f.t < f.life)) { f.m.visible = !!on; if (on) { f.m.material.uniforms.uA.value = 0; f.life = 0; f.t = 1; } }
  }
  update(dt, camera) {
    this.time += dt; this.cam = camera || this.cam; if (this.lights) this.lights.update(dt);
    const n = this.n, P = this.p, Vv = this.v, C = this.c, iP = this.aPos.array, iV = this.aVel.array, iC = this.aCol.array, iL = this.aLife.array; let m = 0;
    for (let i = 0; i < n; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt; if (this.life[i] <= 0) continue;
      const a = i * 3, k = Math.max(0, 1 - dt * this.drag[i]);
      Vv[a] *= k; Vv[a + 1] = Vv[a + 1] * k - this.g[i] * dt; Vv[a + 2] *= k;
      P[a] += Vv[a] * dt; P[a + 1] += Vv[a + 1] * dt; P[a + 2] += Vv[a + 2] * dt;
      const gy = this.gy[i] + 0.012;
      if (P[a + 1] < gy && Vv[a + 1] < 0) {                                     // it skips off the ground, losing most of its go — twice, then it is spent
        P[a + 1] = gy; Vv[a + 1] *= -(0.28 + this.seed[i] * 0.2); Vv[a] *= 0.55; Vv[a + 2] *= 0.55;
        if (++this.hits[i] > 2 || Vv[a + 1] < 0.35) { this.life[i] = Math.min(this.life[i], 0.12 * this.max[i]); Vv[a + 1] = 0; this.g[i] = 0; }
      }
      const b = m * 3, c4 = m * 4, i4 = i * 4;
      iP[b] = P[a]; iP[b + 1] = P[a + 1]; iP[b + 2] = P[a + 2]; iV[b] = Vv[a]; iV[b + 1] = Vv[a + 1]; iV[b + 2] = Vv[a + 2];
      iC[c4] = C[i4]; iC[c4 + 1] = C[i4 + 1]; iC[c4 + 2] = C[i4 + 2]; iC[c4 + 3] = C[i4 + 3];
      iL[b] = 1 - this.life[i] / this.max[i]; iL[b + 1] = this.kind[i]; iL[b + 2] = this.seed[i]; m++;
    }
    const geo = this.mesh.geometry;
    if (m > 0) for (const [at, sz] of [[this.aPos, 3], [this.aVel, 3], [this.aCol, 4], [this.aLife, 3]]) { at.clearUpdateRanges(); at.addUpdateRange(0, m * sz); at.needsUpdate = true; }
    geo.instanceCount = m; this.alive = m; this.mesh.visible = m > 0 || this._warm === true;
    const u = this.mat.uniforms; u.uTime.value = this.time;
    if (this.env) { const s = this.env.uSunColor.value, h = this.env.uHorizon.value, l = (c) => 0.3 * c.r + 0.59 * c.g + 0.11 * c.b; u.uDust.value = Math.max(0.05, Math.min(1.5, 0.22 * l(s) + 0.9 * l(h))); u.uHot.value = Math.max(0.55, Math.min(1, 0.5 + 0.19 * l(s))); }
    for (const f of this.fl) {
      if (!f.m.visible) continue; f.t += dt; const uu = f.t / f.life;
      if (uu >= 1) { f.m.visible = false; continue; }
      if (f.follow) { const q = f.follow(); f.m.position.set(q[0], q[1], q[2]); }
      const s = f.s0 + (f.s1 - f.s0) * (1 - (1 - uu) * (1 - uu)); f.m.scale.set(s, s, s); if (this.cam) { f.m.quaternion.copy(this.cam.quaternion); if (f.rot) f.m.rotateZ(f.rot); }
      const fu = f.hold ? Math.max(0, (uu - f.hold) / (1 - f.hold)) : uu; f.m.material.uniforms.uA.value = f.a * (1 - fu) * (1 - fu); f.m.material.uniforms.uU.value = uu;
    }
  }
}

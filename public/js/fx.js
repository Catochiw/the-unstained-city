// Living things: fire, sparks, candle flames, drifting leaves, birds. All animated on the GPU from a time uniform.
import * as THREE from 'three';

const quad = () => {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
};
const inst = (g, name, arr, size) => g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(arr), size));

const FLAME_VS = /* glsl */`
attribute vec4 aPos;   // xyz + size
attribute vec2 aSeed;  // seed, kind (0 fire, 1 candle, 2 lamp glow)
uniform float uTime;
varying vec2 vUv; varying vec2 vSeed;
void main() {
  vUv = vec2(position.x, position.y); vSeed = aSeed;
  vec3 c = aPos.xyz; float s = aPos.w;
  vec3 toCam = cameraPosition - c; toCam.y = 0.0; toCam = normalize(toCam);
  vec3 right = vec3(toCam.z, 0.0, -toCam.x);
  float w = aSeed.y < 0.5 ? 0.62 : (aSeed.y < 1.5 ? 0.42 : 1.0), h = aSeed.y > 1.5 ? 2.0 : 1.0;
  vec3 p = c + right * position.x * s * w + vec3(0.0, (position.y * h - (aSeed.y > 1.5 ? 1.0 : 0.06)) * s, 0.0) + toCam * s * 0.05;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const FLAME_FS = /* glsl */`
precision highp float;
uniform sampler2D tNoise; uniform float uTime, uGain;
varying vec2 vUv; varying vec2 vSeed;
void main() {
  float t = uTime, sd = vSeed.x;
  vec3 col; float a;
  if (vSeed.y > 1.5) {            // soft glow
    float d = length(vec2(vUv.x, vUv.y * 2.0 - 1.0));
    a = pow(max(1.0 - d, 0.0), 2.6) * (0.85 + 0.15 * sin(t * 7.0 + sd * 9.0));
    col = vec3(1.0, 0.55, 0.2) * a * 1.6;
  } else {
    bool candle = vSeed.y > 0.5;
    float y = vUv.y, sp = candle ? 0.9 : 1.9, fq = candle ? 0.6 : 1.0;
    float n1 = texture2D(tNoise, vec2(vUv.x * 0.22 * fq + sd * 0.37, y * 0.34 * fq - t * 0.33 * sp + sd)).r;
    float n2 = texture2D(tNoise, vec2(vUv.x * 0.55 * fq - sd * 0.21, y * 0.8 * fq - t * 0.61 * sp)).g;
    float wob = (n1 - 0.5) * (candle ? 0.18 : 0.62) * y + (n2 - 0.5) * (candle ? 0.06 : 0.3) * y;
    float x = vUv.x + wob;
    float width = (candle ? 0.5 : 0.8) * pow(1.0 - y, candle ? 0.75 : 0.6) * smoothstep(0.0, 0.12, y + 0.02) * (0.82 + 0.3 * n1);
    float body = smoothstep(width, width * 0.25, abs(x));
    float lick = smoothstep(0.42, 0.62, n1 * 0.6 + n2 * 0.55 - y * 0.42 + 0.12);
    a = body * (candle ? 1.0 : mix(lick, 1.0, smoothstep(0.55, 0.0, y)));
    float core = smoothstep(width * 0.9, 0.0, abs(x)) * (1.0 - y);
    col = mix(vec3(1.0, 0.24, 0.03), vec3(1.0, 0.62, 0.16), smoothstep(0.1, 0.7, core));
    col = mix(col, vec3(1.0, 0.9, 0.62), smoothstep(0.55, 1.0, core));
    col *= a * (candle ? 7.0 : 9.0) * (0.85 + 0.3 * n2);
  }
  if (a < 0.003) discard;
  gl_FragColor = vec4(col * uGain, 1.0);
}`;

const SPARK_VS = /* glsl */`
attribute vec4 aPos; attribute float aSeed;
uniform float uTime;
varying float vA;
void main() {
  float life = fract(uTime * (0.22 + 0.2 * fract(aSeed * 7.3)) + aSeed);
  float h = life * (1.4 + 2.2 * fract(aSeed * 3.1)) * aPos.w;
  float ang = aSeed * 40.0 + uTime * (0.6 + fract(aSeed * 5.0));
  vec3 c = aPos.xyz + vec3(sin(ang) * (0.08 + life * 0.45) * aPos.w, h, cos(ang * 1.3) * (0.08 + life * 0.45) * aPos.w);
  vA = (1.0 - life) * smoothstep(0.0, 0.08, life);
  vec4 mv = viewMatrix * vec4(c, 1.0);
  mv.xy += (position.xy - vec2(0.0, 0.5)) * 0.022 * (0.6 + fract(aSeed * 11.0));
  gl_Position = projectionMatrix * mv;
}`;
const SPARK_FS = /* glsl */`precision highp float; uniform float uGain; varying float vA; void main() { gl_FragColor = vec4(vec3(1.0, 0.5, 0.14) * vA * 7.0 * uGain, 1.0); }`;

const LEAF_VS = /* glsl */`
attribute vec4 aPos; attribute vec2 aSeed;   // origin xyz + fall height, seed + tint
uniform float uTime;
varying vec2 vUv; varying float vTint; varying float vFade;
void main() {
  float sd = aSeed.x, life = fract(uTime * (0.035 + 0.03 * fract(sd * 3.7)) + sd);
  float y = aPos.y - life * aPos.w;
  float sway = uTime * (0.7 + fract(sd * 9.1)) + sd * 30.0;
  vec3 c = vec3(aPos.x + sin(sway) * 0.9 + life * 5.0 * (fract(sd * 2.3) - 0.2), y, aPos.z + cos(sway * 0.8) * 0.9 - life * 3.0 * fract(sd * 4.9));
  float a = sway * 2.3, b = sway * 1.7;
  vec3 ax = vec3(cos(a), sin(a) * 0.6, sin(a) * 0.8), ay = normalize(cross(vec3(sin(b), cos(b), 0.3), ax));
  vec3 p = c + (ax * position.x + ay * (position.y - 0.5)) * 0.11;
  vUv = vec2(position.x * 0.5 + 0.5, position.y); vTint = aSeed.y; vFade = smoothstep(0.0, 0.05, life) * (1.0 - smoothstep(0.93, 1.0, life));
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const LEAF_FS = /* glsl */`
precision highp float; uniform sampler2D tLeaf; uniform vec3 uLight;
varying vec2 vUv; varying float vTint; varying float vFade;
void main() {
  vec4 t = texture2D(tLeaf, vec2(0.5 + vUv.x * 0.5, vUv.y * 0.5));   // the single-leaf cell of the atlas
  if (t.a * vFade < 0.4) discard;
  vec3 gold = vec3(0.78, 0.47, 0.06), rust = vec3(0.5, 0.14, 0.03);
  vec3 c = mix(gold, rust, vTint) * (0.45 + 1.3 * dot(t.rgb, vec3(0.3, 0.6, 0.1)));
  gl_FragColor = vec4(c * uLight, 1.0);
}`;

const BIRD_VS = /* glsl */`
attribute vec4 aOrbit;  // centre x, y, z, radius
attribute vec3 aSeed;   // phase, speed, size
uniform float uTime;
varying float vShade;
void main() {
  float ph = aSeed.x + uTime * aSeed.y;
  vec3 c = aOrbit.xyz + vec3(cos(ph) * aOrbit.w, sin(ph * 2.3 + aSeed.x) * 3.0, sin(ph) * aOrbit.w * 0.8);
  vec3 fw = normalize(vec3(-sin(ph), 0.0, cos(ph) * 0.8)) * sign(aSeed.y), rt = vec3(fw.z, 0.0, -fw.x);
  float glide = smoothstep(0.2, 0.8, sin(uTime * 0.35 + aSeed.x * 3.0) * 0.5 + 0.5);
  float flap = sin(uTime * 7.5 + aSeed.x * 10.0) * mix(0.75, 0.12, glide);
  float span = abs(position.x);
  vec3 p = c + (rt * position.x * (1.0 - 0.25 * flap * flap) + fw * position.z + vec3(0.0, span * flap + position.y, 0.0)) * aSeed.z;
  vShade = 0.5 + 0.5 * position.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const BIRD_FS = /* glsl */`precision highp float; uniform vec3 uCol; varying float vShade; void main() { gl_FragColor = vec4(uCol, 1.0); }`;

export class FX {
  constructor(scene, anchors, noise, leafTex, atmos) {
    this.time = { value: 0 }; this.gain = { value: 1 };
    const add = THREE.AdditiveBlending;
    // flames
    const fp = [], fs = [], sp = [], ss = [];
    let k = 0;
    for (const a of anchors) {
      const s = a.s || 1, sd = (k++ * 0.618) % 1;
      if (a.type === 'fire') {
        const h = 0.55 + 0.75 * s;
        for (let i = 0; i < 3; i++) { fp.push(a.p[0] + (i - 1) * 0.07 * s, a.p[1] - 0.04, a.p[2] + (i === 1 ? 0.04 : -0.03) * s, h * (i === 1 ? 1 : 0.72)); fs.push(sd + i * 0.31, 0); }
        fp.push(a.p[0], a.p[1] + h * 0.35, a.p[2], h * 1.7); fs.push(sd, 2);
        for (let i = 0; i < 14; i++) { sp.push(a.p[0], a.p[1] + 0.2 * s, a.p[2], s); ss.push((sd + i * 0.0719) % 1); }
      } else if (a.type === 'candle') { fp.push(a.p[0], a.p[1], a.p[2], 0.085); fs.push(sd, 1); fp.push(a.p[0], a.p[1] + 0.03, a.p[2], 0.16); fs.push(sd, 2); }
      else if (a.type === 'lamp') { fp.push(a.p[0], a.p[1], a.p[2], 0.4); fs.push(sd, 2); fp.push(a.p[0], a.p[1] - 0.05, a.p[2], 0.1); fs.push(sd, 1); }
    }
    const mk = (g, vs, fsrc, u, o = {}) => { const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fsrc, uniforms: { uTime: this.time, uGain: this.gain, ...u }, depthWrite: false, transparent: true, blending: add, side: THREE.DoubleSide, ...o })); m.frustumCulled = false; m.renderOrder = 10; scene.add(m); return m; };
    if (fp.length) { const g = quad(); inst(g, 'aPos', fp, 4); inst(g, 'aSeed', fs, 2); mk(g, FLAME_VS, FLAME_FS, { tNoise: noise }); }
    if (sp.length) { const g = quad(); inst(g, 'aPos', sp, 4); inst(g, 'aSeed', ss, 1); mk(g, SPARK_VS, SPARK_FS, {}); }
    // leaves drifting down from the oak
    const can = anchors.find((a) => a.type === 'canopy');
    if (can) {
      const lp = [], ls = [];
      for (let i = 0; i < 70; i++) { const a = i * 2.399, r = Math.sqrt((i + 0.5) / 70) * 8.5; lp.push(can.p[0] + Math.cos(a) * r, can.p[1] + 1.5 + (i % 5) * 0.4, can.p[2] + Math.sin(a) * r, can.p[1] + 1.2 + (i % 5) * 0.4); ls.push((i * 0.6180339) % 1, (i * 0.37) % 1); }
      const g = quad(); inst(g, 'aPos', lp, 4); inst(g, 'aSeed', ls, 2);
      this.leafLight = { value: new THREE.Vector3(1.2, 1.0, 0.8) };
      mk(g, LEAF_VS, LEAF_FS, { tLeaf: leafTex, uLight: this.leafLight }, { blending: THREE.NormalBlending, transparent: false, depthWrite: true });
    }
    // birds wheeling round the towers
    const bg = new THREE.InstancedBufferGeometry();
    bg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0.5, 0, 0, -0.35, -1, 0, -0.1, 0, 0, 0.5, 1, 0, -0.1, 0, 0, -0.35, 0, 0.02, 0.5, 0, -0.06, 0, 0, 0.02, -0.5]), 3));
    const bo = [], bs = [], flocks = [[-38, 62, -48, 26, 7], [-6, 44, 62, 18, 5], [-62, 30, 6, 34, 6]];
    for (const [x, y, z, r, n] of flocks) for (let i = 0; i < n; i++) { bo.push(x + (i % 3) * 3, y + (i * 1.7) % 9, z + (i % 2) * 4, r * (0.6 + 0.5 * ((i * 0.37) % 1))); bs.push(i * 1.3, (0.16 + 0.07 * ((i * 0.53) % 1)) * (i % 4 === 0 ? -1 : 1), 0.55 + 0.25 * ((i * 0.71) % 1)); }
    inst(bg, 'aOrbit', bo, 4); inst(bg, 'aSeed', bs, 3);
    const birds = new THREE.Mesh(bg, new THREE.ShaderMaterial({ vertexShader: BIRD_VS, fragmentShader: BIRD_FS, uniforms: { uTime: this.time, uCol: { value: new THREE.Vector3(0.035, 0.035, 0.04) } }, side: THREE.DoubleSide }));
    birds.frustumCulled = false; scene.add(birds);
  }
  update(t) { this.time.value = t; }
}

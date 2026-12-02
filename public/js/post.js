// Post chain: ambient occlusion, aerial perspective + sun shafts, bloom, eye adaptation, filmic grade.
import * as THREE from 'three';
import { SKY_GLSL, skyUniforms } from './sky.js';

const VS = /* glsl */`out vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const DEPTH = /* glsl */`
uniform sampler2D tDepth; uniform vec2 uNearFar; uniform vec2 uTan; uniform mat4 uCamWorld;
float viewZ(vec2 uv) { float d = texture(tDepth, uv).r; return uNearFar.x * uNearFar.y / (uNearFar.y - d * (uNearFar.y - uNearFar.x)); }
vec3 viewPos(vec2 uv, float z) { return vec3((uv * 2.0 - 1.0) * uTan * z, -z); }
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
`;

const AO_FS = /* glsl */`
precision highp float; in vec2 vUv; uniform vec2 uPx; uniform float uRadius, uStrength;
${DEPTH}
void main() {
  float z = viewZ(vUv);
  if (z > 260.0) { gl_FragColor = vec4(1.0); return; }
  vec3 P = viewPos(vUv, z);
  vec3 l = viewPos(vUv - vec2(uPx.x, 0.0), viewZ(vUv - vec2(uPx.x, 0.0))), r = viewPos(vUv + vec2(uPx.x, 0.0), viewZ(vUv + vec2(uPx.x, 0.0)));
  vec3 d = viewPos(vUv - vec2(0.0, uPx.y), viewZ(vUv - vec2(0.0, uPx.y))), u = viewPos(vUv + vec2(0.0, uPx.y), viewZ(vUv + vec2(0.0, uPx.y)));
  vec3 dx = abs(l.z - P.z) < abs(r.z - P.z) ? P - l : r - P, dy = abs(d.z - P.z) < abs(u.z - P.z) ? P - d : u - P;
  vec3 N = normalize(cross(dx, dy));
  float rad = uRadius * mix(1.0, 2.2, smoothstep(8.0, 60.0, z));
  float ruv = rad / (z * uTan.y * 2.0);
  float a0 = ign(gl_FragCoord.xy) * 6.2831853, occ = 0.0;
  for (int i = 0; i < 12; i++) {
    float t = (float(i) + 0.5) / 12.0, a = a0 + float(i) * 2.3999632;
    vec2 suv = vUv + vec2(cos(a), sin(a)) * sqrt(t) * ruv * vec2(uTan.y / uTan.x, 1.0);
    vec3 Q = viewPos(suv, viewZ(suv)), v = Q - P;
    float d2 = dot(v, v), f = max(1.0 - d2 / (rad * rad), 0.0);
    occ += max(dot(v, N) - 0.012 * z - 0.01, 0.0) / (d2 + 0.004) * f * f * f;
  }
  float ao = clamp(1.0 - occ * uStrength * rad * 0.42 / 12.0 * 2.0, 0.0, 1.0);
  gl_FragColor = vec4(ao, z, 0.0, 1.0);
}`;

const BLUR4_FS = /* glsl */`
precision highp float; in vec2 vUv; uniform sampler2D tIn; uniform vec2 uDir;
void main() {
  vec4 c = texture(tIn, vUv); vec3 sum = c.rgb * 0.227; float w = 0.227;
  float k[4] = float[4](0.194, 0.121, 0.054, 0.016);
  for (int i = 1; i <= 4; i++) for (int s = -1; s <= 1; s += 2) {
    vec4 q = texture(tIn, vUv + uDir * float(i * s));
    float wt = k[i - 1] * max(0.0, 1.0 - abs(q.a - c.a) / (0.04 * c.a + 0.05));
    sum += q.rgb * wt; w += wt;
  }
  gl_FragColor = vec4(sum / w, c.a);
}`;
const BLUR_FS = /* glsl */`
precision highp float; in vec2 vUv; uniform sampler2D tIn; uniform vec2 uDir;
void main() {
  vec2 c = texture(tIn, vUv).rg; float sum = c.r * 0.227, w = 0.227;
  float k[4] = float[4](0.194, 0.121, 0.054, 0.016);
  for (int i = 1; i <= 4; i++) for (int s = -1; s <= 1; s += 2) {
    vec2 q = texture(tIn, vUv + uDir * float(i * s)).rg;
    float wt = k[i - 1] * max(0.0, 1.0 - abs(q.g - c.g) / (0.04 * c.g + 0.05));
    sum += q.r * wt; w += wt;
  }
  gl_FragColor = vec4(sum / w, c.g, 0.0, 1.0);
}`;

const VOL_FS = /* glsl */`
precision highp float; in vec2 vUv;
uniform highp sampler2DShadow uShF; uniform mat4 uShFM; uniform vec3 uSunDirV; uniform vec3 uCam; uniform vec4 uFog; uniform float uFrame;
uniform sampler2D uGlassC; uniform sampler2D uGlassD; uniform mat4 uGlassM; uniform float uGlassGain;
vec3 glassTint(vec3 wp) {
  vec3 g = (uGlassM * vec4(wp, 1.0)).xyz;
  if (g.x <= 0.0 || g.x >= 1.0 || g.y <= 0.0 || g.y >= 1.0 || g.z >= 1.0) return vec3(1.0);
  return g.z > texture(uGlassD, g.xy).r + 0.0012 ? texture(uGlassC, g.xy).rgb * 2.0 * uGlassGain : vec3(1.0);
}
${DEPTH}
float dens(vec3 p) { return uFog.x * exp(-max(p.y - uFog.y, 0.0) / uFog.z) + uFog.w; }
void main() {
  float z = viewZ(vUv);
  vec3 vp = viewPos(vUv, 1.0);
  vec3 rd = normalize((uCamWorld * vec4(vp, 0.0)).xyz);
  float len = min(z * length(vp), 170.0);
  const int N = 22;
  float dt = len / float(N), j = fract(ign(gl_FragCoord.xy) + uFrame * 0.618), T = 1.0; vec3 acc = vec3(0.0);
  for (int i = 0; i < N; i++) {
    vec3 p = uCam + rd * (float(i) + j) * dt;
    float dn = dens(p);
    vec3 c = (uShFM * vec4(p, 1.0)).xyz;
    float s = 1.0;
    if (c.x > 0.0 && c.x < 1.0 && c.y > 0.0 && c.y < 1.0 && c.z > 0.0 && c.z < 1.0) s = texture(uShF, vec3(c.xy, c.z - 0.0006));
    if (s > 0.01) acc += glassTint(p) * (s * dn * dt * T);
    T *= exp(-dn * dt);
  }
  gl_FragColor = vec4(acc, z);
}`;

const COMP_FS = /* glsl */`
precision highp float; in vec2 vUv;
uniform sampler2D tColor, tAO, tVol; uniform vec3 uCam; uniform vec4 uFog; uniform float uAO, uVol, uFogAmt, uPhase; uniform vec2 uHalfPx;
${SKY_GLSL}
${DEPTH}
// depth-aware fetch of a half-resolution buffer (value in r, its depth in g)
float fetchHalf(sampler2D t, float z) {
  float sum = 0.0, w = 0.0;
  for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) {
    vec2 q = texture(t, vUv + (vec2(float(i), float(j)) - 0.5) * uHalfPx).rg;
    float wt = 1.0 / (abs(q.g - z) / (0.02 * z + 0.02) + 0.05); sum += q.r * wt; w += wt;
  }
  return sum / w;
}
void main() {
  vec4 src = texture(tColor, vUv);
  vec3 col = src.rgb;
  float d = texture(tDepth, vUv).r, z = viewZ(vUv);
  vec3 vp = viewPos(vUv, 1.0);
  vec3 rd = normalize((uCamWorld * vec4(vp, 0.0)).xyz);
  float mu = dot(rd, uSunDir);
  if (d < 0.99999) {
    float ao = fetchHalf(tAO, z);
    col *= mix(1.0, ao, uAO * (1.0 - smoothstep(60.0, 220.0, z)));
    // aerial perspective: analytic height fog, tinted by the sky behind
    float len = z * length(vp);
    float k = rd.y / uFog.z;
    float od = uFog.x * exp(-max(uCam.y - uFog.y, 0.0) / uFog.z) * len * (abs(k * len) > 1e-3 ? (1.0 - exp(-k * len)) / (k * len) : 1.0) + uFog.w * min(len, 170.0);
    float T = exp(-od * uFogAmt);
    vec3 fogC = skyColor(normalize(vec3(rd.x, max(rd.y, 0.03), rd.z)), 0.7) * 0.92;
    col = col * T + fogC * (1.0 - T);
  }
  // sun shafts (also across the sky near silhouettes)
  float g = uPhase, ph = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5) * 0.25 + 0.35;
  { vec3 sum = vec3(0.0); float w = 0.0;
    for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) { vec4 q = texture(tVol, vUv + (vec2(float(i), float(j)) - 0.5) * uHalfPx); float wt = 1.0 / (abs(q.a - z) / (0.02 * z + 0.02) + 0.05); sum += q.rgb * wt; w += wt; }
    col += uSunColor * (sum / w) * ph * uVol; }
  gl_FragColor = vec4(col, 1.0);
}`;

const DOWN_FS = /* glsl */`
precision highp float; in vec2 vUv; uniform sampler2D tIn; uniform vec2 uPx; uniform float uThresh;
void main() {
  vec3 c = texture(tIn, vUv).rgb * 4.0;
  c += texture(tIn, vUv + uPx * vec2(1.0, 1.0)).rgb + texture(tIn, vUv + uPx * vec2(-1.0, 1.0)).rgb + texture(tIn, vUv + uPx * vec2(1.0, -1.0)).rgb + texture(tIn, vUv + uPx * vec2(-1.0, -1.0)).rgb;
  c /= 8.0;
  if (uThresh > 0.0) { float l = max(c.r, max(c.g, c.b)); c *= max(l - uThresh, 0.0) / max(l, 1e-4); c = min(c, vec3(40.0)); }
  gl_FragColor = vec4(c, 1.0);
}`;
const UP_FS = /* glsl */`
precision highp float; in vec2 vUv; uniform sampler2D tIn, tAdd; uniform vec2 uPx; uniform float uMix;
void main() {
  vec3 c = texture(tIn, vUv + uPx * vec2(2.0, 0.0)).rgb + texture(tIn, vUv + uPx * vec2(-2.0, 0.0)).rgb + texture(tIn, vUv + uPx * vec2(0.0, 2.0)).rgb + texture(tIn, vUv + uPx * vec2(0.0, -2.0)).rgb;
  c += (texture(tIn, vUv + uPx * vec2(1.0, 1.0)).rgb + texture(tIn, vUv + uPx * vec2(-1.0, 1.0)).rgb + texture(tIn, vUv + uPx * vec2(1.0, -1.0)).rgb + texture(tIn, vUv + uPx * vec2(-1.0, -1.0)).rgb) * 2.0;
  gl_FragColor = vec4(c / 12.0 * uMix + texture(tAdd, vUv).rgb, 1.0);
}`;
const LUM_FS = /* glsl */`
precision highp float; in vec2 vUv; uniform sampler2D tIn;
void main() { vec3 c = texture(tIn, vUv).rgb; float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); vec2 q = vUv - 0.5; gl_FragColor = vec4(log(max(l, 2e-3)), 0.0, 0.0, 1.0); }`;
const ADAPT_FS = /* glsl */`
precision highp float; in vec2 vUv; uniform sampler2D tLum, tPrev; uniform float uDt, uKey, uMin, uMax, uInit;
void main() {
  float avg = exp(textureLod(tLum, vec2(0.5), 10.0).r);
  // keep dim interiors moody and bright exteriors bright: only partly compensate
  float target = clamp(uKey / pow(avg, 0.72), uMin, uMax);
  float prev = texture(tPrev, vec2(0.5)).r;
  float sp = target < prev ? 2.2 : 1.1;
  gl_FragColor = vec4(uInit > 0.5 ? target : mix(prev, target, 1.0 - exp(-uDt * sp)), 0.0, 0.0, 1.0);
}`;
const FINAL_FS = /* glsl */`
precision highp float; in vec2 vUv; uniform sampler2D tColor, tBloom, tExp; uniform float uBloom, uTime, uFade, uGrain, uExpBias, uVig, uHurt, uPunch; uniform vec2 uRes; uniform vec3 uGrade, uShadowTint, uHighTint;
const mat3 SRGB_2020 = mat3(vec3(0.6274, 0.0691, 0.0164), vec3(0.3293, 0.9195, 0.0880), vec3(0.0433, 0.0113, 0.8956));
const mat3 R2020_SRGB = mat3(vec3(1.6605, -0.1246, -0.0182), vec3(-0.5876, 1.1329, -0.1006), vec3(-0.0728, -0.0083, 1.1187));
const mat3 INSET = mat3(vec3(0.856627153315983, 0.137318972929847, 0.11189821299995), vec3(0.0951212405381588, 0.761241990602591, 0.0767994186031903), vec3(0.0482516061458583, 0.101439036467562, 0.811302368396859));
const mat3 OUTSET = mat3(vec3(1.1271005818144368, -0.1413297634984383, -0.14132976349843826), vec3(-0.11060664309660323, 1.157823702216272, -0.11060664309660294), vec3(-0.016493938717834573, -0.016493938717834257, 1.2519364065950405));
vec3 sig(vec3 x) { vec3 x2 = x * x, x4 = x2 * x2; return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232; }
vec3 agx(vec3 c, float contrast, float sat) {
  c = INSET * (SRGB_2020 * c);
  c = clamp((log2(max(c, 1e-10)) + 12.47393) / 16.5, 0.0, 1.0);
  c = sig(c);
  // look: a little more contrast and saturation than the neutral base
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = pow(max(c, 0.0), vec3(contrast)); l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = l + (c - l) * sat;
  c = OUTSET * c;
  c = pow(max(c, 0.0), vec3(2.2));
  return clamp(R2020_SRGB * c, 0.0, 1.0);
}
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  vec2 q = vUv - 0.5; vec3 c;
  if (uPunch > 0.004) {
    // a blow that matters: for a few frames the picture is drawn toward its middle and its colours come a hair apart at
    // the edges. Each pixel starts its steps at a place of its own, so the pull is a smear and never a stack of copies.
    vec2 d = q * (uPunch * 0.03 * (0.3 + dot(q, q) * 2.6));
    float j = hash(gl_FragCoord.xy + 17.0); vec3 acc = vec3(0.0), ws = vec3(0.0);
    for (int i = 0; i < 8; i++) {
      float t = (float(i) + j) / 8.0; vec3 w = vec3(0.4 + 1.2 * t, 1.0, 1.6 - 1.2 * t);     // red from further out, blue from nearer in
      acc += texture(tColor, vUv - d * (t * 1.5)).rgb * w; ws += w;
    }
    c = acc / ws + texture(tBloom, vUv - d * 0.75).rgb * uBloom;
  } else c = texture(tColor, vUv).rgb + texture(tBloom, vUv).rgb * uBloom;
  c *= texture(tExp, vec2(0.5)).r * uExpBias;
  float vig = max(0.0, 1.0 - dot(q, q) * (uGrade.z + uVig)); c *= vig * vig;
  { float he = smoothstep(0.06, 0.46, dot(q, q)); c = mix(c, c * vec3(1.0, 0.3, 0.24) + vec3(0.22, 0.012, 0.0) * he, clamp(uHurt, 0.0, 1.0) * (0.3 + 0.7 * he)); }   // struck: the edges of sight run red
  c = agx(c, uGrade.x, uGrade.y);
  // split tone: cool the shadows, warm the lights, very gently
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c += uShadowTint * (1.0 - smoothstep(0.0, 0.35, l)) + uHighTint * smoothstep(0.45, 1.0, l);
  c = pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
  c += (hash(gl_FragCoord.xy + fract(uTime) * 91.7) - 0.5) * uGrain;
  gl_FragColor = vec4(c * uFade, 1.0);
}`;

export class Post {
  constructor(renderer, shadowUniforms) {
    this.r = renderer;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.quad = new THREE.Mesh(geo, null); this.quad.frustumCulled = false;
    this.depthU = { tDepth: { value: null }, uNearFar: { value: new THREE.Vector2() }, uTan: { value: new THREE.Vector2() }, uCamWorld: { value: new THREE.Matrix4() } };
    const mk = (fs, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false });
    this.fog = new THREE.Vector4(0.0019, -45, 38, 0.00016);   // density at base, base height, falloff height, uniform dust
    this.mAO = mk(AO_FS, { ...this.depthU, uPx: { value: new THREE.Vector2() }, uRadius: { value: 0.9 }, uStrength: { value: 1.0 } });
    this.mBlur = mk(BLUR_FS, { tIn: { value: null }, uDir: { value: new THREE.Vector2() } });
    this.mBlur4 = mk(BLUR4_FS, { tIn: { value: null }, uDir: { value: new THREE.Vector2() } });
    this.mVol = mk(VOL_FS, { ...this.depthU, uShF: shadowUniforms.uShF, uShFM: shadowUniforms.uShFM, uGlassC: shadowUniforms.uGlassC, uGlassD: shadowUniforms.uGlassD, uGlassM: shadowUniforms.uGlassM, uGlassGain: shadowUniforms.uGlassGain, uSunDirV: { value: new THREE.Vector3() }, uCam: { value: new THREE.Vector3() }, uFog: { value: this.fog }, uFrame: { value: 0 } });
    this.mComp = mk(COMP_FS, { ...this.depthU, ...skyUniforms(), tColor: { value: null }, tAO: { value: null }, tVol: { value: null }, uCam: { value: new THREE.Vector3() }, uFog: { value: this.fog }, uAO: { value: 0.85 }, uVol: { value: 0.34 }, uFogAmt: { value: 1.0 }, uPhase: { value: 0.72 }, uHalfPx: { value: new THREE.Vector2() } });
    this.mDown = mk(DOWN_FS, { tIn: { value: null }, uPx: { value: new THREE.Vector2() }, uThresh: { value: 0 } });
    this.mUp = mk(UP_FS, { tIn: { value: null }, tAdd: { value: null }, uPx: { value: new THREE.Vector2() }, uMix: { value: 1 } });
    this.mLum = mk(LUM_FS, { tIn: { value: null } });
    this.mAdapt = mk(ADAPT_FS, { tLum: { value: null }, tPrev: { value: null }, uDt: { value: 0.016 }, uKey: { value: 0.235 }, uMin: { value: 0.22 }, uMax: { value: 9.0 }, uInit: { value: 1 } });
    this.mFinal = mk(FINAL_FS, { tColor: { value: null }, tBloom: { value: null }, tExp: { value: null }, uBloom: { value: 0.055 }, uTime: { value: 0 }, uFade: { value: 1 }, uGrain: { value: 0.022 }, uExpBias: { value: 1 }, uVig: { value: 0 }, uHurt: { value: 0 }, uPunch: { value: 0 }, uRes: { value: new THREE.Vector2() }, uGrade: { value: new THREE.Vector3(1.08, 1.34, 0.38) }, uShadowTint: { value: new THREE.Vector3(-0.012, 0, 0.016) }, uHighTint: { value: new THREE.Vector3(0.012, 0.004, -0.012) } });
    const hf = { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false };
    this.rtLum = new THREE.WebGLRenderTarget(64, 64, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, format: THREE.RGBAFormat });
    this.rtExp = [new THREE.WebGLRenderTarget(1, 1, hf), new THREE.WebGLRenderTarget(1, 1, hf)];
    this.frame = 0; this.hf = hf;
    this.lite = false;    // a phone or a tablet (main.js): no multisampling, ambient occlusion every other frame, a shorter bloom — set before the first setSize
    this.aoN = 0;
    this.shafts = true;   // the sun-shaft pass: off until the shadow maps have been drawn once (main.js), since sampling them before that is an error to the driver
    this.punch = 0;       // 0…1: set it on a heavy moment (a great parry, a guard broken, the strike of wrath); it dies away by itself in about a fifth of a second
  }
  setSize(w, h) {
    this.w = w; this.h = h;
    const d = (t) => t && t.dispose();
    d(this.rtScene); d(this.rtComp); d(this.rtAO); d(this.rtAO2); d(this.rtVol); d(this.rtVol2); (this.bloom || []).forEach(d); (this.bloomUp || []).forEach(d);
    const depth = new THREE.DepthTexture(w, h); depth.type = THREE.UnsignedIntType; depth.minFilter = depth.magFilter = THREE.NearestFilter;
    this.rtScene = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: this.lite ? 0 : 4, depthTexture: depth, generateMipmaps: false });
    this.rtComp = new THREE.WebGLRenderTarget(w, h, this.hf);
    const hw = Math.ceil(w / 2), hh = Math.ceil(h / 2);
    this.rtAO = new THREE.WebGLRenderTarget(hw, hh, this.hf); this.rtAO2 = new THREE.WebGLRenderTarget(hw, hh, this.hf); this.rtVol = new THREE.WebGLRenderTarget(hw, hh, this.hf); this.rtVol2 = new THREE.WebGLRenderTarget(hw, hh, this.hf);
    this.bloom = []; this.bloomUp = [];
    let bw = hw, bh = hh;
    for (let i = 0; i < (this.lite ? 4 : 6); i++) { this.bloom.push(new THREE.WebGLRenderTarget(bw, bh, this.hf)); this.bloomUp.push(new THREE.WebGLRenderTarget(bw, bh, this.hf)); bw = Math.max(2, bw >> 1); bh = Math.max(2, bh >> 1); }
    this.depthU.tDepth.value = depth;
  }
  pass(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.quad, this.cam); }
  render(camera, dt, time, sunDir) {
    const r = this.r, U = this.depthU;
    U.uNearFar.value.set(camera.near, camera.far);
    const th = Math.tan(camera.fov * Math.PI / 360); U.uTan.value.set(th * camera.aspect, th); U.uCamWorld.value.copy(camera.matrixWorld);
    const hw = this.rtAO.width, hh = this.rtAO.height;
    // AO
    if (!this.lite || (this.aoN++ & 1) === 0) {      // (lite: every other frame, the last one's kept between)
      this.mAO.uniforms.uPx.value.set(1 / this.w, 1 / this.h); this.pass(this.mAO, this.rtAO);
      this.mBlur.uniforms.tIn.value = this.rtAO.texture; this.mBlur.uniforms.uDir.value.set(1 / hw, 0); this.pass(this.mBlur, this.rtAO2);
      this.mBlur.uniforms.tIn.value = this.rtAO2.texture; this.mBlur.uniforms.uDir.value.set(0, 1 / hh); this.pass(this.mBlur, this.rtAO);
    }
    // volumetric sun scattering
    if (this.shafts) {
      this.mVol.uniforms.uCam.value.copy(camera.position); this.mVol.uniforms.uFrame.value = this.frame++ % 64; this.pass(this.mVol, this.rtVol);
      this.mBlur4.uniforms.tIn.value = this.rtVol.texture; this.mBlur4.uniforms.uDir.value.set(1 / hw, 0); this.pass(this.mBlur4, this.rtVol2);
      this.mBlur4.uniforms.tIn.value = this.rtVol2.texture; this.mBlur4.uniforms.uDir.value.set(0, 1 / hh); this.pass(this.mBlur4, this.rtVol);
    }
    // composite
    const c = this.mComp.uniforms; c.tColor.value = this.rtScene.texture; c.tAO.value = this.rtAO.texture; c.tVol.value = this.rtVol.texture; c.uCam.value.copy(camera.position); c.uHalfPx.value.set(1 / hw, 1 / hh);
    this.pass(this.mComp, this.rtComp);
    // bloom
    let src = this.rtComp;
    for (let i = 0; i < this.bloom.length; i++) { const t = this.bloom[i]; this.mDown.uniforms.tIn.value = src.texture; this.mDown.uniforms.uPx.value.set(0.5 / t.width, 0.5 / t.height); this.mDown.uniforms.uThresh.value = i === 0 ? this.threshold ?? 1.6 : 0; this.pass(this.mDown, t); src = t; }
    let up = this.bloom[this.bloom.length - 1];
    for (let i = this.bloom.length - 2; i >= 0; i--) { const t = this.bloomUp[i]; this.mUp.uniforms.tIn.value = up.texture; this.mUp.uniforms.tAdd.value = this.bloom[i].texture; this.mUp.uniforms.uPx.value.set(0.5 / up.width, 0.5 / up.height); this.pass(this.mUp, t); up = t; }
    // exposure
    this.mLum.uniforms.tIn.value = this.rtComp.texture; this.pass(this.mLum, this.rtLum);
    const a = this.mAdapt.uniforms; a.tLum.value = this.rtLum.texture; a.tPrev.value = this.rtExp[0].texture; a.uDt.value = dt; this.pass(this.mAdapt, this.rtExp[1]); a.uInit.value = 0;
    this.rtExp.reverse();
    // final
    const f = this.mFinal.uniforms; f.tColor.value = this.rtComp.texture; f.tBloom.value = up.texture; f.tExp.value = this.rtExp[0].texture; f.uTime.value = time;
    // the pull toward the middle follows the exposure flash the fight already drives (uExpBias) unless it is set outright
    this.punch = Math.max(0, this.punch - dt * 5.5); f.uPunch.value = Math.min(1, Math.max(this.punch * this.punch * (3 - 2 * this.punch), (f.uExpBias.value - 1.14) * 1.25));
    this.pass(this.mFinal, null);
  }
}

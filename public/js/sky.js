// Atmosphere: one analytic sky function shared by the dome, surface reflections, fog and the sea.
import * as THREE from 'three';

// World lighting constants. The offline bake (gen/bake) uses the same numbers — keep them in sync via public/assets/world.json.
export const ATMOS = {
  sunDir: new THREE.Vector3(-0.80, 0.40, 0.45).normalize(),     // direction TO the sun
  sunColor: new THREE.Color(1.0, 0.72, 0.44).multiplyScalar(3.4), // radiance of a white surface facing the sun
  zenith: new THREE.Color(0.105, 0.19, 0.42),
  horizon: new THREE.Color(0.56, 0.58, 0.60),
  glow: new THREE.Color(1.0, 0.56, 0.26),                        // warm band on the sun side of the horizon
  ground: new THREE.Color(0.10, 0.13, 0.17),                     // what reflections see below the horizon
  halo: { value: 1 },                                            // strength of the glow round the sun
};

export const skyUniforms = () => ({
  uSunDir: { value: ATMOS.sunDir }, uSunColor: { value: ATMOS.sunColor }, uZenith: { value: ATMOS.zenith },
  uHorizon: { value: ATMOS.horizon }, uGlow: { value: ATMOS.glow }, uGround: { value: ATMOS.ground }, uHalo: ATMOS.halo,
});

export const SKY_GLSL = /* glsl */`
uniform vec3 uSunDir, uSunColor, uZenith, uHorizon, uGlow, uGround;
uniform float uHalo;
// Radiance of the clear sky in direction d. blur 0..1 widens the solar halo (use roughness for reflections).
vec3 skyColor(vec3 d, float blur) {
  float y = d.y;
  float h = clamp(y, 0.0, 1.0);
  float t = pow(1.0 - h, 3.2);
  vec3 col = mix(uZenith, uHorizon, t);
  vec2 dh = normalize(d.xz + vec2(1e-5)), sh = normalize(uSunDir.xz);
  float az = dot(dh, sh) * 0.5 + 0.5;
  col += uGlow * (pow(az, 3.0) * pow(1.0 - h, 6.0) * 0.85 + pow(az, 14.0) * pow(1.0 - h, 2.2) * 0.35);
  col *= mix(0.78, 1.0, az * 0.6 + 0.4 * h);                     // the anti-solar side is a little deeper
  float mu = dot(d, uSunDir);
  float g = mix(0.86, 0.45, blur);
  float mie = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5);
  col += uSunColor * mie * mix(0.012, 0.03, blur) * uHalo;
  if (y < 0.0) col = mix(col, uGround + uGlow * pow(az, 6.0) * 0.12, smoothstep(0.0, -0.22, y));
  return col;
}
`;

const DOME_FS = /* glsl */`
precision highp float;
in vec3 vDir;
uniform sampler2D tNoise;
uniform float uTime, uStars, uEclipse, uCloudLit;
${SKY_GLSL}
float starField(vec3 d) {
  vec3 p = d * 190.0, ip = floor(p), fp = fract(p) - 0.5;
  float h = fract(sin(dot(ip, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
  vec3 o = (vec3(fract(h * 13.7), fract(h * 7.3), fract(h * 3.1)) - 0.5) * 0.7;
  float r = length(fp - o);
  return step(0.972, h) * smoothstep(0.16, 0.0, r) * (0.35 + fract(h * 91.0) * 1.4) * (0.75 + 0.25 * sin(uTime * (0.8 + h * 3.0) + h * 40.0));
}
float n2(vec2 p) { return texture(tNoise, p).r; }
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * n2(p); p = p * 2.03 + vec2(0.37, 0.11); a *= 0.5; } return s; }
// one cloud sheet: returns (density, light)
vec2 sheet(vec3 d, float height, float scale, vec2 wind, float cover, float soft, vec2 stretch) {
  vec2 p = d.xz / (d.y + 0.09) * height;
  vec2 q = p * scale * stretch + wind * uTime;
  float warp = fbm(q * 0.5 + 3.1);
  float dens = fbm(q + warp * 0.35);
  float c = smoothstep(cover, cover + soft, dens);
  vec2 ls = normalize(uSunDir.xz) * 0.035 * stretch;
  float c2 = smoothstep(cover, cover + soft, fbm(q + ls + warp * 0.35));
  float light = exp(-max(c2 - 0.15, 0.0) * 2.6) ;
  return vec2(c, light);
}
void main() {
  vec3 d = normalize(vDir);
  vec3 col = skyColor(d, 0.0);
  float mu = dot(d, uSunDir), cloudMask = 1.0;
  if (uStars > 0.001 && d.y > 0.0) col += vec3(0.75, 0.85, 1.0) * starField(d) * uStars * smoothstep(0.0, 0.25, d.y) * 0.9;
  if (d.y > -0.02) {
    float fade = smoothstep(-0.02, 0.16, d.y);
    // high streaked cirrus, then broken lower cloud
    vec2 a = sheet(d, 1.0, 0.055, vec2(0.0006, 0.0002), 0.50, 0.30, vec2(0.45, 1.5));
    vec2 b = sheet(d, 1.0, 0.11, vec2(0.0012, 0.0005), 0.56, 0.16, vec2(1.0, 1.0));
    float near = mix(uCloudLit, 1.0, pow(max(mu, 0.0), 5.0));          // at night only clouds near the light catch it
    vec3 lit = (uSunColor * 0.42 + uHorizon * 0.55) * near, dark = mix(uZenith, uHorizon, 0.55) * 0.62 * mix(uCloudLit * 1.5, 1.0, near);
    float silver = pow(max(mu, 0.0), 10.0);
    vec3 ca = mix(dark * 1.25, lit, a.y) + uSunColor * silver * 0.5 * a.y;
    vec3 cb = mix(dark, lit, b.y) + uSunColor * silver * 0.9 * b.y;
    col = mix(col, ca, a.x * 0.42 * fade);
    col = mix(col, cb, b.x * 0.80 * fade);
    cloudMask = 1.0 - 0.75 * b.x * fade - 0.25 * a.x * fade;
  }
  // sun disc, or the eclipsed sun: a black disc, a burning rim, a streaming corona
  float disc = smoothstep(0.99962, 0.99985, mu);
  col += uSunColor * disc * 26.0 * (1.0 - uEclipse);
  if (uEclipse > 0.001) {
    float th = sqrt(max(2.0 * (1.0 - mu), 0.0)), r0 = 0.036;
    vec3 rt = normalize(cross(uSunDir, vec3(0.0, 1.0, 0.0))), up = cross(rt, uSunDir);
    float ang = atan(dot(d, up), dot(d, rt));
    float streak = 0.62 + 0.26 * sin(ang * 5.0 + 0.7) * sin(ang * 2.0 + 2.1) + 0.16 * sin(ang * 13.0 + 1.9) + 0.1 * sin(ang * 29.0);
    float inside = smoothstep(r0 + 0.0012, r0 - 0.0012, th);
    float rim = exp(-pow((th - r0) / 0.0042, 2.0));
    float corona = pow(r0 / max(th, r0), 2.3) * streak * (1.0 - inside) * smoothstep(0.34, 0.05, th);
    col = mix(col, col * 0.04, inside * uEclipse);
    col += uSunColor * (rim * 15.0 + corona * 1.9) * uEclipse * cloudMask;
  }
  gl_FragColor = vec4(col, 1.0);
}`;

const DOME_VS = /* glsl */`
out vec3 vDir;
uniform mat4 uInvViewProj;
void main() {
  gl_Position = vec4(position.xy, 1.0, 1.0);
  vec4 p = uInvViewProj * vec4(position.xy, 1.0, 1.0);
  vDir = p.xyz / p.w - cameraPosition;
}`;

export class Sky {
  constructor(noiseTex) {
    this.uniforms = { ...skyUniforms(), tNoise: { value: noiseTex }, uTime: { value: 0 }, uStars: { value: 0 }, uEclipse: { value: 0 }, uCloudLit: { value: 1 }, uInvViewProj: { value: new THREE.Matrix4() } };
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: DOME_VS, fragmentShader: DOME_FS, uniforms: this.uniforms, depthWrite: false, depthTest: true, depthFunc: THREE.LessEqualDepth }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = -1000;
    this._m = new THREE.Matrix4();
  }
  update(camera, time) {
    this._m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert();
    this.uniforms.uInvViewProj.value.copy(this._m); this.uniforms.uTime.value = time;
  }
}

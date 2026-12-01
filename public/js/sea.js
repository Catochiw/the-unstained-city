// The sea far below: sky reflection by Fresnel, a long glitter path under the evening sun, shadowed by the crag.
import * as THREE from 'three';
import { SKY_GLSL } from './sky.js';
import { SHADOW_GLSL } from './shadows.js';

const VS = /* glsl */`
varying vec3 vW;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const FS = /* glsl */`
precision highp float;
varying vec3 vW;
uniform sampler2D tNoise; uniform float uTime;
${SKY_GLSL}
${SHADOW_GLSL}
float hgt(vec2 p) {
  float t = uTime;
  float h = texture2D(tNoise, p * 0.0031 + vec2(t * 0.004, t * 0.0017)).r * 1.0;
  h += texture2D(tNoise, p * 0.0113 + vec2(-t * 0.009, t * 0.006)).g * 0.42;
  h += texture2D(tNoise, p * 0.037 + vec2(t * 0.021, -t * 0.013)).r * 0.16;
  h += texture2D(tNoise, p * 0.11 + vec2(-t * 0.04, t * 0.03)).g * 0.06;
  return h;
}
void main() {
  vec3 V = cameraPosition - vW; float dist = length(V); V /= dist;
  // slope from the height field; flatten with distance so the far sea does not sparkle into noise
  float e = 0.6 + dist * 0.004;
  float h0 = hgt(vW.xz), hx = hgt(vW.xz + vec2(e, 0.0)), hz = hgt(vW.xz + vec2(0.0, e));
  float amp = 7.5 / (1.0 + dist * 0.0016);
  vec3 N = normalize(vec3(-(hx - h0) * amp / e, 1.0, -(hz - h0) * amp / e));
  float NoV = max(dot(N, V), 0.02);
  float F = 0.02 + 0.98 * pow(1.0 - NoV, 5.0);
  vec3 R = reflect(-V, N); R.y = abs(R.y);
  float sh = sunShadow(vW, vec3(0.0, 1.0, 0.0), gl_FragCoord.xy);
  vec3 refl = skyColor(R, 0.25);
  // sun glitter: a rough lobe that broadens with distance
  vec3 H = normalize(uSunDir + V);
  float rough = 0.045 + min(dist * 0.00022, 0.12);
  float a2 = rough * rough, d = dot(N, H) * dot(N, H) * (a2 - 1.0) + 1.0;
  float glint = a2 / (3.14159 * d * d) * 0.045;
  vec3 deep = vec3(0.010, 0.036, 0.055), shallow = vec3(0.03, 0.10, 0.11);
  vec3 body = mix(deep, shallow, pow(1.0 - NoV, 2.0) * 0.6 + h0 * 0.12) * (0.35 + 0.65 * sh) * (0.6 + uSunColor.g * 0.18);
  vec3 col = body * (1.0 - F) + refl * F * mix(0.72, 1.0, sh) + uSunColor * min(glint, 24.0) * sh * F * 6.0;
  gl_FragColor = vec4(col, 1.0);
}`;

export function makeSea(globals, level) {
  const geo = new THREE.PlaneGeometry(9000, 9000, 1, 1); geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: globals });
  const m = new THREE.Mesh(geo, mat); m.position.y = level; m.frustumCulled = false; m.renderOrder = 5;
  return m;
}

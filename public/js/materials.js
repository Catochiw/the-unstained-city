// The surface shader: PBR direct sun (shadowed) + baked indirect light from vertex data + analytic sky reflections,
// with world-space weathering so tiled textures never read as tiles.
import * as THREE from 'three';
import { SKY_GLSL, skyUniforms } from './sky.js';
import { SHADOW_GLSL } from './shadows.js';
import { packURL, offThread, pixelsOf, composeTexture } from './unpack.js';

const VS = /* glsl */`
in vec4 aN; in vec4 aM;
out vec3 vW; out vec3 vN; out vec2 vUv; out vec4 vM; out vec3 vSky; out vec3 vSunB; out vec3 vTorch; out vec4 vDom;
uniform float uTime; uniform vec3 uRanges;
#ifdef ACTOR
// things that move carry no baked light: they read an ambient cube (six directions × sky / bounced sun / fire) from the probes around them
uniform vec3 uAmb[18]; uniform float uVis;
vec3 ambCube(int c, vec3 n) { vec3 s = n * n; return s.x * (n.x >= 0.0 ? uAmb[c * 6] : uAmb[c * 6 + 1]) + s.y * (n.y >= 0.0 ? uAmb[c * 6 + 2] : uAmb[c * 6 + 3]) + s.z * (n.z >= 0.0 ? uAmb[c * 6 + 4] : uAmb[c * 6 + 5]); }
#else
in vec4 aL0; in vec4 aL1; in vec4 aL2; in vec4 aD;
#endif
void main() {
  vec3 p = position; vec3 n = aN.xyz;
  #ifdef ACTOR
    p = (modelMatrix * vec4(position, 1.0)).xyz; n = normalize(mat3(modelMatrix) * aN.xyz);
  #endif
  #ifdef WIND_CLOTH
    // A banner's UVs run 0..1 over the cloth, v = 1 along the edge it hangs from (gen/kit/props-cloth.js): 1 − v is how far
    // toward the hem a point is, and the sway grows with it. Only there. Banner stuff with its UVs laid on in metres (the bales
    // and the book in the harbour store, the dungeon's two books: built without dress.js, which gives still cloth the windless
    // velvet) has v anywhere from −53 to 1: read as a banner, its corners were thrown up to 27 m and back, a new way every frame
    // — the long slabs that swept through the smugglers' store. Below the hem (never part of a banner) the sway fades out within
    // a quarter of a banner's length, so nothing tears where a piece crosses v = 0.
    float w = clamp(1.0 - uv.y, 0.0, 1.0) * smoothstep(-0.25, 0.0, uv.y), ph = dot(p.xz, vec2(0.71, 0.93));
    float s = sin(uTime * 1.6 + ph + uv.y * 4.5) * 0.11 + sin(uTime * 2.7 + ph * 1.7 + uv.y * 8.0) * 0.045 + sin(uTime * 0.6 + ph * 0.5) * 0.08;
    float open = 0.1 + 0.9 * aM.z;                               // banners indoors barely stir
    p += n * s * w * (0.35 + 0.65 * w) * 0.6 * open;
    n = normalize(n + vec3(0.0, cos(uTime * 1.6 + ph + uv.y * 4.5) * 0.22 * w * open, 0.0));
  #endif
  #ifdef WIND_LEAF
    float ph2 = p.x * 0.31 + p.z * 0.27 + p.y * 0.13;
    p += vec3(sin(uTime * 1.3 + ph2), sin(uTime * 1.9 + ph2 * 1.7) * 0.4, cos(uTime * 1.1 + ph2 * 1.3)) * 0.022;
  #endif
  vW = p; vN = n; vUv = uv; vM = aM;
  #ifdef ACTOR
    vSky = ambCube(0, n); vSunB = ambCube(1, n); vTorch = ambCube(2, n); vDom = vec4(0.0); vM = vec4(aM.x, aM.y, uVis, aM.z);   // tint, openness, sky, curvature
  #else
    vSky = aL0.rgb * uRanges.x; vSunB = aL1.rgb * uRanges.y; vTorch = aL2.rgb * uRanges.z; vDom = aD;
  #endif
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  #ifdef VIEWMODEL
    // what the pilgrim holds is drawn in a thin slice of depth right at the eye, so it never sinks into a wall
    gl_Position.z = (-1.0 + (gl_Position.z / gl_Position.w + 1.0) * 0.1) * gl_Position.w;
  #endif
}`;

const FS = /* glsl */`
precision highp float;
in vec3 vW; in vec3 vN; in vec2 vUv; in vec4 vM; in vec3 vSky; in vec3 vSunB; in vec3 vTorch; in vec4 vDom;
uniform sampler2D tA, tN, tO, tDetail, tNoise;
#ifdef EMIT
uniform sampler2D tE;
#endif
#ifdef ROCK
uniform sampler2D tA2, tN2;
#endif
uniform vec2 uTile;
uniform float uNormal, uRoughMul, uTintAmt, uTime, uBaked, uDirt, uMoss, uCutoff, uDetail, uEmit;
uniform vec3 uGainSky, uGainSun, uColor;
uniform float uGainTorch, uWindowGlow, uEmitGain;
uniform int uDebug;
uniform vec4 uPL[2]; uniform vec3 uPLC[2];   // impact lights: where steel has just met (xyz, reach) and their colour — on for an instant, unshadowed
#ifdef ACTOR
uniform vec3 uWear, uWearCol;   // grime in recesses, brightness of rubbed edges, how much recesses lose the ambient light; the colour of worn metal
uniform float uHit;             // struck this instant: the whole figure flares, brightest along its outline
#endif
${SKY_GLSL}
${SHADOW_GLSL}
const float PI = 3.14159265;
vec3 fresnel(vec3 F0, float c) { return F0 + (1.0 - F0) * pow(1.0 - c, 5.0); }
float D_GGX(float NoH, float a) { float a2 = a * a, d = NoH * NoH * (a2 - 1.0) + 1.0; return a2 / (PI * d * d + 1e-7); }
float V_Smith(float NoV, float NoL, float a) { float a2 = a * a; return 0.5 / (NoL * sqrt(NoV * NoV * (1.0 - a2) + a2) + NoV * sqrt(NoL * NoL * (1.0 - a2) + a2) + 1e-5); }
vec2 envBRDF(float r, float NoV) { vec4 q = r * vec4(-1.0, -0.0275, -0.572, 0.022) + vec4(1.0, 0.0425, 1.04, -0.04); float a = min(q.x * q.x, exp2(-9.28 * NoV)) * q.x + q.y; return vec2(-1.04, 1.04) * a + q.zw; }
mat3 tframe(vec3 N, vec3 p, vec2 uv) {
  vec3 q0 = dFdx(p), q1 = dFdy(p); vec2 s0 = dFdx(uv), s1 = dFdy(uv);
  vec3 q1p = cross(q1, N), q0p = cross(N, q0);
  vec3 T = q1p * s0.x + q0p * s1.x, B = q1p * s0.y + q0p * s1.y;
  float det = max(dot(T, T), dot(B, B)); float sc = det == 0.0 ? 0.0 : inversesqrt(det);
  return mat3(T * sc, B * sc, N);
}
void main() {
  vec3 Ng = normalize(vN);
  #ifdef TWO_SIDED
    if (!gl_FrontFacing) Ng = -Ng;
  #endif
  vec3 V = normalize(cameraPosition - vW);
  float dist = length(cameraPosition - vW);
  float alpha = 1.0;
  vec3 albedo, N; float ao, rough, metal;
  float n1 = texture(tNoise, vW.xz * 0.021 + vW.y * 0.013).r;
  float n2 = texture(tNoise, vec2(vW.x + vW.z, vW.y) * 0.047).g;
  float tintK = vM.x - 0.5, crev = 1.0 - vM.y, sky = vM.z;
  #ifdef ROCK
    // triplanar rock with turf on the tops
    vec3 bw = pow(abs(Ng), vec3(5.0)); bw /= bw.x + bw.y + bw.z;
    vec2 ux = vW.zy / uTile, uy = vW.xz / uTile, uz = vW.xy / uTile;
    albedo = texture(tA, ux).rgb * bw.x + texture(tA, uy).rgb * bw.y + texture(tA, uz).rgb * bw.z;
    vec3 o3 = texture(tO, ux).rgb * bw.x + texture(tO, uy).rgb * bw.y + texture(tO, uz).rgb * bw.z;
    vec3 tx = texture(tN, ux).xyz * 2.0 - 1.0, ty = texture(tN, uy).xyz * 2.0 - 1.0, tz = texture(tN, uz).xyz * 2.0 - 1.0;
    tx = vec3(tx.xy * uNormal + Ng.zy, abs(tx.z) * Ng.x); ty = vec3(ty.xy * uNormal + Ng.xz, abs(ty.z) * Ng.y); tz = vec3(tz.xy * uNormal + Ng.xy, abs(tz.z) * Ng.z);
    N = normalize(tx.zyx * bw.x + ty.xzy * bw.y + tz.xyz * bw.z);
    ao = o3.r; rough = o3.g; metal = 0.0;
    float strata = texture(tNoise, vec2(vW.y * 0.045 + n1 * 0.12, 0.37)).r;
    albedo *= 0.72 + 0.5 * strata; albedo *= 0.85 + 0.3 * n1;
    float turf = smoothstep(0.62, 0.86, Ng.y + (n2 - 0.5) * 0.25) * smoothstep(0.1, 0.5, vM.x + (n1 - 0.5) * 0.3);
    vec3 ga = texture(tA2, vW.xz * 0.27).rgb * (0.75 + 0.5 * texture(tNoise, vW.xz * 0.011).g);
    albedo = mix(albedo, ga, turf); rough = mix(rough, 0.95, turf);
    N = normalize(mix(N, normalize(Ng + (texture(tN2, vW.xz * 0.27).xzy * 2.0 - 1.0) * vec3(0.6, 0.0, 0.6)), turf));
    albedo *= uColor;
  #else
    vec2 uv = vUv / uTile;
    vec4 texA = texture(tA, uv);
    #ifdef CUTOUT
      alpha = clamp((texA.a - uCutoff) / max(fwidth(texA.a), 1e-4) + 0.5, 0.0, 1.0);
      if (alpha < 0.02) discard;
    #endif
    albedo = texA.rgb * uColor;
    vec3 orm = texture(tO, uv).rgb;
    ao = orm.r; rough = orm.g; metal = orm.b;
    vec3 nt = texture(tN, uv).xyz * 2.0 - 1.0;
    #ifdef DETAIL
      float df = 1.0 - smoothstep(4.0, 14.0, dist);
      vec3 nd = texture(tDetail, vUv * 2.3).xyz * 2.0 - 1.0;
      nt.xy += nd.xy * uDetail * df;
    #endif
    nt.xy *= uNormal;
    N = normalize(tframe(Ng, vW, uv) * nt);
  #endif
  rough = clamp(rough * uRoughMul, 0.045, 1.0);

  #ifdef WEATHER
    albedo *= 0.87 + 0.26 * (n1 * 0.6 + n2 * 0.4);
    albedo *= 1.0 + tintK * uTintAmt;
    albedo = mix(albedo, albedo * vec3(1.05, 1.0, 0.92), clamp(tintK * 1.6 * uTintAmt + 0.0, -0.5, 0.5) + 0.0);
    // grime settles where neither sky nor rain reach
    float grime = smoothstep(0.18, 0.85, crev + (n2 - 0.5) * 0.4) * uDirt;
    albedo = mix(albedo, albedo * vec3(0.46, 0.42, 0.38), grime);
    float vert = 1.0 - abs(Ng.y);
    // rain streaks running down from ledges
    float along = dot(vW.xz, vec2(Ng.z, -Ng.x));
    float st = texture(tNoise, vec2(along * 0.45, vW.y * 0.028)).a;
    st = smoothstep(0.5, 0.9, st) * vert * smoothstep(0.05, 0.6, crev + 0.2) * uDirt;
    albedo *= 1.0 - st * 0.3;
    // lichen and moss on tops and ledges open to the sky
    float top = smoothstep(0.3, 0.85, Ng.y);
    float mn = smoothstep(0.45, 0.72, texture(tNoise, vW.xz * 0.083).b * 0.55 + n1 * 0.55);
    float moss = top * mn * (0.25 + 0.75 * sky) * uMoss;
    albedo = mix(albedo, vec3(0.085, 0.10, 0.04) * (0.7 + 0.6 * n2), moss * 0.8); rough = mix(rough, 0.96, moss);
    // exposed faces bleach
    albedo = mix(albedo, albedo * 1.08, sky * vert * 0.6);
  #else
    albedo *= 1.0 + tintK * uTintAmt;
  #endif
  #ifdef ACTOR
    // armour and gear: grime gathers in the recesses, edges are rubbed bright (openness and curvature are baked per vertex)
    float wn = texture(tNoise, vUv * 0.61).r, wn2 = texture(tNoise, vUv * 2.3 + 0.37).g;
    float grime = smoothstep(0.12, 0.7, crev + (wn - 0.5) * 0.35) * uWear.x;
    albedo = mix(albedo, albedo * vec3(0.3, 0.27, 0.24), grime); rough = mix(rough, min(1.0, rough + 0.4), grime); metal *= 1.0 - 0.45 * grime;
    float edge = smoothstep(0.62, 0.9, vM.w + (wn2 - 0.5) * 0.1) * uWear.y;      // (little noise here: on a plate that is curved all over it broke the highlight into frost)
    albedo = mix(albedo, uWearCol, edge * smoothstep(0.2, 0.6, metal)); rough = mix(rough, rough * 0.68, edge);
    ao *= mix(1.0, 0.3, crev * uWear.z);
  #endif
  #ifdef PATINA
    float pat = smoothstep(0.25, 0.8, crev * 1.3 + n2 * 0.45 - 0.12);
    albedo = mix(albedo, vec3(0.13, 0.30, 0.25) * (0.7 + 0.6 * n1), pat * 0.85); metal = mix(metal, 0.15, pat); rough = mix(rough, 0.92, pat);
  #endif
  #ifdef LEAF
    // autumn: per-card tint walks gold → amber → rust, with a little late green
    vec3 gold = vec3(0.78, 0.47, 0.06), rust = vec3(0.50, 0.14, 0.03), green = vec3(0.22, 0.27, 0.04);
    float tk = vM.x;
    vec3 lc = tk < 0.5 ? mix(green, gold, smoothstep(0.0, 0.3, tk)) : mix(gold, rust, smoothstep(0.5, 1.0, tk));
    float lum = dot(texA.rgb, vec3(0.3, 0.6, 0.1));
    albedo = lc * (0.45 + 1.3 * lum);
    N = normalize(Ng + vec3(0.0, 0.5, 0.0));
  #endif
  #ifdef FOLIAGE
    N = normalize(Ng + vec3(0.0, 0.5, 0.0));
  #endif

  // ── lighting ──
  float NoV = max(dot(N, V), 1e-3);
  vec3 F0 = mix(vec3(0.04), albedo, metal), diffC = albedo * (1.0 - metal);
  vec3 L = uSunDir;
  #ifdef ICON
    float sh = 1.0;                                           // a picture of an item: studio light, nothing to shadow it
  #else
    #if defined(LEAF) || defined(FOLIAGE)
      float sh = sunShadow(vW, Ng, gl_FragCoord.xy);
    #else
      float sh = dot(Ng, L) > -0.05 ? sunShadow(vW, Ng, gl_FragCoord.xy) : 0.0;   // a face turned from the sun gets none of it either way: do not look the shadow up
    #endif
  #endif
  float NoL = max(dot(N, L), 0.0) * smoothstep(-0.05, 0.12, dot(Ng, L));
  vec3 H = normalize(L + V);
  float NoH = max(dot(N, H), 0.0), VoH = max(dot(V, H), 0.0), a = rough * rough;
  vec3 Fd = fresnel(F0, VoH);
  #ifdef ICON
    vec3 sun = uSunColor;
  #else
    // where the bake saw no sky at all (a room cut into the rock), no sun can come either: the live shadow maps can let a low
    // sun through a few metres of rock, and it must not light a sunless room (sky: the baked openness; for a figure, its probes')
    float sunGate = mix(1.0, smoothstep(0.002, 0.006, sky), uBaked);
    vec3 sun = uSunColor * sh * glassTint(vW + Ng * 0.04) * sunGate;
  #endif
  vec3 col = (diffC * (1.0 - Fd * (1.0 - metal)) + Fd * D_GGX(NoH, a) * V_Smith(NoV, NoL, a) * PI) * sun * NoL;

  // impact lights: the flash where steel meets steel lights whatever is near it for a few frames
  for (int i = 0; i < 2; i++) {
    vec3 pc = uPLC[i]; if (pc.r + pc.g + pc.b <= 0.0) continue;
    vec3 lv = uPL[i].xyz - vW; float d2 = dot(lv, lv), rr = uPL[i].w * uPL[i].w; if (d2 >= rr) continue;
    float fall = 1.0 - d2 / rr, att = min(fall * fall / (d2 + 0.3), 0.9);
    #ifdef VIEWMODEL
      att *= 0.35;      // the pilgrim's own steel is a hand's breadth from the flash: it must catch it, not burn out
    #endif
    vec3 Lp = lv * inversesqrt(max(d2, 1e-6));
    float nl = max(dot(N, Lp), 0.0) * smoothstep(-0.25, 0.15, dot(Ng, Lp));
    if (nl <= 0.0) continue;
    vec3 Hp = normalize(Lp + V); float ap = max(a, 0.05);
    vec3 Fp = fresnel(F0, max(dot(V, Hp), 0.0));
    col += (diffC * (1.0 - Fp * (1.0 - metal)) + Fp * min(D_GGX(max(dot(N, Hp), 0.0), ap) * V_Smith(NoV, nl, ap) * PI, 9.0)) * pc * (att * nl);   // (the glint is capped: steel a hand's breadth from the flash must gleam, not burn out)
  }

  // baked indirect; the dominant direction lets the normal map shape it
  vec3 irr = vSky * uGainSky + vSunB * uGainSun;
  float flick = 0.86 + 0.14 * sin(uTime * 9.0 + vW.x * 1.7 + vW.z * 1.3) * sin(uTime * 5.3 + vW.y * 2.1 + 1.0) + 0.05 * sin(uTime * 23.0 + vW.x);
  irr += vTorch * uGainTorch * flick;
  vec3 dom = vDom.xyz;
  float dl = length(dom);
  if (dl > 0.05) { dom /= dl; irr *= mix(1.0, clamp((1.0 + dot(N, dom)) / max(1.0 + dot(Ng, dom), 0.35), 0.3, 2.2), vDom.w * 0.85); }
  // unbaked fallback so the scene is readable before a bake exists
  vec3 hemi = mix(uGround * 1.6 + uSunColor * 0.035, mix(uHorizon, uZenith, 0.5) * 0.8, N.y * 0.5 + 0.5);
  irr = mix(hemi, irr, uBaked);
  float aoAll = ao;
  col += diffC * irr * aoAll;

  // ambient specular: the sky where it is visible, otherwise the local light level
  vec3 R = reflect(-V, N);
  vec2 eb = envBRDF(rough, NoV);
  float horizon = clamp(1.0 + 1.3 * dot(R, Ng), 0.0, 1.0);
  float skyVis = mix(1.0, sky, uBaked) * horizon * horizon;
  vec3 env = mix(irr * 1.1, skyColor(R, rough), skyVis * smoothstep(-0.25, 0.1, R.y + sky * 0.2));
  col += env * (F0 * eb.x + eb.y) * mix(aoAll, 1.0, 0.3);

  #ifdef CLOTH
    // light through the weave when the sun is behind it
    #ifndef ICON
    col += diffC * uSunColor * max(dot(-N, L), 0.0) * 0.35 * sunShadow(vW, -Ng, gl_FragCoord.xy) * mix(1.0, smoothstep(0.002, 0.006, sky), uBaked);
    #endif
  #endif
  #if defined(LEAF) || defined(FOLIAGE)
    float back = pow(max(dot(-V, L), 0.0), 2.0) * 0.9 + max(dot(-N, L), 0.0) * 0.5;
    col += diffC * uSunColor * back * sh * 0.75;
  #endif
  #ifdef GLASS
    if (gl_FrontFacing) {
      // from outside: dark glass mirroring the sky, lead cames from the texture
      vec3 Fg = fresnel(vec3(0.07), NoV);
      float lead = smoothstep(0.02, 0.12, dot(texA.rgb, vec3(0.333)));
      col = (albedo * 0.035 + albedo * irr * 0.04) * lead + skyColor(R, 0.05) * Fg * lead * skyVis * 1.25
          + uSunColor * sh * D_GGX(NoH, 0.06) * 0.02 * NoL * lead
          + albedo * (albedo + 0.25) * vec3(1.0, 0.70, 0.40) * uWindowGlow * lead * (0.82 + 0.18 * n1);   // lit from within
    } else {
      // from inside: daylight filtering through
      vec3 through = skyColor(-V, 0.25) * 1.15 + uSunColor * pow(max(dot(-V, L), 0.0), 60.0) * 1.2;
      col = albedo * albedo * through * uEmit;
    }
  #endif
  #ifdef ACTOR
    // fire carried by something that moves (the ember behind a visor, a vein in a blade) licks upward and never holds still
    float fire = 0.35 + 1.5 * pow(texture(tNoise, vec2(vW.x * 2.3 + vW.z * 1.7, vW.y * 2.9 - uTime * 1.9)).r, 2.0) + 0.6 * texture(tNoise, vec2(vW.x * 5.1 - vW.z * 3.3 + 0.37, vW.y * 6.7 - uTime * 3.4)).g;
  #else
    float fire = 0.75 + 0.25 * flick;
  #endif
  #ifdef GLOW
    #ifdef ACTOR
      col += albedo * uEmit * fire;
    #else
      col += albedo * uEmit;
    #endif
  #endif
  #ifdef EMIT
    vec3 em = texture(tE, uv).rgb;
    col += em * em * uEmit * uEmitGain * fire;
  #endif
  #ifdef ACTOR
    // struck: for an instant its outline catches the light — a rim, not a wash: the figure keeps its own colours, and the
    // flash is as bright as the place is lit, so that it reads at dusk and in the dark alike. (uHit comes in up to ~2.)
    { float h = 1.0 - exp(-uHit * 4.0), rim = pow(1.0 - NoV, 4.0), lvl = 0.08 + dot(irr * 0.9 + uSunColor * 0.06, vec3(0.3, 0.59, 0.11));
      col += (vec3(1.0, 0.86, 0.66) * (rim * 2.9) + albedo * 0.1) * (h * lvl); }
  #endif
  if (uDebug == 1) col = vec3(sh); else if (uDebug == 2) col = vec3(NoL); else if (uDebug == 3) col = Ng * 0.5 + 0.5; else if (uDebug == 4) col = N * 0.5 + 0.5;
  else if (uDebug == 5) col = irr; else if (uDebug == 6) col = albedo; else if (uDebug == 7) col = uSunColor * sh * NoL; else if (uDebug == 8) col = vec3(vM.y); else if (uDebug == 9) col = vec3(vM.z);
  #ifdef ICON
    col = col / (1.0 + col * 0.85); col = pow(col, vec3(0.4545)); alpha = 1.0;      // pictures are written ready for the page
  #endif
  gl_FragColor = vec4(col, alpha);
}`;

const flat = (r, g, b, a = 255) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1); t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };

/** Per-kind shading setup. */
const KIND = {
  stone: { defines: { WEATHER: 1, DETAIL: 1 }, tint: 0.16, dirt: 1.0, moss: 1.0 },
  metal: { defines: {}, tint: 0.06 },
  wood: { defines: { DETAIL: 1 }, tint: 0.3 },
  cloth: { defines: { CLOTH: 1, TWO_SIDED: 1 }, tint: 0.1, side: THREE.DoubleSide },
  glass: { defines: { GLASS: 1 }, side: THREE.DoubleSide },
  cutout: { defines: { CUTOUT: 1, TWO_SIDED: 1, FOLIAGE: 1, WIND_LEAF: 1 }, side: THREE.DoubleSide, a2c: true },
  rock: { defines: { ROCK: 1 } },
  ground: { defines: { WEATHER: 1 }, tint: 0.1, dirt: 0.4, moss: 0.0 },
  emit: { defines: { EMIT: 1 }, tint: 0.2 },
};
const NOTEX = new Set(['dark', 'water', 'ivy_hedge_x']);
/** Per-material overrides. */
const OVERRIDE = {
  bronze: { defines: { PATINA: 1 } },
  cloth_red: { defines: { CLOTH: 1, TWO_SIDED: 1, WIND_CLOTH: 1, CUTOUT: 1 }, a2c: true, cutoff: 0.5, side: THREE.DoubleSide },
  cloth_blue: { defines: { CLOTH: 1, TWO_SIDED: 1, WIND_CLOTH: 1, CUTOUT: 1 }, a2c: true, cutoff: 0.5, side: THREE.DoubleSide },
  leaf: { defines: { CUTOUT: 1, TWO_SIDED: 1, LEAF: 1, WIND_LEAF: 1 }, a2c: true, side: THREE.DoubleSide },
  velvet: { defines: { CLOTH: 1, TWO_SIDED: 1 }, side: THREE.DoubleSide }, velvet_blue: { defines: { CLOTH: 1, TWO_SIDED: 1 }, side: THREE.DoubleSide },
  hanging_red: { defines: { CLOTH: 1, TWO_SIDED: 1, CUTOUT: 1 }, a2c: true, cutoff: 0.5, side: THREE.DoubleSide }, hanging_blue: { defines: { CLOTH: 1, TWO_SIDED: 1, CUTOUT: 1 }, a2c: true, cutoff: 0.5, side: THREE.DoubleSide },
  marble_chk: { dirt: 0.15, moss: 0, tint: 0, rough: 1.0 }, marble_w: { dirt: 0.35, moss: 0, tint: 0.05 }, marble_d: { dirt: 0.2, moss: 0, tint: 0.05 },
  statue: { dirt: 2.0, moss: 1.3, tint: 0.05, rough: 3.4, color: [0.94, 0.91, 0.86] },
  plaster: { dirt: 0.8, moss: 0, tint: 0.05 }, flag: { moss: 0.5, dirt: 0.9, tint: 0.2 }, cobble: { moss: 0.7, dirt: 1.0, tint: 0.12 }, step: { moss: 0.35, dirt: 0.8, tint: 0.2 },
  trim: { tint: 0.14, dirt: 1.1, moss: 0.8, normal: 0.55 }, slate: { dirt: 0.5, moss: 0.6, tint: 0.3 },
  stained: { emit: 1.0 }, glass: { emit: 1.0 }, ember: { emit: 9.0 }, dark: { color: [0.02, 0.02, 0.022] },
  surcoat: { defines: { CLOTH: 1, TWO_SIDED: 1 }, side: THREE.DoubleSide }, quilt: { defines: { CLOTH: 1, TWO_SIDED: 1 }, side: THREE.DoubleSide },   // worn cloth: no wind, no cut-out
  cloak: { defines: { CLOTH: 1, TWO_SIDED: 1, CUTOUT: 1 }, a2c: true, cutoff: 0.5, side: THREE.DoubleSide }, tabard: { defines: { CLOTH: 1, TWO_SIDED: 1, CUTOUT: 1 }, a2c: true, cutoff: 0.5, side: THREE.DoubleSide },   // simulated cloth with torn hems
};

// ── the compact textures (tools/pack-tex.js): an image as it is, or grey planes put back together (by a worker if there is one)
/**
 * kind 'img' (an image as it is), 'xy' (normal: x | y, z rebuilt), 'p3' (three planes), 'rgba' (colour + alpha plane) → a
 * DataTexture, decoded by a worker (an image left to the GPU upload would be decoded there, on the page's thread: a hitch).
 */
async function packedTexture(kind, files) {
  const blobs = await Promise.all(files.map((f) => fetch(packURL(f)).then((r) => { if (!r.ok) throw new Error(`${f.file}: HTTP ${r.status}`); return r.blob(); })));
  let c = await offThread({ kind: 'tex', tex: kind, blobs }).catch((err) => { console.warn('texture worker', err); return null; });
  if (!c) { const [a, b] = await Promise.all(blobs.map((x) => pixelsOf(x))); c = composeTexture(kind, a, b); }
  const t = new THREE.DataTexture(c.data, c.w, c.h, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.unpackAlignment = 4; t.needsUpdate = true;
  t.onUpdate = () => { t.image.data = null; };       // (on the GPU now: the copy here is not needed again)
  return t;
}

export class Materials {
  constructor(renderer, shadowUniforms) {
    this.loader = new THREE.TextureLoader(); this.aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    this.white = flat(255, 255, 255); this.grey = flat(128, 128, 128); this.nflat = flat(128, 128, 255); this.ormflat = flat(255, 210, 0); this.black = flat(0, 0, 0);
    this.global = {
      ...skyUniforms(), ...shadowUniforms,
      uTime: { value: 0 }, uDebug: { value: 0 }, uBaked: { value: 0 }, uGainSky: { value: new THREE.Vector3(1, 1, 1) }, uGainSun: { value: new THREE.Vector3(1, 1, 1) }, uGainTorch: { value: 1 }, uWindowGlow: { value: 0 }, uEmitGain: { value: 1 }, uRanges: { value: new THREE.Vector3(4, 4, 8) },
      tDetail: { value: this.nflat }, tNoise: { value: this.grey },
      uPL: { value: [new THREE.Vector4(0, -1e4, 0, 1), new THREE.Vector4(0, -1e4, 0, 1)] }, uPLC: { value: [new THREE.Vector3(), new THREE.Vector3()] },   // impact lights (game/fightfx.js drives them)
    };
    this.mats = new Map(); this.pending = [];
  }
  /**
   * A texture by its file under assets/tex/ → a uniform holder ({ value }) that shows `fallback` until it is in. One file is
   * loaded once, however many materials ask for it. Where assets/pack/index.json has a compact copy (tools/pack.js), that
   * is read instead, at the size the quality asks for (texTier: 'high' every map as made; 'mid' the 2048 maps at half;
   * 'low' all at half); setTexTier() changes it on the fly. For the loading of the world (world.js): holdTexTier() keeps
   * every map at most that size until releaseTexHold(); deferTex(material name) leaves a material's maps unloaded until
   * wakeTex(name); with smoothTex, a map that replaces another is put on the GPU a few per frame (no hitch as they land).
   */
  tex(file, srgb, fallback) {
    const holder = { value: fallback }, rec = { holder, file, srgb, mat: this._texMat || null };
    (this.texRecs ||= []).push(rec);
    let p;
    if (this.deferTex && rec.mat && this.deferTex(rec.mat)) p = new Promise((res) => { rec.wake = res; }).then(() => this._fill(rec));      // (not in pending: ready() does not wait for it)
    else { p = this._fill(rec); this.pending.push(p); }
    Object.defineProperty(holder, 'loaded', { value: p });      // (when it is in: holder.loaded)
    return holder;
  }
  /** The size maps are loaded at now: the quality's, or smaller while a hold lasts. */
  _tier() { const o = { low: 0, mid: 1, high: 2 }, t = this.texTier || 'high', h = this.texHold; return h && o[h] < (o[t] ?? 2) ? h : t; }
  _fill(rec) {
    const cache = (this.texCache ||= new Map()), e = this.packTex && this.packTex[rec.file.replace(/^assets\/tex\//, '')], tier = this._tier();
    const half = !!(e && e.l && (tier === 'low' || (tier === 'mid' && Math.max(e.w, e.h) > 1024))), files = e && (half ? e.l : e.f);
    const key = (files ? files[0].file : rec.file) + (rec.srgb ? '#srgb' : ''); rec.key = key;
    let p = cache.get(key);
    if (!p) {
      const png = () => new Promise((res) => this.loader.load(rec.file, res, undefined, () => res(null)));
      p = (files ? packedTexture(e.k, files).catch((err) => { console.warn('packed texture', rec.file, err); return png(); }) : png()).then((t) => {
        if (t) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = this.aniso; t.colorSpace = rec.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; }
        return t;
      });
      cache.set(key, p);
    }
    return p.then((t) => { if (!t || rec.key !== key || rec.holder.value === t) return; if (this.smoothTex) return this._swap(rec, t, key); rec.holder.value = t; });
  }
  /** Put a map in place a few per frame (each uploaded first, so that the frame that shows it does not pay for it). */
  _swap(rec, t, key) {
    return new Promise((res) => {
      (this.swapQ ||= []).push({ rec, t, key, res });
      if (this.swapping) return; this.swapping = true;
      let lastT = 0, idle = 0;
      const pump = (t) => {
        const onTime = !lastT || t - lastT < 22; lastT = t;      // (only on a frame that came on time, or after four that did not)
        let budget = onTime || ++idle >= 4 ? 6e6 : 0; if (budget) idle = 0;
        while (this.swapQ.length && budget > 0) {
          const q = this.swapQ.shift(), img = q.t.image;
          if (q.rec.key === q.key) {
            if (this.uploader && !q.t.userData.onGpu) { budget -= img ? (img.width || 0) * (img.height || 0) * 4 : 0; try { this.uploader.initTexture(q.t); } catch { /* drawn when first used instead */ } q.t.userData.onGpu = true; }
            q.rec.holder.value = q.t;
          }
          q.res();
        }
        if (this.swapQ.length) requestAnimationFrame(pump); else this.swapping = false;
      };
      requestAnimationFrame(pump);
    });
  }
  /** Load the maps of a material deferred with deferTex. */
  wakeTex(name) { for (const r of this.texRecs || []) if (r.wake && r.mat === name) { const w = r.wake; r.wake = null; w(); } }
  holdTexTier(tier) { this.texHold = tier; }
  /** End a hold: every map at the size the quality asks for. → resolves once all are in place. */
  releaseTexHold() { const before = this._tier(); this.texHold = null; return this._tier() === before ? Promise.resolve() : this._refill(); }
  /** Change the size the compact textures are shown at ('high' | 'mid' | 'low'): each holder keeps its texture until the other size is in. */
  setTexTier(tier) { if (tier === this.texTier) return; const before = this._tier(); this.texTier = tier; if (this._tier() !== before) this._refill(); }
  _refill() {
    if (!this.packTex || !this.texRecs) return Promise.resolve();
    const live = this.texRecs.filter((r) => !r.wake);      // (a deferred map is loaded at the right size when it is woken)
    return Promise.all(live.map((r) => this._fill(r))).then(() => {
      const used = new Set(this.texRecs.map((r) => r.key));
      for (const [k, p] of this.texCache) if (!used.has(k)) { this.texCache.delete(k); p.then((t) => t && t.dispose()); }
    });
  }
  async init(manifest, pack) {
    this.manifest = manifest || {}; this.packTex = (pack && pack.tex) || null;
    this.global.tNoise = this.tex('assets/tex/noise_rgba.png', false, this.grey);
    this.global.tDetail = this.tex('assets/tex/detail_n.png', false, this.nflat);
  }
  /**
   * actor: { id, uAmb: {value: Float32Array(54)}, uVis: {value}, viewmodel?: bool } — a material for something that moves,
   * lit from that actor's own ambient cube instead of baked vertex light. def may carry color / rough / emit.
   */
  get(name, def, actor = null, variant = '') {      // variant: a tag for the same material differently defined in the same light set (an item's own colours)
    const key = actor ? `${name}@${actor.id}${variant ? '#' + variant : ''}` : name;
    let m = this.mats.get(key); if (m) return m;
    const tn = def.tex || name, k = KIND[def.kind] || KIND.stone, ov = OVERRIDE[name] || OVERRIDE[tn] || {}, man = this.manifest[tn];
    // materials listed in the manifest say which maps exist; others (the cut-out atlases) are simply tried
    const atlas = { leaf: 'a n', ivy: 'a n', ivy_hedge: 'a n', grasscard: 'a' }[tn];   // the cut-out atlases are not in the manifest
    const has = (s) => (def.flat ? false : man && man.maps ? man.maps.includes(s) : atlas ? atlas.split(' ').includes(s) : !NOTEX.has(tn) && (s !== 'orm' || def.kind !== 'cutout'));   // def.flat: a plain colour, no texture set
    const hex = new THREE.Color(def.hex), fc = flat(Math.round(hex.r * 255), Math.round(hex.g * 255), Math.round(hex.b * 255)); fc.colorSpace = THREE.SRGBColorSpace;
    this._texMat = name;      // (the maps requested below are this material's: see deferTex)
    const u = {
      ...this.global,
      tA: has('a') ? this.tex(`assets/tex/${tn}_a.png`, true, fc) : { value: fc },
      tN: has('n') ? this.tex(`assets/tex/${tn}_n.png`, false, this.nflat) : { value: this.nflat },
      tO: has('orm') ? this.tex(`assets/tex/${tn}_orm.png`, false, this.ormflat) : { value: def.flat ? flat(255, 255, def.metal ? 255 : 0) : def.kind === 'metal' ? flat(255, 110, 255) : this.ormflat },   // flat: `rough` is then the roughness itself
      uTile: { value: new THREE.Vector2(...((man && man.tile) || def.tile)) },
      uNormal: { value: ov.normal ?? 1 }, uRoughMul: { value: ov.rough ?? def.rough ?? 1 }, uTintAmt: { value: ov.tint ?? k.tint ?? 0.1 },
      uDirt: { value: ov.dirt ?? k.dirt ?? 0 }, uMoss: { value: ov.moss ?? k.moss ?? 0 }, uCutoff: { value: ov.cutoff ?? 0.42 }, uDetail: { value: 0.35 },
      uEmit: { value: ov.emit ?? def.emit ?? 1 }, uColor: { value: new THREE.Vector3(...(ov.color || def.color || [1, 1, 1])) },
    };
    const defines = { ...(ov.defines || k.defines) };
    if (actor) { defines.ACTOR = 1; delete defines.WEATHER; delete defines.WIND_CLOTH; delete defines.WIND_LEAF; u.uAmb = actor.uAmb; u.uVis = actor.uVis; u.uHit = actor.uHit || { value: 0 };
      u.uWear = { value: new THREE.Vector3(...(def.wear || (def.kind === 'metal' ? [0.85, 0.7, 0.9] : [0.6, 0, 0.8]))) }; u.uWearCol = { value: new THREE.Vector3(...(def.wearColor || [0.62, 0.6, 0.56])) }; if (actor.viewmodel) defines.VIEWMODEL = 1; if (actor.icon) defines.ICON = 1; if (actor.override) Object.assign(u, actor.override); }
    if (defines.EMIT) u.tE = this.tex(`assets/tex/${tn}_e.png`, true, this.black);
    else if (def.emit && !defines.GLASS) defines.GLOW = 1;                 // a stone that glows a little in its own colour
    if (defines.ROCK) { u.tA2 = this.tex('assets/tex/grass_a.png', true, flat(60, 70, 30)); u.tN2 = this.tex('assets/tex/grass_n.png', false, this.nflat); }
    this._texMat = null;
    m = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: u, defines, side: ov.side ?? k.side ?? THREE.FrontSide });
    if (ov.a2c ?? k.a2c) m.alphaToCoverage = true;
    m.name = name; this.mats.set(key, m);
    return m;
  }
  ready() { return Promise.all(this.pending); }
}

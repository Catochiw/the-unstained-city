// Sun shadows: one static map over the whole citadel (rendered once) + one high-resolution map that follows the camera.
import * as THREE from 'three';

export const SHADOW_GLSL = /* glsl */`
uniform highp sampler2DShadow uShN;
uniform highp sampler2DShadow uShF;
uniform mat4 uShNM, uShFM;
uniform vec4 uShInfo;   // near texel (uv), far texel (uv), near bias (depth units per metre), far bias
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
const vec2 POI[12] = vec2[12](vec2(-0.326,-0.406), vec2(-0.840,-0.074), vec2(-0.696,0.457), vec2(-0.203,0.621), vec2(0.962,-0.195), vec2(0.473,-0.480),
  vec2(0.519,0.767), vec2(0.185,-0.893), vec2(0.507,0.064), vec2(0.896,0.412), vec2(-0.322,-0.933), vec2(-0.792,-0.598));
float pcfN(vec3 c, float r, float rot) {
  float cs = cos(rot), sn = sin(rot), a = 0.0;
  for (int i = 0; i < 8; i++) { vec2 o = POI[i]; a += texture(uShN, vec3(c.xy + vec2(o.x * cs - o.y * sn, o.x * sn + o.y * cs) * r, c.z)); }
  return a / 8.0;
}
float pcfF(vec3 c, float r, float rot) {
  float cs = cos(rot), sn = sin(rot), a = 0.0;
  for (int i = 0; i < 5; i++) { vec2 o = POI[i + 4]; a += texture(uShF, vec3(c.xy + vec2(o.x * cs - o.y * sn, o.x * sn + o.y * cs) * r, c.z)); }
  return a / 5.0;
}
// Sunlight that has passed through window glass takes the colour of the glass (a colour map seen from the sun).
uniform sampler2D uGlassC; uniform sampler2D uGlassD; uniform mat4 uGlassM; uniform float uGlassGain;
vec3 glassTint(vec3 wp) {
  vec3 g = (uGlassM * vec4(wp, 1.0)).xyz;
  if (g.x <= 0.0 || g.x >= 1.0 || g.y <= 0.0 || g.y >= 1.0 || g.z >= 1.0) return vec3(1.0);
  return g.z > texture(uGlassD, g.xy).r + 0.0012 ? texture(uGlassC, g.xy).rgb * 2.0 * uGlassGain : vec3(1.0);
}
// Fraction of the sun visible from world point wp with geometric normal ng.
float sunShadow(vec3 wp, vec3 ng, vec2 frag) {
  float ndl = dot(ng, uSunDir);
  float slope = clamp(sqrt(max(1.0 - ndl * ndl, 0.0)) / max(ndl, 0.1), 0.0, 6.0);
  float rot = ign(frag) * 6.2831853;
  vec3 c = (uShNM * vec4(wp + ng * 0.018, 1.0)).xyz;
  vec2 e = abs(c.xy - 0.5) * 2.0;
  float edge = max(e.x, e.y), wN = 0.0, sN = 1.0;
  if (edge < 1.0 && c.z > 0.0 && c.z < 1.0) {
    wN = 1.0 - smoothstep(0.8, 0.97, edge);
    sN = pcfN(vec3(c.xy, c.z - uShInfo.z * (0.012 + 0.012 * slope)), uShInfo.x * 2.6, rot);
  }
  if (wN >= 0.999) return sN;
  vec3 f = (uShFM * vec4(wp + ng * 0.06, 1.0)).xyz;
  float sF = 1.0;
  if (f.x > 0.0 && f.x < 1.0 && f.y > 0.0 && f.y < 1.0 && f.z > 0.0 && f.z < 1.0)
    sF = pcfF(vec3(f.xy, f.z - uShInfo.w * (0.05 + 0.05 * slope)), uShInfo.y * 1.4, rot);
  return mix(sF, sN, wN);
}
`;

const BIAS = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

export class Shadows {
  constructor(renderer, sunDir, o = {}) {
    this.renderer = renderer; this.L = sunDir.clone().normalize();
    this.sizeN = o.near ?? 2048; this.sizeF = o.far ?? 4096; this.ext = o.extent ?? 22;
    const mk = (s) => {
      const dt = new THREE.DepthTexture(s, s); dt.compareFunction = THREE.LessEqualCompare; dt.magFilter = dt.minFilter = THREE.LinearFilter;
      return new THREE.WebGLRenderTarget(s, s, { depthTexture: dt, format: THREE.RedFormat, type: THREE.UnsignedByteType, generateMipmaps: false });
    };
    this.rtN = mk(this.sizeN); this.rtF = mk(this.sizeF);
    // colour of the glass between the sun and the world (static)
    const gd = new THREE.DepthTexture(2048, 2048); gd.magFilter = gd.minFilter = THREE.NearestFilter;
    this.rtG = new THREE.WebGLRenderTarget(2048, 2048, { depthTexture: gd, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.camG = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100); this.glassScene = new THREE.Scene(); this.glassScene.matrixWorldAutoUpdate = false; this.glassMats = new Map();
    this.camN = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100); this.camF = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
    // light basis
    this.right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), this.L).normalize();
    this.up = new THREE.Vector3().crossVectors(this.L, this.right).normalize();
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(this.right, this.up, this.L));
    this.camN.quaternion.copy(q); this.camF.quaternion.copy(q); this.camG.quaternion.copy(q);
    this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = false;
    this.dyn = new THREE.Scene(); this.dyn.matrixWorldAutoUpdate = false;   // casters that move: only in the near map, redrawn every frame
    this.depthMat = new THREE.ShaderMaterial({ vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'void main(){ gl_FragColor = vec4(1.0); }', side: THREE.DoubleSide });
    this.depthMat.polygonOffset = true; this.depthMat.polygonOffsetFactor = 1.2; this.depthMat.polygonOffsetUnits = 2.0;
    this.cutMats = new Map();
    this.uniforms = { uShN: { value: this.rtN.depthTexture }, uShF: { value: this.rtF.depthTexture }, uShNM: { value: new THREE.Matrix4() }, uShFM: { value: new THREE.Matrix4() }, uShInfo: { value: new THREE.Vector4(1 / this.sizeN, 1 / this.sizeF, 0, 0) },
      uGlassC: { value: this.rtG.texture }, uGlassD: { value: this.rtG.depthTexture }, uGlassM: { value: new THREE.Matrix4() }, uGlassGain: { value: 1 } };
    this.farDirty = true; this._c = new THREE.Vector3(); this._d = new THREE.Vector3();
    this.rangeN = 420;
  }
  /**
   * Register a caster. alphaMap: for a cut-out material (alpha tested), its texture uniform — the material's own { value }
   * holder, shared, so that a texture streamed in later reaches the shadow pass too (a bare texture is wrapped); tile: its
   * uTile uniform, so the cut follows the same UVs as what is drawn. (Before, the holder was wrapped a second time: the
   * shadow pass sampled no texture at all, and every leaf, tuft and banner cast a solid quad.)
   */
  add(geometry, alphaMap = null, tile = null) {
    let mat = this.depthMat;
    if (alphaMap) {
      const A = alphaMap.isTexture ? { value: alphaMap } : alphaMap, T = !tile ? { value: new THREE.Vector2(1, 1) } : tile.isVector2 ? { value: tile } : tile;
      let byTile = this.cutMats.get(A); if (!byTile) this.cutMats.set(A, (byTile = new Map()));
      mat = byTile.get(T);
      if (!mat) {
        mat = new THREE.ShaderMaterial({ uniforms: { map: A, tile: T }, side: THREE.DoubleSide,
          vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
          fragmentShader: 'uniform sampler2D map; uniform vec2 tile; varying vec2 vUv; void main(){ if (texture2D(map, vUv / tile).a < 0.35) discard; gl_FragColor = vec4(1.0); }' });
        byTile.set(T, mat);
      }
    }
    const m = new THREE.Mesh(geometry, mat); m.matrixAutoUpdate = false; this.scene.add(m); return m;
  }
  /** A caster that moves. The caller writes the returned mesh's matrixWorld every frame. */
  addDynamic(geometry) { const m = new THREE.Mesh(geometry, this.depthMat); m.matrixAutoUpdate = false; m.frustumCulled = false; this.dyn.add(m); return m; }
  /** Register a pane of window glass: its texture colours the sunlight that passes through it. */
  addGlass(geometry, tex, tile) {
    let mat = this.glassMats.get(tex);
    if (!mat) {
      mat = new THREE.ShaderMaterial({ uniforms: { map: tex, uTile: tile }, side: THREE.DoubleSide,
        vertexShader: 'uniform vec2 uTile; varying vec2 vUv; void main(){ vUv = uv / uTile; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'uniform sampler2D map; varying vec2 vUv; void main(){ vec3 c = texture2D(map, vUv).rgb; c = clamp(c * c * 1.7 + c * 0.12, 0.0, 1.0); gl_FragColor = vec4(c * 0.5, 1.0); }' });
      this.glassMats.set(tex, mat);
    }
    const m = new THREE.Mesh(geometry, mat); m.matrixAutoUpdate = false; this.glassScene.add(m);
  }
  setGlassBounds(box) { this.glassBox = box.clone(); this.farDirty = true; }
  _fit(c, b, margin) {
    const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
    for (let i = 0; i < 8; i++) { const p = this._c.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z), v = [p.dot(this.right), p.dot(this.up), p.dot(this.L)]; for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], v[k]); mx[k] = Math.max(mx[k], v[k]); } }
    const cx = (mn[0] + mx[0]) / 2, cy = (mn[1] + mx[1]) / 2, hw = (mx[0] - mn[0]) / 2 + margin, hh = (mx[1] - mn[1]) / 2 + margin;
    c.position.copy(this.right).multiplyScalar(cx).addScaledVector(this.up, cy).addScaledVector(this.L, mx[2] + 5);
    c.left = -hw; c.right = hw; c.top = hh; c.bottom = -hh; c.near = 0.5; c.far = mx[2] - mn[2] + 12;
    c.updateProjectionMatrix(); c.updateMatrixWorld(true);
  }
  _renderGlass() {
    if (!this.glassBox) return;
    const c = this.camG, r = this.renderer, prev = r.getRenderTarget(), col = r.getClearColor(new THREE.Color()), al = r.getClearAlpha();
    this._fit(c, this.glassBox, 1);
    this.uniforms.uGlassM.value.copy(BIAS).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    r.setRenderTarget(this.rtG); r.setClearColor(0x808080, 1); r.clear(); r.render(this.glassScene, c); r.setClearColor(col, al); r.setRenderTarget(prev);
  }
  setBounds(box) { this.box = box.clone(); this.farDirty = true; }
  _renderFar() {
    const b = this.box, c = this.camF; let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
    for (let i = 0; i < 8; i++) {
      const p = this._c.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z);
      const v = [p.dot(this.right), p.dot(this.up), p.dot(this.L)];
      for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], v[k]); mx[k] = Math.max(mx[k], v[k]); }
    }
    const cx = (mn[0] + mx[0]) / 2, cy = (mn[1] + mx[1]) / 2, hw = (mx[0] - mn[0]) / 2 + 2, hh = (mx[1] - mn[1]) / 2 + 2;
    c.position.copy(this.right).multiplyScalar(cx).addScaledVector(this.up, cy).addScaledVector(this.L, mx[2] + 5);
    c.left = -hw; c.right = hw; c.top = hh; c.bottom = -hh; c.near = 0.5; c.far = mx[2] - mn[2] + 12;
    c.updateProjectionMatrix(); c.updateMatrixWorld(true);
    this.uniforms.uShFM.value.copy(BIAS).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    this.uniforms.uShInfo.value.w = 1 / (c.far - c.near);
    this.farTexel = (2 * Math.max(hw, hh)) / this.sizeF;
    const r = this.renderer, prev = r.getRenderTarget();
    r.setRenderTarget(this.rtF); r.clear(); r.render(this.scene, c); r.setRenderTarget(prev);
    this._renderGlass();
    this.farDirty = false;
  }
  update(camera) {
    if (this.farDirty && this.box) this._renderFar();
    const c = this.camN, ext = this.ext;
    camera.getWorldDirection(this._d); this._d.y = 0; if (this._d.lengthSq() > 1e-6) this._d.normalize();
    this._c.copy(camera.position).addScaledVector(this._d, ext * 0.45);
    const tex = (2 * ext) / this.sizeN;
    const u = Math.round(this._c.dot(this.right) / tex) * tex, v = Math.round(this._c.dot(this.up) / tex) * tex, w = this._c.dot(this.L);
    c.position.copy(this.right).multiplyScalar(u).addScaledVector(this.up, v).addScaledVector(this.L, w + this.rangeN - 60);
    c.left = -ext; c.right = ext; c.top = ext; c.bottom = -ext; c.near = 0.5; c.far = this.rangeN;
    c.updateProjectionMatrix(); c.updateMatrixWorld(true);
    this.uniforms.uShNM.value.copy(BIAS).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    this.uniforms.uShInfo.value.z = 1 / (c.far - c.near);
    const r = this.renderer, prev = r.getRenderTarget();
    r.setRenderTarget(this.rtN); r.clear(); r.render(this.scene, c); if (this.dyn.children.length) r.render(this.dyn, c); r.setRenderTarget(prev);
  }
}

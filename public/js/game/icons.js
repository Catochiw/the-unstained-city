// Pictures of the items for the pack and the shop: each model rendered once under a fixed studio light, kept as a data URL.
import * as THREE from 'three';

const VIEW = {   // how each kind of thing is turned toward the camera: [rotation of the piece (x, y, z in degrees), margin]
  weapon: [[0, 12, -42], 1.04], shield: [[4, -28, 0], 1.22], helm: [[6, -32, 0], 1.18], armor: [[4, -26, 0], 1.12], ring: [[58, -24, 0], 1.25],
};

export class Icons {
  constructor(renderer, lib, size = 320) {
    this.r = renderer; this.lib = lib; this.size = size; this.cache = new Map();
    this.rt = new THREE.WebGLRenderTarget(size, size, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, samples: 4 });
    this.scene = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 50);
    const amb = new Float32Array(54), put = (c, d, v) => amb.set(v, (c * 6 + d) * 3);
    put(0, 2, [1.1, 1.15, 1.25]); put(0, 3, [0.16, 0.14, 0.12]); for (const d of [0, 1, 4, 5]) put(0, d, [0.46, 0.47, 0.5]); put(1, 0, [0.3, 0.22, 0.14]); put(1, 5, [0.12, 0.1, 0.09]);
    const v3 = (x, y, z) => ({ value: new THREE.Vector3(x, y, z) });
    this.set = { ...lib.lightSet(false), icon: true, override: { uSunDir: { value: new THREE.Vector3(-0.5, 0.62, 0.6).normalize() }, uSunColor: v3(4.4, 4.15, 3.8), uZenith: v3(0.7, 0.76, 0.9), uHorizon: v3(1.1, 1.04, 0.95), uGlow: v3(0, 0, 0), uGround: v3(0.1, 0.09, 0.085), uHalo: { value: 0 },
      uGainSky: v3(1, 1, 1), uGainSun: v3(1, 1, 1), uGainTorch: { value: 0 }, uEmitGain: { value: 1 }, uBaked: { value: 1 } } };
    this.set.uAmb.value.set(amb); this.set.uVis.value = 1;
    this.canvas = document.createElement('canvas'); this.canvas.width = this.canvas.height = size; this.ctx2 = this.canvas.getContext('2d'); this.px = new Uint8Array(size * size * 4);
  }
  /**
   * The picture of an item (a data URL), or null if its model is missing. Made on first asking and kept. Making one
   * means reading pixels back from the graphics card, which holds everything up for a few hundredths of a second —
   * so main.js has them all made while the game is still loading (see `warm`, and prewarm there), never during play.
   */
  get(item) {
    if (!item) return null; const have = this.cache.get(item.id); if (have !== undefined) return have;
    let url = null; try { url = this._make(item); } catch (e) { console.warn('icon', item.id, e); }
    this.cache.set(item.id, url); return url;
  }
  /**
   * Draw every one of these items once, unseen, in one go: their textures are sent to the graphics card and their
   * programs made there and then (the slow part of a first picture — a tenth of a second each), so that it can be
   * paid for while the game is still loading. After it, a picture costs next to nothing.
   */
  async warm(items) {
    const r = this.r, cam = this.cam, grps = [];
    // one of each kind of program is enough to have them made: items that share a model differ in colour (no new program),
    // unless their colours make something glow (a program of its own) — so one per model and per set of glowing parts
    const seen = new Set();
    for (const it of items) {
      if (!it) continue; const look = this.lib.itemLook(it), pal = (look.skin && look.skin.palette) || {}, key = look.model + '|' + Object.keys(pal).filter((k) => pal[k] && pal[k].emit).sort().join(',');
      if (seen.has(key)) continue; seen.add(key);
      const g = this.lib.build('item/' + look.model, this.set, false, look.skin); if (g) { grps.push(g); this.scene.add(g); }
    }
    if (!grps.length) return 0;
    try {
      if (this.lib.materials && this.lib.materials.ready) await this.lib.materials.ready();
      cam.left = -2; cam.right = 2; cam.top = 2; cam.bottom = -2; cam.position.set(0, 0, 20); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
      if (r.compileAsync) await r.compileAsync(this.scene, cam);
      const prev = r.getRenderTarget(), col = r.getClearColor(new THREE.Color()), al = r.getClearAlpha();
      r.setRenderTarget(this.rt); r.setClearColor(0x000000, 0); r.clear(); r.render(this.scene, cam); r.setClearColor(col, al); r.setRenderTarget(prev);
    } finally { for (const g of grps) this.scene.remove(g); }
    return grps.length;
  }
  _make(item) {
    const look = this.lib.itemLook(item), grp = this.lib.build('item/' + look.model, this.set, false, look.skin); if (!grp) return null;
    const m = this.lib.mesh('item/' + look.model), [rot, margin] = VIEW[item.slot] || VIEW.shield, D = Math.PI / 180;
    const c = new THREE.Vector3((m.lo[0] + m.hi[0]) / 2, (m.lo[1] + m.hi[1]) / 2, (m.lo[2] + m.hi[2]) / 2);
    const R = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rot[0] * D, rot[1] * D, rot[2] * D, 'ZYX')), M = R.clone().multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z));
    // fit: the turned bounding box against a square frame
    let ex = 0, ey = 0; const p = new THREE.Vector3();
    for (let i = 0; i < 8; i++) { p.set(i & 1 ? m.hi[0] : m.lo[0], i & 2 ? m.hi[1] : m.lo[1], i & 4 ? m.hi[2] : m.lo[2]).applyMatrix4(M); ex = Math.max(ex, Math.abs(p.x)); ey = Math.max(ey, Math.abs(p.y)); }
    const h = Math.max(ex, ey) * margin;
    grp.matrix.copy(M); grp.matrixWorld.copy(M); for (const ch of grp.children) ch.matrixWorld.copy(M); grp.matrixWorldNeedsUpdate = true;
    this.scene.add(grp);
    const cam = this.cam; cam.left = -h; cam.right = h; cam.top = h; cam.bottom = -h; cam.position.set(0, 0, 20); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
    const r = this.r, size = this.size, prev = r.getRenderTarget(), col = r.getClearColor(new THREE.Color()), al = r.getClearAlpha();
    try {
      r.setRenderTarget(this.rt); r.setClearColor(0x000000, 0); r.clear(); r.render(this.scene, cam);
      r.readRenderTargetPixels(this.rt, 0, 0, size, size, this.px);
    } finally { r.setClearColor(col, al); r.setRenderTarget(prev); this.scene.remove(grp); }
    const img = this.ctx2.createImageData(size, size), row = size * 4;
    for (let y = 0; y < size; y++) img.data.set(this.px.subarray((size - 1 - y) * row, (size - y) * row), y * row);
    this.ctx2.putImageData(img, 0, 0);
    return this.canvas.toDataURL('image/png');
  }
}

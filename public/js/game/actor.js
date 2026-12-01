// Things that move: loads the actor asset (rigid armour parts, item models) and the ambient probes, and shows a rig
// in the scene — lit from the probes around it, shadowed by the sun, casting its own shadow.
import * as THREE from 'three';
import { Rig } from './rig.js';
import { packIndex, packURL, fetchPacked, decodeMeshSet, fnv } from '../unpack.js';

let seq = 0;
const HEMI = (() => { const a = new Float32Array(54); for (let c = 0; c < 3; c++) for (let d = 0; d < 6; d++) { const v = c === 0 ? (d === 2 ? 0.5 : d === 3 ? 0.08 : 0.22) : c === 1 ? 0.06 : 0; a.set([v, v, v * 1.1], (c * 6 + d) * 3); } return a; })();

export class ActorLib {
  static async load(materials, shadows) {
    const bust = `?v=${Date.now()}`, get = (name) => ActorLib.fetchSet(name);
    const lib = new ActorLib(); lib.materials = materials; lib.shadows = shadows;
    lib.sets = (await Promise.all([get('actors'), get('actors_proxy')])).filter(Boolean);
    lib.probes = (await fetch(`assets/probes.json${bust}`).then((r) => (r.ok ? r.json() : { probes: [] })).catch(() => ({ probes: [] }))).probes.map((p) => ({ p: p.p, a: Float32Array.from([...p.sky, ...p.sun, ...p.torch]), vis: p.vis.reduce((s, v) => s + v, 0) / 6 }));
    lib.geo = new Map();
    return lib;
  }
  /**
   * One asset of meshes by its path under assets/ ('actors', 'foes/king', 'props/treasure') → { info, bin } or null: the
   * .json, and the .bin's bytes — read from the compact copy (assets/pack/) when the index has one made from this very
   * .json, decoded back into the .bin's own layout; from the .bin otherwise.
   */
  static async fetchSet(name) {
    const bust = `?v=${Date.now()}`;
    const [text, pack] = await Promise.all([fetch(`assets/${name}.json${bust}`).then((r) => (r.ok ? r.text() : null)).catch(() => null), packIndex()]);
    if (!text) return null;
    const info = JSON.parse(text), e = pack && pack.sets && pack.sets[name];
    if (e && e.src === fnv(text)) {
      try { return { info, bin: decodeMeshSet(await fetchPacked(packURL(e)), info, e.bin) }; } catch (err) { console.warn('packed', name, err); }
    }
    return { info, bin: await fetch(`assets/${name}.bin${bust}`).then((r) => r.arrayBuffer()) };
  }
  /** Load a foe's own asset (assets/foes/<kind>.*) if it is not in the library yet. Resolves true when its rig is available. */
  async loadFoe(kind) {
    if (this.rigDesc(kind)) return true; this._foes = this._foes || {};
    if (!this._foes[kind]) this._foes[kind] = (async () => { const s = await ActorLib.fetchSet(`foes/${kind}`); if (!s) return false; this.sets.push(s); return true; })();
    return this._foes[kind];
  }
  /** Load any asset of the same kind by its path under assets/ ('props/treasure'). Resolves true when its meshes are available. */
  async loadSet(path) {
    this._sets = this._sets || {};
    if (!this._sets[path]) this._sets[path] = (async () => { const s = await ActorLib.fetchSet(path); if (!s) return false; this.sets.push(s); return true; })();
    return this._sets[path];
  }
  /** How an item is shown: its own shape if the asset has it, else its stand-in model in the item's own colours. → { model, skin } */
  itemLook(it) { const own = !!it.shape && this.has('item/' + it.shape), pal = own ? it.shapePalette : it.palette; return { model: own ? it.shape : it.model, skin: pal ? { palette: pal, tag: it.id } : null }; }
  /** What an asset says about one of its props (a chest's hinge, …) or null. */
  propInfo(name) { for (const s of this.sets) if (s.info.props && s.info.props[name]) return s.info.props[name]; return null; }
  rigDesc(name) { for (const s of this.sets) if (s.info.rigs && s.info.rigs[name]) return { desc: s.info.rigs[name], set: s }; return null; }
  has(mesh) { return this.sets.some((s) => s.info.meshes[mesh]); }
  /** What the asset says about an item model (sword lengths, where a shield is held, …) or null. */
  itemInfo(model) { for (const s of this.sets) if (s.info.items && s.info.items[model]) return s.info.items[model]; return null; }
  /** The definition of a material carried by the asset, or null. */
  matDef(name) { for (const s of this.sets) if (s.info.mats && s.info.mats[name]) return s.info.mats[name]; return null; }
  get vmInfo() { for (const s of this.sets) if (s.info.vm) return s.info.vm; return null; }
  /** Geometry groups of a mesh: [{ mat, def, geometry }]. */
  mesh(name) {
    if (this.geo.has(name)) return this.geo.get(name);
    const set = this.sets.find((s) => s.info.meshes[name]); if (!set) return null;
    const im = set.info.meshes[name], bin = set.bin, out = [];
    for (const g of im.groups) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(bin, g.pos, g.nv * 3), 3));
      geo.setAttribute('aN', new THREE.BufferAttribute(new Int8Array(bin, g.nrm, g.nv * 4), 4, true));
      geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(bin, g.uv, g.nv * 2), 2));
      // per vertex: tint, openness (255 = open, 0 = buried in a recess), curvature (128 flat, above = a convex edge). Older assets carry the tint only.
      let m4;
      if (g.misc !== undefined) m4 = new Uint8Array(bin, g.misc, g.nv * 4);
      else { const tint = new Uint8Array(bin, g.tint, g.nv); m4 = new Uint8Array(g.nv * 4); for (let i = 0; i < g.nv; i++) { m4[i * 4] = tint[i]; m4[i * 4 + 1] = 255; m4[i * 4 + 2] = 128; } }
      geo.setAttribute('aM', new THREE.BufferAttribute(m4, 4, true));
      geo.setIndex(new THREE.BufferAttribute(g.i16 ? new Uint16Array(bin, g.idx, g.ni) : new Uint32Array(bin, g.idx, g.ni), 1));
      geo.boundingBox = new THREE.Box3(new THREE.Vector3(...im.lo), new THREE.Vector3(...im.hi)); geo.boundingSphere = geo.boundingBox.getBoundingSphere(new THREE.Sphere());
      out.push({ mat: g.mat, def: set.info.mats[g.mat] || { hex: '#888888', tile: [1, 1], kind: 'metal' }, geometry: geo });
    }
    const res = { groups: out, lo: im.lo, hi: im.hi }; this.geo.set(name, res); return res;
  }
  /** A light set for one moving thing: its own ambient cube, refreshed from the probes near `pos`. */
  lightSet(viewmodel = false) { return { id: ++seq, uAmb: { value: HEMI.slice() }, uVis: { value: 1 }, uHit: { value: 0 }, viewmodel, _t: new Float32Array(54), _v: 1, _init: false }; }
  /** Blend the probes nearest to pos into the set (smoothly over time). */
  light(set, pos, dt = 1) {
    const P = this.probes; if (!P.length) return;
    let b = [-1, -1, -1], bd = [1e9, 1e9, 1e9];
    for (let i = 0; i < P.length; i++) { const q = P[i].p, d = (q[0] - pos.x) ** 2 + (q[1] - pos.y) ** 2 * 2.5 + (q[2] - pos.z) ** 2; if (d < bd[2]) { let k = 2; while (k > 0 && d < bd[k - 1]) { bd[k] = bd[k - 1]; b[k] = b[k - 1]; k--; } bd[k] = d; b[k] = i; } }
    const t = set._t; t.fill(0); let ws = 0, vis = 0;
    for (let k = 0; k < 3; k++) { if (b[k] < 0) continue; const w = 1 / (bd[k] + 0.6); ws += w; vis += P[b[k]].vis * w; const a = P[b[k]].a; for (let i = 0; i < 54; i++) t[i] += a[i] * w; }
    // far from every probe: fall back toward a plain sky-and-ground wash
    const far = Math.min(1, Math.max(0, (Math.sqrt(bd[0]) - 9) / 9)), u = set.uAmb.value, k = set._init ? 1 - Math.exp(-dt * 6) : 1; set._init = true;
    // (set.unstain: the colour of the light around it does not take on this figure — the light keeps its strength and loses its hue.
    //  The king is the same cold white under the hall's torches as under the sky.)
    const un = set.unstain || 0;
    for (let i = 0; i < 54; i += 3) {
      let r = t[i] / ws * (1 - far) + HEMI[i] * far, g = t[i + 1] / ws * (1 - far) + HEMI[i + 1] * far, b = t[i + 2] / ws * (1 - far) + HEMI[i + 2] * far;
      if (un) { const l = 0.3 * r + 0.59 * g + 0.11 * b; r += (l * 0.95 - r) * un; g += (l * 0.99 - g) * un; b += (l * 1.09 - b) * un; }
      u[i] += (r - u[i]) * k; u[i + 1] += (g - u[i + 1]) * k; u[i + 2] += (b - u[i + 2]) * k;
    }
    set.uVis.value += ((vis / ws) * (1 - far) + far - set.uVis.value) * k;
  }
  /**
   * A mesh for the scene from a named model, in the given light set. `shadow`: also cast one. `skin`: { palette, tag } —
   * this one's own colours on the model's materials (an item that shares its model with another). Returns a Group.
   */
  build(name, set, shadow = false, skin = null) {
    const m = this.mesh(name); if (!m) return null;
    const grp = new THREE.Group(); grp.matrixAutoUpdate = false; grp.name = name; grp.userData.casters = [];
    for (const g of m.groups) {
      const pal = (skin && skin.palette) || set.palette, own = pal && pal[g.mat];
      const mesh = new THREE.Mesh(g.geometry, this.materials.get(g.mat, own ? { ...g.def, ...own } : g.def, set, own && skin ? skin.tag : '')); mesh.matrixAutoUpdate = false; mesh.frustumCulled = false; grp.add(mesh);
      if (shadow && !['cutout', 'glass', 'emit'].includes(g.def.kind)) grp.userData.casters.push(this.shadows.addDynamic(g.geometry));
    }
    return grp;
  }
}

/** Below this much sun seen by the probes about it, a thing casts no sun shadow (see Actor._shade). */
export const SUNLESS = 0.03;

/** A rig standing in the world. */
export class Actor {
  /** k: a further uniform scale on the rig as built (1 = as modelled). */
  constructor(lib, rigName, scene, k = 1, o = {}) {
    const r = lib.rigDesc(rigName); if (!r) throw new Error('no rig ' + rigName);
    this.lib = lib; this.rig = new Rig(r.desc, k); this.desc = this.rig.d; this.set = lib.lightSet(false); if (o.palette) this.set.palette = o.palette; if (o.unstain) this.set.unstain = o.unstain; this.group = new THREE.Group(); this.group.matrixAutoUpdate = false;   // palette: { material name: { color, rough, emit, wear, wearColor … } } — the same harness in other colours
    this.parts = r.desc.parts.map((p) => { const g = lib.build(p.mesh || `${rigName}/${p.name}`, this.set, true); if (g) this.group.add(g); return g; });
    scene.add(this.group); this.center = new THREE.Vector3(); this.lightT = 0; this.loose = null;
  }
  /** Pose the rig (see rig.js) and move the parts. */
  pose(p) { this.apply(this.rig.solve(p)); this.center.set(...this.rig.w.sternum); }
  /** Write a set of part matrices (16 floats each) to the meshes and their shadow casters. */
  apply(out) {
    for (let i = 0; i < this.parts.length; i++) {
      const g = this.parts[i]; if (!g) continue;
      g.matrix.fromArray(out, i * 16); g.matrixWorld.copy(g.matrix); g.matrixWorldNeedsUpdate = true;
      for (const c of g.children) c.matrixWorld.copy(g.matrix);
      for (const c of g.userData.casters) c.matrixWorld.copy(g.matrix);
    }
  }
  /** A point given in a part's own frame, in the world (as last posed). */
  point(part, q) { const i = this.rig.index[part], o = this.rig.out, k = i * 16; return [o[k] * q[0] + o[k + 4] * q[1] + o[k + 8] * q[2] + o[k + 12], o[k + 1] * q[0] + o[k + 5] * q[1] + o[k + 9] * q[2] + o[k + 13], o[k + 2] * q[0] + o[k + 6] * q[1] + o[k + 10] * q[2] + o[k + 14]]; }
  update(dt) { this.lightT -= dt; if (this.lightT <= 0) { this.lightT = 0.12; this.lib.light(this.set, this.center, 0.12); this._shade(); } }
  /**
   * Where the probes say no sun reaches (a cellar, a store cut into the rock), a figure casts no sun shadow. The live sun
   * is shadowed by maps that can let a low sun through a few metres of rock: there its shadow would lie across a sunless room.
   * (onShade: told whether its shadow is cast — for the cloth and whatever hangs from it, which cast their own.)
   */
  _shade() { const lit = this.set.uVis.value > SUNLESS; if (lit === this.lit) return; this.lit = lit; const on = this.group.visible && lit; for (const g of this.parts) if (g) for (const c of g.userData.casters) c.visible = on; if (this.onShade) this.onShade(on); }
  set visible(v) { this.group.visible = v; const on = v && this.lit !== false; for (const g of this.parts) if (g) for (const c of g.userData.casters) c.visible = on; if (this.onShade) this.onShade(on); }
  get visible() { return this.group.visible; }
}

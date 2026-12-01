// What the pilgrim sees of themself: the sword in the right hand, the shield on the left arm. Stances are written in the
// camera's frame (x right, y up, −z ahead) the same way the warden's are: where the grip is, which way the blade points.
import * as THREE from 'three';
import { V, Q, M3 } from './vec.js';
import { Rig, gripFrame } from './rig.js';
import { Trail } from './trail.js';
import { Track } from './motion.js';

// A stance of the sword hand: where the grip is and how the sword lies, and the same as a row of numbers
// (grip, blade direction, edge direction) for the curves that carry it between stances.
const P = (grip, blade, edge) => { const q = Q.look(V.norm(blade), edge); return { grip, q, row: Float64Array.from([...grip, ...Q.rot(q, [0, 1, 0]), ...Q.rot(q, [1, 0, 0])]) }; };
const mixRow = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
const LN2 = 0.6931471805599453;
const IDLE = P([0.25, -0.33, -0.5], [-0.2, 0.46, -0.87], [-0.5, -0.3, -0.8]);          // low on the right, the point up and well forward
const GUARD = P([0.33, -0.4, -0.44], [-0.1, 0.52, -0.85], [-0.5, -0.3, -0.8]);         // drawn back while the shield is up
const LOW = P([0.3, -0.6, -0.4], [0.05, 0.2, -0.98], [-0.6, 0, -0.8]);                // lowered (menus, casting)
// swings are named by the key: J sweeps to the left, L to the right, I rises, K falls. [wind, hit, through]
const SWING = {   // the point travels right across the middle of the view; the hand moves much less
  L: [P([0.0, -0.24, -0.42], [-0.8, 0.34, -0.5], [0.3, -0.3, -0.9]), P([0.16, -0.26, -0.5], [-0.22, 0.26, -0.94], [1, 0, -0.2]), P([0.36, -0.3, -0.46], [0.72, 0.1, -0.69], [0.5, 0, 0.87])],
  J: [P([0.42, -0.2, -0.4], [0.78, 0.36, -0.5], [-0.3, -0.3, -0.9]), P([0.2, -0.26, -0.5], [-0.12, 0.26, -0.96], [-1, 0, 0.1]), P([-0.1, -0.3, -0.46], [-0.8, 0.08, -0.6], [-0.5, 0, 0.87])],
  K: [P([0.26, 0.02, -0.36], [-0.1, 0.9, -0.42], [0, 0.4, -0.9]), P([0.18, -0.22, -0.5], [-0.2, 0.3, -0.93], [0, -1, -0.3]), P([0.14, -0.46, -0.5], [-0.14, -0.36, -0.92], [0, -0.9, 0.4])],
  I: [P([0.24, -0.5, -0.42], [-0.3, -0.42, -0.86], [0, 0.9, -0.4]), P([0.18, -0.3, -0.5], [-0.2, 0.22, -0.95], [0, 1, 0.2]), P([0.16, -0.08, -0.44], [-0.06, 0.86, -0.5], [0, 0.5, 0.87])],
};
// Where the sword is set to meet a blow, by where that blow comes from on the screen: upright on that side for a cut,
// across overhead for a chop, swept across the middle for a thrust, point down for a sweep at the legs. The foe's blade
// is stopped ON this one — the two swords are seen to meet.
const PARRY = {
  left: P([0.02, -0.34, -0.5], [-0.22, 0.9, -0.38], [-1, 0, 0.1]), right: P([0.3, -0.34, -0.5], [0.2, 0.9, -0.38], [1, 0, 0.1]),
  up: P([0.32, -0.06, -0.48], [-0.93, 0.25, -0.27], [0, 1, 0.2]), thrust: P([0.22, -0.3, -0.5], [-0.62, 0.5, -0.6], [-0.5, -0.6, 0.2]),
  down: P([0.24, -0.26, -0.5], [-0.5, -0.8, -0.33], [-0.8, 0.5, 0.1]),
};
// the strike of wrath: heaved up over the shoulder with both arms' worth of intent, and brought down through the foe
const WRATH = [P([0.3, 0, -0.36], [0.1, 0.92, 0.38], [0, 0.3, -0.95]), P([0.24, -0.02, -0.46], [-0.1, 0.8, -0.59], [0, -0.2, -0.98]), P([0.14, -0.28, -0.56], [-0.26, -0.18, -0.95], [0, -1, 0.2]),
  P([0.06, -0.5, -0.5], [-0.3, -0.72, -0.63], [0, -0.7, 0.7]), P([0.04, -0.54, -0.48], [-0.3, -0.78, -0.55], [0, -0.6, 0.8])].map((p) => p.row);
/** Seconds from the key to the moment the strike of wrath lands. */
export const WRATH_HIT = 0.3;
/** Seconds from the key press to the moment the blade is where the foe stands. */
export const SWING_HIT = 0.16;
// A swing is one movement: drawn back for an instant, through a middle that bends it into an arc, across the foe, on
// past them, and left hanging a little further still. A second swing begins from wherever the first one left the blade.
const T_WIND = 0.06, T_VIA = 0.112, T_THROUGH = 0.26, T_SETTLE = 0.37, BLADE_DRAG = 0.012;
for (const d of Object.keys(SWING)) {
  const [w, h, t] = SWING[d].map((p) => p.row), via = mixRow(w, h, 0.52); via[2] -= 0.03; via[1] += 0.015;          // the middle is carried a little out and up: an arc, not a chord
  SWING[d] = { wind: w, via, hit: h, through: t, settle: mixRow(h, t, 1.16) };
}
const SH_REST = { c: [-0.42, -0.56, -0.5], n: [-0.5, 0.16, -0.85], up: [0.1, 1, 0.08] }, SH_UP = { c: [-0.17, -0.3, -0.5], n: [0.12, 0.08, -1], up: [0.16, 1, 0.02] }, SH_LOW = { c: [-0.44, -0.8, -0.4], n: [-0.5, 0.3, -0.8], up: [0.1, 1, 0.1] };
const mixP = (a, b, t) => ({ grip: V.lerp(a.grip, b.grip, t), q: Q.slerp(a.q, b.q, t), row: mixRow(a.row, b.row, t) });
const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** A stand-in piece made of boxes, for when a model is missing: [[lo, hi, material], …]. */
function boxes(lib, set, list) {
  const grp = new THREE.Group(); grp.matrixAutoUpdate = false;
  for (const [lo, hi, mat, def] of list) {
    const g = new THREE.BoxGeometry(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]).translate((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2), n = g.attributes.normal, nv = n.count;
    const aN = new Int8Array(nv * 4), aM = new Uint8Array(nv * 4); for (let i = 0; i < nv; i++) { aN[i * 4] = n.getX(i) * 127; aN[i * 4 + 1] = n.getY(i) * 127; aN[i * 4 + 2] = n.getZ(i) * 127; aM[i * 4] = 128; aM[i * 4 + 1] = 255; aM[i * 4 + 2] = 255; }
    g.setAttribute('aN', new THREE.BufferAttribute(aN, 4, true)); g.setAttribute('aM', new THREE.BufferAttribute(aM, 4, true)); g.deleteAttribute('normal');
    const m = new THREE.Mesh(g, lib.materials.get(mat, def, set)); m.matrixAutoUpdate = false; m.frustumCulled = false; grp.add(m);
  }
  return grp;
}
const STEEL = { hex: '#8c9096', tile: [0.6, 0.6], kind: 'metal', tex: 'steel' }, BRONZE = { hex: '#8a6a3a', tile: [0.5, 0.5], kind: 'metal', tex: 'bronze' }, OAK = { hex: '#5a4630', tile: [0.8, 0.8], kind: 'wood', tex: 'oak' };

export class Viewmodel {
  constructor(lib, camera, scene) {
    this.lib = lib; this.cam = camera; this.scene = scene; this.set = lib.lightSet(true);
    this.root = new THREE.Group(); this.root.matrixAutoUpdate = false; scene.add(this.root);
    this.sw = null; this.sh = null; this.t = 0; this.anim = null; this.blockAmt = 0; this.low = 0; this.wantBlock = false; this.wantLow = false; this.shake = 0; this.kick = [0, 0, 0];
    this.row = Float64Array.from(IDLE.row); this.prevRow = Float64Array.from(IDLE.row); this.vel = new Float64Array(9); this.off = new Float64Array(9); this.offV = new Float64Array(9); this.hl = 0.13; this._tmp = new Float64Array(9); this.lagYaw = 0; this.lastYaw = null; this.lightT = 0; this.visible = false; this.bladeLen = 0.9; this.shieldOn = true;
    const vi = lib.vmInfo || {}, g = vi.grip || [0, 0.085, -0.035];
    this.hand = { R: { grip: g, axis: vi.axisR || [-1, 0, 0] }, L: { grip: [-g[0], g[1], g[2]], axis: vi.axisL || [1, 0, 0] } }; this.armLen = vi.armLen || 0.262; this.shGrip = null;
    this.parts = {};
    for (const n of ['handR', 'handL', 'armR', 'armL']) { const m = lib.build('vm/' + n, this.set); if (m) { this.parts[n] = m; this.root.add(m); } }
    this._m = new THREE.Matrix4(); this.tipW = new THREE.Vector3(); this.midW = new THREE.Vector3(); this.inW = new THREE.Vector3();
    this.trail = new Trail(scene, { viewmodel: true, color: [2.6, 2.45, 2.1], life: 0.12 }); this.trailing = false;
  }
  /** Show the worn sword and shield (model ids from the item data). */
  /** weapon, shield: model names; wSkin, sSkin: { palette, tag } — an item's own colours on its model, if it has any. */
  setGear(weapon, shield, wSkin = null, sSkin = null) {
    for (const k of ['sw', 'sh']) if (this[k]) { this.root.remove(this[k]); this[k] = null; }
    this.sw = this.lib.build('item/' + weapon, this.set, false, wSkin) || boxes(this.lib, this.set, [[[-0.022, 0.1, -0.004], [0.022, 0.92, 0.004], 'steel', STEEL], [[-0.09, 0.075, -0.012], [0.09, 0.1, 0.012], 'bronze', BRONZE], [[-0.013, -0.1, -0.013], [0.013, 0.075, 0.013], 'oak', OAK], [[-0.024, -0.14, -0.024], [0.024, -0.1, 0.024], 'bronze', BRONZE]]);
    const wi = this.lib.itemInfo(weapon), si = this.lib.itemInfo(shield); this.bladeLen = wi ? wi.length : 0.92; this.shGrip = si && si.grip ? { grip: si.grip, strap: si.strap } : null;
    this.sh = this.lib.build('item/' + shield, this.set, false, sSkin) || boxes(this.lib, this.set, [[[-0.26, -0.36, -0.02], [0.26, 0.36, 0.0], 'oak', OAK], [[-0.28, -0.38, 0.0], [0.28, 0.38, 0.012], 'bronze', BRONZE], [[-0.05, -0.05, 0.012], [0.05, 0.05, 0.05], 'steel', STEEL]]);
    this.root.add(this.sw); this.root.add(this.sh);
  }
  show(v) { this.visible = v; this.root.visible = v; this.trail.mesh.visible = v; }
  /**
   * Take up a movement: from where the sword is now, through the given stances at their times. Nothing jumps, because
   * the first key IS where it is; the speed it had is carried over and dies away (or is dropped, if it was stopped dead).
   */
  _start(kind, dir, keys, stop = false) {
    const times = [0, ...keys.map((k) => k[0])], rows = [Float64Array.from(this.row), ...keys.map((k) => k[1])];
    this.anim = { kind, dir, t: 0, track: new Track(times, rows), dur: times[times.length - 1] };
    for (let i = 0; i < 9; i++) { this.off[i] = 0; this.offV[i] = stop ? 0 : this.vel[i] * 0.6; }
  }
  /** Begin a swing toward J / L / I / K. */
  swing(dir) { const S = SWING[dir] || SWING.L; this._start('swing', dir, [[T_WIND, S.wind], [T_VIA, S.via], [SWING_HIT, S.hit], [T_THROUGH, S.through], [T_SETTLE, S.settle]]); }
  /** The swing was stopped (by the foe's guard): the blade stops dead and springs back the way it came. */
  recoil() { const a = this.anim; if (a && a.kind === 'swing') { const S = SWING[a.dir] || SWING.L; this._start('recoil', a.dir, [[0.08, mixRow(S.hit, S.wind, 0.6)], [0.24, mixRow(S.hit, S.wind, 0.42)]], true); } this.shake = 1; }
  /** A swing made to meet a blow that is in the air: the sword goes straight to where that blow will arrive, and waits for it. */
  guard(from) { const g = (PARRY[from] || PARRY.left).row; this._start('guard', null, [[0.085, g], [0.52, g], [0.76, mixRow(g, IDLE.row, 0.7)]]); }
  /** Steel met steel in a parry: the blade is held against the blow where it arrives, shoved a hand's breadth into it, then gives. */
  clash(from) {
    const g = (PARRY[from] || PARRY.left).row, push = Float64Array.from(g), back = Float64Array.from(g); push[2] -= 0.07; back[2] += 0.05; back[1] -= 0.02;
    this._start('clash', null, [[0.035, push], [0.13, back], [0.32, g], [0.54, mixRow(g, IDLE.row, 0.7)]], true); this.shake = 1.4;
  }
  /** The strike of wrath. */
  wrath() { this._start('wrath', 'K', [[0.13, WRATH[0]], [0.22, WRATH[1]], [WRATH_HIT, WRATH[2]], [0.42, WRATH[3]], [0.62, WRATH[4]]]); }
  hurt() { const d = Float64Array.from(this.row); d[0] += 0.06; d[1] -= 0.14; d[2] += 0.1; this._start('hurt', null, [[0.1, d], [0.3, mixRow(d, IDLE.row, 0.5)]], true); this.shake = 2; }
  jolt(k = 1) { this.shake = Math.max(this.shake, k); }
  block(on) { this.wantBlock = on; }
  lower(on) { this.wantLow = on; }
  /** For looking at a swing: freeze it `t` seconds in (null lets go). */
  debugSwing(dir, t) { if (t === null) { this.anim = null; return; } this.row.set(IDLE.row); this.swing(dir); this.anim.t = t; this.anim.hold = true; }
  get busy() { return !!this.anim && this.anim.t < 0.26; }

  _place(group, R, t) { if (!group) return; const e = this._m.elements; e[0] = R[0]; e[1] = R[1]; e[2] = R[2]; e[3] = 0; e[4] = R[3]; e[5] = R[4]; e[6] = R[5]; e[7] = 0; e[8] = R[6]; e[9] = R[7]; e[10] = R[8]; e[11] = 0; e[12] = t[0]; e[13] = t[1]; e[14] = t[2]; e[15] = 1;
    group.matrix.multiplyMatrices(this.cam.matrixWorld, this._m); group.matrixWorld.copy(group.matrix); group.matrixWorldNeedsUpdate = true; for (const c of group.children) c.matrixWorld.copy(group.matrix); }

  update(dt, player) {
    if (!this.visible || !this.sw) return;
    this.t += dt; this.lightT -= dt; if (this.lightT <= 0) { this.lightT = 0.15; this.lib.light(this.set, this.cam.position, 0.15); }
    this.blockAmt += ((this.wantBlock ? 1 : 0) - this.blockAmt) * Math.min(1, dt * 16); this.low += ((this.wantLow ? 1 : 0) - this.low) * Math.min(1, dt * 7);
    const base = mixP(mixP(IDLE, GUARD, this.blockAmt), LOW, this.low).row, a = this.anim, tg = this._tmp; let target = base;
    if (a) {
      if (!a.hold) a.t += dt;
      if (a.t >= a.dur && !a.hold) { this.anim = null; for (let i = 0; i < 9; i++) { this.off[i] = this.row[i] - base[i]; this.offV[i] = this.vel[i]; } }   // let go: it comes back to rest carrying what speed it had
      else { a.track.sample(a.t, tg, 0, 3); a.track.sample(a.t - BLADE_DRAG, tg, 3, 9); target = tg; }                                       // the blade trails the hand a little
    }
    if (dt > 0) { const y = 2 * LN2 / this.hl, e = Math.exp(-y * dt); for (let i = 0; i < 9; i++) { const x = this.off[i], v = this.offV[i]; if (x === 0 && v === 0) continue; const j = v + x * y; this.off[i] = e * (x + j * dt); this.offV[i] = e * (v - j * y * dt); } }
    const r = this.row; for (let i = 0; i < 9; i++) r[i] = target[i] + this.off[i];
    if (dt > 1e-5) for (let i = 0; i < 9; i++) { this.vel[i] = (r[i] - this.prevRow[i]) / dt; this.prevRow[i] = r[i]; }
    const p = { grip: [r[0], r[1], r[2]], q: Q.look(V.norm([r[3], r[4], r[5]]), [r[6], r[7], r[8]]) };
    // the body's motion carries into the hands
    const hs = player ? Math.hypot(player.vel.x, player.vel.z) : 0, bob = player ? player.bob : 0, amt = player ? player.bobAmt : 0;
    if (player) { if (this.lastYaw === null) this.lastYaw = player.yaw; let dy = player.yaw - this.lastYaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI; this.lastYaw = player.yaw; this.lagYaw += (Math.max(-0.12, Math.min(0.12, dy / Math.max(dt, 1e-3) * 0.02)) - this.lagYaw) * Math.min(1, dt * 9); }
    this.shake = Math.max(0, this.shake - dt * 7);
    const sk = this.shake * 0.012, off = [Math.sin(bob) * 0.012 * amt + this.lagYaw * 0.5 + (Math.random() - 0.5) * sk, Math.abs(Math.sin(bob)) * -0.014 * amt + Math.sin(this.t * 1.7) * 0.004 + (Math.random() - 0.5) * sk - (player && !player.onGround ? Math.max(-0.05, Math.min(0.05, player.vel.y * 0.012)) : 0), hs * 0.002];
    const grip = V.add(p.grip, off), Rw = M3.fromQ(p.q), wy = [Rw[3], Rw[4], Rw[5]];
    this._place(this.sw, Rw, grip);
    const elbowR = [0.46, -0.78, 0.02], hr = gripFrame(this.hand.R, grip, wy, elbowR);
    this._place(this.parts.handR, hr.R, hr.wrist);
    if (this.parts.armR) { const F = Rig.frame(elbowR, hr.wrist, [1, 0.2, 0.2]); this._place(this.parts.armR, F, hr.wrist); }
    // shield
    const sA = SH_REST, sB = SH_UP, k = this.blockAmt, lo = this.low, mix3 = (x, y, z, t, u) => V.lerp(V.lerp(x, y, t), z, u);
    const c = V.add(mix3(sA.c, sB.c, SH_LOW.c, k, lo), [off[0] * 0.8 - (this.anim && this.anim.kind === 'hurt' ? 0.05 : 0), off[1] * 0.8, 0]), n = V.norm(mix3(sA.n, sB.n, SH_LOW.n, k, lo));
    let up = mix3(sA.up, sB.up, SH_LOW.up, k, lo); up = V.norm(V.sub(up, V.mul(n, V.dot(up, n)))); const sx = V.cross(up, n);
    this._place(this.sh, [sx[0], sx[1], sx[2], up[0], up[1], up[2], n[0], n[1], n[2]], c); this.sh.visible = this.shieldOn;
    // the left hand holds the shield where the model says its grip is; the forearm lies along the strap behind it
    const sp = (q) => V.add(c, V.add(V.add(V.mul(sx, q[0]), V.mul(up, q[1])), V.mul(n, q[2])));
    const hc = this.shGrip ? V.add(sp(this.shGrip.grip), V.mul(n, -0.04)) : V.sub(V.add(c, V.mul(up, 0.02)), V.mul(n, 0.075));
    const along = this.shGrip && this.shGrip.strap ? V.norm(V.sub(sp(this.shGrip.strap), sp(this.shGrip.grip))) : V.mul(sx, 1);
    const elbowL = V.add(V.add(hc, V.mul(along, this.armLen + 0.06)), V.add(V.mul(n, -0.1), [0, -0.06, 0])), hl = gripFrame(this.hand.L, hc, up, elbowL);
    this._place(this.parts.handL, hl.R, hl.wrist);
    if (this.parts.armL) { const F = Rig.frame(elbowL, hl.wrist, [-1, 0.2, 0.2]); this._place(this.parts.armL, F, hl.wrist); }
    // where the blade is in the world (for sparks)
    this.tipW.set(grip[0] + wy[0] * this.bladeLen, grip[1] + wy[1] * this.bladeLen, grip[2] + wy[2] * this.bladeLen).applyMatrix4(this.cam.matrixWorld);
    this.inW.set(grip[0] + wy[0] * this.bladeLen * 0.45, grip[1] + wy[1] * this.bladeLen * 0.45, grip[2] + wy[2] * this.bladeLen * 0.45).applyMatrix4(this.cam.matrixWorld);
    // the streak of a swing
    const an = this.anim, cutting = !!an && ((an.kind === 'swing' && an.t > T_WIND * 0.6 && an.t < T_THROUGH + 0.04) || (an.kind === 'wrath' && an.t > 0.14 && an.t < 0.46));
    if (cutting) this.trail.push(this.inW, this.tipW); else if (this.trailing) this.trail.cut();
    this.trailing = cutting; this.trail.update(dt);
    this.midW.set(grip[0] + wy[0] * this.bladeLen * 0.6, grip[1] + wy[1] * this.bladeLen * 0.6, grip[2] + wy[2] * this.bladeLen * 0.6).applyMatrix4(this.cam.matrixWorld);
  }
}

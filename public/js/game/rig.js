// A suit of plate as a rig of rigid parts. Pure math (no three.js, no DOM) so the same code poses the warden in the
// browser and in the offline previews.
//
// The body is not key-framed joint by joint. A pose says where things ARE — where the feet stand, how the hips sit,
// how the chest turns, where the sword is and which way it points — and the limbs are solved to fit (two-bone IK).
// So feet stay planted while the body moves over them, and both gauntlets stay on the grip through a swing.
//
// Frames. World: y up. The figure at rest stands on the ground at the origin facing +Z; its right hand is on −X.
//   root   { pos:[x,y,z] ground point under the hips, yaw }       yaw 0 faces +Z, positive turns toward +X (its left)
//   hips   { off:[x,y,z] in the root frame (sway, crouch, lunge), rot: quat in the root frame (lean / turn of the pelvis) }
//   spine  quat, the chest relative to the pelvis                 head   quat, relative to the chest
//   weapon { pos:[x,y,z], rot: quat } in the CHEST frame, origin at the right shoulder line's middle (the "sternum"
//          point between the shoulders). The weapon frame has the blade along +Y and its edges toward ±X.
//   left   'weapon' (second hand on the grip) | { pos, rot, w } hand frame in the chest frame (wrist origin, fingers +Y, back +Z);
//          w (0..1, optional) blends it back onto the grip
//   feet   { R: { pos:[x,y,z] world ground point under the ankle, yaw (world), pitch (heel up), lift }, L: {...} }
// A part named 'offhand', if the rig has one, is whatever the left hand carries: it is drawn in the left hand's frame.
import { V, Q, M3 } from './vec.js';

/**
 * How a fist holds a haft. hand: { grip: centre of the closed fist in the hand frame, axis: the haft's direction there (toward the thumb) };
 * c: point of the haft held, haft: its direction (unit), toward: where the forearm comes from. Returns { R (columns X,Y,Z of the hand frame), wrist }.
 */
export function gripFrame(hand, c, haft, toward) {
  const sg = Math.sign(hand.axis[0]) || 1, X = V.mul(haft, sg);           // hand X is ± the haft
  let d = V.sub(toward, c); d = V.sub(d, V.mul(X, V.dot(d, X))); d = V.len(d) > 1e-5 ? V.norm(d) : V.norm(V.cross(X, [0, 1, 0]));
  const w = V.cross(X, d), gy = hand.grip[1], gz = hand.grip[2], n = Math.hypot(gy, gz) || 1;
  const Y = V.add(V.mul(d, -gy / n), V.mul(w, gz / n)), Z = V.cross(X, Y);
  const R = [X[0], X[1], X[2], Y[0], Y[1], Y[2], Z[0], Z[1], Z[2]];
  return { R, wrist: V.sub(c, M3.apply(R, hand.grip)) };
}

export class Rig {
  /** desc: the rig description from actors.json (already scaled); k: a further uniform scale applied to everything. */
  constructor(desc0, k = 1) {
    const mul = (v) => v.map((x) => x * k), obj = (o) => Object.fromEntries(Object.entries(o).map(([n, v]) => [n, Array.isArray(v) ? mul(v) : typeof v === 'number' ? v * k : v]));
    const desc = k === 1 ? desc0 : { ...desc0, scale: (desc0.scale || 1) * k, joints: obj(desc0.joints), len: obj(desc0.len), weapon: obj(desc0.weapon), hand: { ...desc0.hand, grip: mul(desc0.hand.grip) } };
    this.K = k; this.d = desc; const J = desc.joints; this.J = J;
    this.parts = desc.parts.map((p) => p.name);
    this.index = Object.fromEntries(this.parts.map((n, i) => [n, i]));
    this.out = new Float32Array(this.parts.length * 16);      // column-major 4×4 per part, world space
    const fr = (k) => { const a = desc.frames[k]; return [a[0], a[3], a[6], a[1], a[4], a[7], a[2], a[5], a[8]]; };   // row-major → our column layout
    this.F0 = {}; for (const k of Object.keys(desc.frames)) this.F0[k] = fr(k);
    this.len = desc.len;
    this.sternum = [0, (J.shR[1] + J.shL[1]) / 2, (J.shR[2] + J.shL[2]) / 2];
    // hand: where the closed fist holds a haft. The description gives the right hand; the left is its mirror.
    const g = desc.hand.grip, ax = desc.hand.axis;
    this.hand = { R: { grip: g, axis: desc.hand.axisR || ax }, L: { grip: [-g[0], g[1], g[2]], axis: desc.hand.axisL || [-ax[0], ax[1], ax[2]] } };
    this.hipH = J.hips[1];
    // world-space results worth reading back
    this.w = { hips: [0, 0, 0], chest: Q.ident(), pelvis: Q.ident(), sternum: [0, 0, 0], head: [0, 0, 0], weapon: { pos: [0, 0, 0], rot: Q.ident(), tip: [0, 0, 0], base: [0, 0, 0] },
      sh: { R: [0, 0, 0], L: [0, 0, 0] }, miss: { R: 0, L: 0 }, wr: { R: [0, 0, 0], L: [0, 0, 0] }, el: { R: [0, 0, 0], L: [0, 0, 0] }, kn: { R: [0, 0, 0], L: [0, 0, 0] }, an: { R: [0, 0, 0], L: [0, 0, 0] } };
  }

  static restPose(desc) {
    const J = desc.joints;
    return { root: { pos: [0, 0, 0], yaw: 0 }, hips: { off: [0, 0, 0], rot: Q.ident() }, spine: Q.ident(), head: Q.ident(),
      weapon: { pos: [-0.25, -0.55, 0.45], rot: Q.fromEuler(-0.5, 0, 0.2) }, left: 'weapon',
      feet: { R: { pos: [J.anR[0], 0, J.anR[2]], yaw: 0, pitch: 0, lift: 0 }, L: { pos: [J.anL[0], 0, J.anL[2]], yaw: 0, pitch: 0, lift: 0 } } };
  }

  _set(name, R, t) {
    const i = this.index[name]; if (i === undefined) return; const o = this.out, k = i * 16;
    const K = this.K;
    o[k] = R[0] * K; o[k + 1] = R[1] * K; o[k + 2] = R[2] * K; o[k + 3] = 0; o[k + 4] = R[3] * K; o[k + 5] = R[4] * K; o[k + 6] = R[5] * K; o[k + 7] = 0;
    o[k + 8] = R[6] * K; o[k + 9] = R[7] * K; o[k + 10] = R[8] * K; o[k + 11] = 0; o[k + 12] = t[0]; o[k + 13] = t[1]; o[k + 14] = t[2]; o[k + 15] = 1;
  }

  /** Two-bone IK. Returns { mid, end, bend } with `end` pulled in if the target is out of reach. */
  static ik(S, W, l1, l2, pole) {
    let d = V.sub(W, S), dist = V.len(d); const max = (l1 + l2) * 0.999, min = Math.abs(l1 - l2) + 1e-3;
    const dir = dist > 1e-6 ? V.mul(d, 1 / dist) : [0, -1, 0];
    dist = Math.min(max, Math.max(min, dist));
    const a = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    let bend = V.sub(pole, V.mul(dir, V.dot(pole, dir))); const bl = V.len(bend);
    bend = bl > 1e-5 ? V.mul(bend, 1 / bl) : V.norm(V.cross(dir, [0.3, 0.1, 0.9]));
    return { mid: V.add(V.add(S, V.mul(dir, a)), V.mul(bend, h)), end: V.add(S, V.mul(dir, dist)), bend };
  }
  /** Limb frame: Y along the bone, Z the bend direction made square to it. Columns X, Y, Z. */
  static frame(A, B, bend) { const Y = V.norm(V.sub(B, A)); let Z = V.sub(bend, V.mul(Y, V.dot(bend, Y))); Z = V.norm(Z); const X = V.cross(Y, Z); return [X[0], X[1], X[2], Y[0], Y[1], Y[2], Z[0], Z[1], Z[2]]; }

  /** Hand frame (columns X, Y, Z) for a fist of side `s` closed on a haft through `c` along `haft`, the wrist lying toward `toward`. */
  _grip(s, c, haft, toward) { return gripFrame(this.hand[s], c, haft, toward); }

  /** Solve a pose; fills this.out (one 4×4 per part) and this.w. */
  solve(p) {
    const J = this.J, w = this.w, L = this.len;
    const Ry = Q.fromAxis([0, 1, 0], p.root.yaw), qPel = Q.mul(Ry, p.hips.rot), qChest = Q.mul(qPel, p.spine), qHead = Q.mul(qChest, p.head);
    const Rpel = M3.fromQ(qPel), Rch = M3.fromQ(qChest), Rhd = M3.fromQ(qHead);
    // the ankles first: the hips may not sit higher than the legs can reach
    const an = {}, footR = {};
    for (const s of ['R', 'L']) {
      const f = p.feet[s], toe = L.footLen - L.footHeel;
      an[s] = [f.pos[0], f.pos[1] + L.ankle + (f.lift || 0) + Math.sin(Math.max(0, f.pitch || 0)) * toe * 0.9, f.pos[2]];
      footR[s] = M3.mul(M3.fromQ(Q.fromAxis([0, 1, 0], f.yaw || 0)), M3.fromQ(Q.fromAxis([1, 0, 0], f.pitch || 0)));
    }
    let hips = V.add(V.add(p.root.pos, Q.rot(Ry, p.hips.off)), [0, this.hipH, 0]);
    // (a foot in the air holds nothing down: a leg swinging through, left behind by a body that has sprung forward, is drawn in
    //  after the hip instead. And a planted foot may pull the hips down only so far — past that it is the foot that gives.)
    const hipsY0 = hips[1], maxDrop = 0.3 * this.hipH;
    for (let it = 0; it < 3; it++) {
      let drop = 0;
      for (const s of ['R', 'L']) {
        if ((p.feet[s].lift || 0) > 0.015) continue;
        const hj = V.add(hips, M3.apply(Rpel, V.sub(J['hip' + s], J.hips))), d = V.sub(an[s], hj), reach = (L.thigh + L.shin) * 0.992, dl = V.len(d);
        if (dl > reach) { // lower the hips until this leg reaches: solve along −y
          const hx = Math.hypot(d[0], d[2]), need = Math.sqrt(Math.max(0, reach * reach - hx * hx)); drop = Math.max(drop, (-d[1]) - need);
        }
      }
      drop = Math.min(drop, maxDrop - (hipsY0 - hips[1])); if (drop <= 1e-4) break; hips = [hips[0], hips[1] - drop, hips[2]];
    }
    w.hips = hips; w.pelvis = qPel; w.chest = qChest;
    this._set('pelvis', Rpel, hips);
    const waist = V.add(hips, M3.apply(Rpel, V.sub(J.waist, J.hips)));
    this._set('torso', Rch, waist);
    const neck = V.add(waist, M3.apply(Rch, V.sub(J.neck, J.waist)));
    this._set('head', Rhd, neck); w.head = V.add(neck, M3.apply(Rhd, [0, 0.16 * (this.d.scale || 1), 0]));
    const chestPt = (j) => V.add(waist, M3.apply(Rch, V.sub(j, J.waist)));
    const st = chestPt(this.sternum); w.sternum = st;
    // the sword, then the hands that hold it
    const wq = Q.mul(qChest, p.weapon.rot), Rw = M3.fromQ(wq), wp = V.add(st, M3.apply(Rch, p.weapon.pos)), wy = [Rw[3], Rw[4], Rw[5]];
    this._set('weapon', Rw, wp);
    w.weapon.pos = wp; w.weapon.rot = wq; w.weapon.tip = V.add(wp, V.mul(wy, this.d.weapon.length)); w.weapon.base = V.add(wp, V.mul(wy, this.d.weapon.guard || 0.1));
    const fwd = [Rch[6], Rch[7], Rch[8]], side = [Rch[0], Rch[1], Rch[2]], up = [Rch[3], Rch[4], Rch[5]];
    for (const s of ['R', 'L']) {
      const sg = s === 'R' ? -1 : 1, sh = chestPt(J['sh' + s]); w.sh[s] = sh;
      let hf;
      if (s === 'R') hf = this._grip('R', wp, wy, sh);
      else if (p.left === 'weapon') hf = this._grip('L', V.sub(wp, V.mul(wy, this.d.weapon.grip2)), wy, sh);
      else {   // a free hand; `w` (0..1) is how far it has closed on the grip again
        const R = M3.fromQ(Q.mul(qChest, p.left.rot)); hf = { R, wrist: V.add(st, M3.apply(Rch, p.left.pos)) }; const lw = p.left.w || 0;
        if (lw > 0.001) { const g = this._grip('L', V.sub(wp, V.mul(wy, this.d.weapon.grip2)), wy, sh); hf = { R: M3.fromQ(Q.slerp(Q.fromM3(hf.R), Q.fromM3(g.R), lw)), wrist: V.lerp(hf.wrist, g.wrist, lw) }; }
      }
      // elbows hang down and out, a little back
      const pole = V.add(V.add(V.mul(side, sg * 0.75), V.mul(up, -0.85)), V.mul(fwd, -0.45));
      const k = Rig.ik(sh, hf.wrist, L.upper, L.fore, pole);
      const Fu = Rig.frame(sh, k.mid, k.bend), Ff = Rig.frame(k.mid, k.end, k.bend);
      const Ru = M3.mul(Fu, M3.transpose(this.F0['upper' + s])), Rf = M3.mul(Ff, M3.transpose(this.F0['fore' + s]));
      this._set('upper' + s, Ru, sh); this._set('fore' + s, Rf, k.mid);
      this._set('elbow' + s, M3.fromQ(Q.nlerp(Q.fromM3(Ru), Q.fromM3(Rf), 0.5)), k.mid);
      this._set('pauldron' + s, M3.fromQ(Q.nlerp(qChest, Q.fromM3(Ru), 0.34)), sh);
      // if the arm could not reach, the hand stays on the end of the arm rather than floating
      this._set('hand' + s, hf.R, k.end); if (s === 'L') { this._set('offhand', hf.R, k.end); w.off = { R: hf.R, pos: k.end }; const oh = this.d.offhand; if (oh && oh.kind === 'blade') { const o = V.add(k.end, M3.apply(hf.R, V.mul(oh.origin, this.K))), a = M3.apply(hf.R, oh.axis); w.offBlade = { base: V.add(o, V.mul(a, (oh.guard || 0.05) * this.K)), tip: V.add(o, V.mul(a, oh.length * this.K)) }; }
        else if (oh && oh.mouth) w.offBlade = { base: k.end.slice(), tip: V.add(k.end, M3.apply(hf.R, V.mul(oh.mouth, this.K))) }; }      // (a bell, a lantern: from the fist to its mouth)   // what the left hand carries (a shield, a second blade) rides in its frame
      w.wr[s] = k.end; w.el[s] = k.mid; w.miss[s] = V.dist(hf.wrist, k.end);   // miss: how far short of its hold the arm fell
    }
    // legs
    const pf = [Rpel[6], Rpel[7], Rpel[8]];
    for (const s of ['R', 'L']) {
      const sg = s === 'R' ? -1 : 1, hj = V.add(hips, M3.apply(Rpel, V.sub(J['hip' + s], J.hips))), fy = p.feet[s].yaw || 0;
      // the knee points where the foot points, pulled a little toward where the pelvis faces
      const pole = V.norm(V.add(V.add([Math.sin(fy), 0, Math.cos(fy)], V.mul(pf, 0.6)), [0, 0.15, 0]));
      const k = Rig.ik(hj, an[s], L.thigh, L.shin, pole);
      const Ft = Rig.frame(hj, k.mid, k.bend), Fs = Rig.frame(k.mid, k.end, k.bend);
      const Rt = M3.mul(Ft, M3.transpose(this.F0['thigh' + s])), Rs = M3.mul(Fs, M3.transpose(this.F0['shin' + s]));
      this._set('thigh' + s, Rt, hj); this._set('shin' + s, Rs, k.mid);
      this._set('knee' + s, M3.fromQ(Q.nlerp(Q.fromM3(Rt), Q.fromM3(Rs), 0.5)), k.mid);
      this._set('foot' + s, footR[s], k.end); w.kn[s] = k.mid; w.an[s] = k.end; void sg;
    }
    return this.out;
  }
}

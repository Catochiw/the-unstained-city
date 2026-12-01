// The pilgrim's swords and shields. In a fight they are held a forearm's length from the eye, so each is made as the
// thing itself: a blade is a flat with a fuller or a ridge, bevels ground down to an edge a hair wide, a guard with
// shaped quillons, a grip of cord under leather between two ferrules, a pommel with the tang peened over a block.
// Each sword has a silhouette of its own and one idea in its metal.
//
// Frames (the runtime depends on them):
//   weapons   grip centre at the origin (the middle of the fist), blade along +Y, edges toward ±X, flats toward ±Z
//   shields   centre at the origin, face toward +Z, up +Y; arm strap and hand grip on the back (info.strap, info.grip)
import { Mesh } from '../lib/mesh.js';
import { add, sub, mul, dot, cross, norm, len, lerp, mix, clamp, smooth, T, S, RX, RY, RZ, X, PI, TAU, DEG } from '../lib/math.js';
import { BOX, lin1, shell, bead, rivet, bentTube, surfBar, surfNormal } from '../kit/statue-lib.js';
import { uvMap } from './gear.js';
import { shieldRelief as o_shieldRelief } from '../kit/statue.js';

const D = DEG, taper = (keys) => { const f = lin1(keys); return (s) => f(s)[0]; };
/** Wear bake for a thing held in the hand: its edges are a few millimetres wide, not centimetres. */
export const HAND_WEAR = { R: 0.01, curv: { spread: 0.0035 } };

/* ───────────────────────────── blades ───────────────────────────── */

/**
 * Section of a double-edged blade with flat faces: from each flat a ground bevel runs to the edge, and the edge itself is a
 * second, steeper bevel. q: w (half width) · t (half thickness) · bw (half width of the flat) · ew (width of the edge bevel) ·
 * te (half thickness where it begins) · fw, fd (half width and depth of the fuller) · cx
 */
function ringFlat(q, y) {
  const { w, t, cx = 0 } = q, bw = Math.min(q.bw ?? w * 0.72, w - 2e-4), ew = Math.min(q.ew ?? 0.0022, (w - bw) * 0.6), te = Math.min(q.te ?? t * 0.4, t), we = w - ew;
  const f = Math.min(q.fw || 0, bw * 0.92), fd = q.fd || 0, b = t - fd, sm = t - fd * 0.78;
  const top = [[w, 0], [we, te], [bw, t], [f, t], [f * 0.5, sm], [0, b], [-f * 0.5, sm], [-f, t], [-bw, t], [-we, te]];
  return [...top.map(([x, z]) => [cx + x, y, z]), ...top.map(([x, z]) => [cx - x, y, -z])];
}
/** Section with a medial ridge, its four faces ground a little hollow. q: w, t, ew, te, hollow, cx. */
function ringRidge(q, y) {
  const { w, t, cx = 0 } = q, ew = Math.min(q.ew ?? 0.0018, w * 0.3), te = Math.min(q.te ?? t * 0.22, t), we = w - ew, hz = t * (0.56 - (q.hollow ?? 0.12));
  const top = [[w, 0], [we, te], [w * 0.5, hz], [0, t], [-w * 0.5, hz], [-we, te]];
  return [...top.map(([x, z]) => [cx + x, y, z]), ...top.map(([x, z]) => [cx - x, y, -z])];
}
/** Single-edged section: the edge at +X (cx + wp), a flat back at −X (cx − wn), a groove near the back. */
function ringBack(q, y) {
  const { wp, wn, t, cx = 0, fd = 0 } = q, xs = cx - wn, W = Math.max(1e-5, cx + wp - xs), at = (f) => xs + W * f, ew = Math.min(q.ew ?? 0.0025, W * 0.2), te = Math.min(q.te ?? t * 0.3, t);
  const top = [[cx + wp, 0], [cx + wp - ew, te], [at(0.52), t * 0.96], [at(0.36), t], [at(0.29), t - fd * 0.6], [at(0.22), t - fd], [at(0.15), t - fd * 0.6], [at(0.08), t], [xs, t * 0.8]];
  return [...top.map(([x, z]) => [x, y, z]), ...top.slice().reverse().map(([x, z]) => [x, y, -z])];
}
/** A skin lying a hair above part of each flat (the blackened fuller, an inlay, a vein of fire). strip(s) → [[x, z], …] from +X to −X, or null where there is none. */
function skin(m, mat, strip, ss, by, L, lift = 0.0003) {
  for (const sd of [1, -1]) {
    let run = [];
    const flush = () => { if (run.length > 1) m.loft(mat, run, { uv: BOX, closed: false, flip: sd > 0, crease: 20 }); run = []; };
    for (const s of ss) { const p = strip(s); if (!p) { flush(); continue; } run.push(p.map(([x, z]) => [x, by + s * L, sd * (z + lift)])); }
    flush();
  }
}
const fullerStrip = (sec, on) => (s) => { if (on(s) < 0.25) return null; const q = sec(s), f = Math.min(q.fw, (q.bw ?? q.w * 0.72) * 0.92) * 0.96, t = q.t, fd = q.fd, cx = q.cx || 0; return [[cx + f, t - fd * 0.03], [cx + f * 0.5, t - fd * 0.78], [cx, t - fd], [cx - f * 0.5, t - fd * 0.78], [cx - f, t - fd * 0.03]]; };

/* ───────────────────────────── furniture ───────────────────────────── */

/** A bar along X lofted through stations [x, ry, rz, dy, dz]. sides 4 = diamond section, 8 = octagon. */
function barX(m, mat, st, y0, o = {}) {
  const n = o.sides ?? 8, rings = st.map(([x, ry, rz, dy = 0, dz = 0]) => Array.from({ length: n }, (_, k) => { const a = (k + (n === 4 ? 0 : 0.5)) / n * TAU; return [x, y0 + dy + Math.cos(a) * ry, dz + Math.sin(a) * rz]; }));
  m.loft(mat, rings, { uv: BOX, capStart: true, capEnd: true, crease: o.crease ?? 26 });
}
const mirrorSt = (half) => [...half.map((q) => [-q[0], ...q.slice(1)]), ...half.slice(0, -1).reverse()];   // half: tip → centre (x ≥ 0 descending)
/** Something turned about the Y axis: prof [[r, y], …] bottom → top; o.flat presses it oval (z), o.seg its facets. */
function turned(m, mat, prof, o = {}) {
  const g = new Mesh().lathe(mat, prof, { seg: o.seg ?? 18, uv: BOX, crease: o.crease ?? 30 });
  if (o.flat) g.deform((q) => [q[0], q[1], q[2] * o.flat]);
  m.add(g, o.at ? T(...o.at) : null);
}
/**
 * A grip from y0 (pommel end) to y1 (guard end): a wooden core bound with cord and covered in leather, so the cord shows as fine
 * turns; risers stand proud of it; a ferrule closes each end. o: r, oval, risers [t…], turns (count), amp, mat, ferrule (material | null)
 */
function gripOf(m, y0, y1, o = {}) {
  const r = o.r ?? 0.0128, n = (o.turns ?? 30) * 2, amp = o.amp ?? 0.0006, risers = o.risers || [], p = [[0, y0]];
  for (let i = 0; i <= n; i++) { const t = i / n; let rr = r * (0.92 + 0.14 * Math.sin(PI * mix(0.12, 0.88, t))) + (i % 2 ? amp : 0); for (const c of risers) rr += 0.0021 * Math.max(0, 1 - Math.abs(t - c) / 0.03); p.push([rr, mix(y0, y1, t)]); }
  p.push([0, y1]);
  turned(m, o.mat || 'grip_brown', p, { seg: 14, flat: o.oval ?? 0.84, crease: 60 });
  if (o.ferrule !== null) for (const [y, k] of [[y0 + 0.0035, 1.0], [y1 - 0.0035, 1.02]]) {     // a ring of twisted wire at each end
    const g = new Mesh().lathe(o.ferrule || 'gripwire', [[r * 0.9, -0.0034], [r * 0.9 + 0.002, -0.0022], [r * 0.9 + 0.0029, 0], [r * 0.9 + 0.002, 0.0022], [r * 0.9, 0.0034]].map(([a, b]) => [a * k, b]), { seg: 14, uv: BOX, crease: 34 });
    g.deform((q) => { const a = Math.atan2(q[2], q[0]), kk = 1 + 0.035 * Math.cos(7 * a + q[1] * 900); return [q[0] * kk, q[1], q[2] * kk * (o.oval ?? 0.84)]; }); m.add(g, T(0, y, 0));
  }
}
/** A wheel pommel seen face-on from ±Z, centred at height y, with a sunk face and a raised hub; the tang is peened over a block beneath it. */
function wheelPommel(m, mat, y, R, th, o = {}) {
  const pr = [[0, -th], [R * 0.3, -th], [R * 0.36, -th * 0.8], [R * 0.52, -th * 0.62], [R * 0.84, -th * 0.62], [R * 0.9, -th * 0.78], [R, -th * 0.5], [R, th * 0.5], [R * 0.9, th * 0.78], [R * 0.84, th * 0.62], [R * 0.52, th * 0.62], [R * 0.36, th * 0.8], [R * 0.3, th], [0, th]];
  m.add(new Mesh().lathe(mat, pr, { seg: o.seg ?? 24, uv: BOX, crease: 26 }), X(T(0, y, 0), RX(PI / 2)));
  peen(m, o.peen || mat, y - R);
  if (o.boss) for (const sd of [-1, 1]) rivet(m, o.boss, [0, y, sd * th * 0.98], [0, 0, sd], R * 0.2, { h: R * 0.16, seg: 8 });
}
/** The peen: a small faceted block at the very end, the tang hammered flat over it. yTop: where it sits against the pommel. */
function peen(m, mat, yTop, k = 1) {
  turned(m, mat, [[0, yTop - 0.0105 * k], [0.0032 * k, yTop - 0.0105 * k], [0.0046 * k, yTop - 0.0085 * k], [0.0066 * k, yTop - 0.007 * k], [0.0074 * k, yTop - 0.002 * k], [0.0066 * k, yTop + 0.002]], { seg: 6, crease: 24 });
}
/** The block at the cross (écusson): chamfered, with a low ridge on each face. */
function ecusson(m, mat, y0, y1, hx, hz, ch = 0.0034) { m.box(mat, [-hx, y0, -hz], [hx, y1, hz], { ch }); }

/**
 * Assemble a sword. o: gy (grip centre → underside of the guard) · gh (height of the guard's block) · lo (grip centre → pommel end of the grip) ·
 * blade {L, ring(s) → section points, ss, mat} · skins [{mat, strip}] · guard(m, gy) · grip {…gripOf options} · pommel(m, yTop) → its length below the grip
 */
function sword(o) {
  const m = new Mesh(), gy = o.gy ?? 0.068, by = gy + (o.gh ?? 0.016), b = o.blade, lo = o.lo ?? 0.058;
  const ss = b.ss || [0, 0.02, 0.045, 0.07, 0.12, 0.2, 0.3, 0.4, 0.5, 0.56, 0.61, 0.66, 0.72, 0.8, 0.86, 0.9, 0.93, 0.955, 0.975, 0.99, 1];
  m.loft(b.mat, ss.map((s) => b.ring(s, by + s * b.L)), { uv: BOX, capStart: true, capEnd: true, crease: 14 });
  for (const k of o.skins || []) skin(m, k.mat, k.strip, ss, by, b.L, k.lift);
  o.guard(m, gy);
  gripOf(m, -lo, gy + 0.003, o.grip || {});
  const pl = o.pommel(m, -lo);
  return { mesh: m, info: { length: +(by + b.L).toFixed(4), guard: +gy.toFixed(4), pommel: +(lo + pl).toFixed(4), bladeLen: b.L }, wear: HAND_WEAR };
}

export function weapon(id) {
  switch (id) {
    // ── the old warden's arming sword: a broad plain blade, fullered two thirds of its length; a straight cross whose arms
    //    swell and are cut off square; cord and worn leather; a wheel for a pommel. Its idea: honest steel, used.
    case 'w_warden': {
      const L = 0.79, w = taper([[0, 0.0278], [0.05, 0.027], [0.55, 0.0228], [0.8, 0.0182], [0.92, 0.012], [0.972, 0.0058], [1, 0.0006]]), th = taper([[0, 0.0048], [0.6, 0.0036], [0.93, 0.0019], [1, 0.0006]]);
      const fl = (s) => smooth(0, 0.02, s) * smooth(0.67, 0.57, s);
      const sec = (s) => { const W = w(s), t = th(s), sharp = smooth(0.015, 0.07, s); return { w: W, t, bw: W * mix(0.9, 0.7, sharp), ew: mix(0.0006, 0.0024, sharp) * Math.min(1, W / 0.012), te: mix(t * 0.8, Math.min(t * 0.5, 0.0019), sharp), fw: W * 0.3, fd: t * 0.46 * fl(s) }; };
      return sword({
        blade: { L, mat: 'blade_worn', ring: (s, y) => ringFlat(sec(s), y) }, skins: [{ mat: 'blade_fuller', strip: fullerStrip(sec, fl) }],
        guard: (m, y) => {
          barX(m, 'hiltiron', mirrorSt([[0.101, 0.0066, 0.006], [0.0995, 0.0086, 0.0078], [0.09, 0.0088, 0.0078], [0.076, 0.0064, 0.006], [0.05, 0.0062, 0.0058], [0.024, 0.0074, 0.0068], [0, 0.0084, 0.0078]]), y + 0.0078);
          ecusson(m, 'hiltiron', y - 0.004, y + 0.018, 0.0172, 0.0108);
          for (const sd of [-1, 1]) rivet(m, 'gripwire', [0, y + 0.0078, sd * 0.0108], [0, 0, sd], 0.0034, { seg: 6 });
        },
        grip: { r: 0.0128, risers: [0.16, 0.5, 0.84], mat: 'grip_brown', ferrule: 'gripwire' },
        pommel: (m, yt) => { turned(m, 'hiltiron', [[0.0108, yt - 0.007], [0.0132, yt - 0.0045], [0.0132, yt - 0.001], [0.0118, yt + 0.001]], { seg: 14, flat: 0.86 }); wheelPommel(m, 'hiltiron', yt - 0.006 - 0.0255, 0.0255, 0.0112); return 0.006 + 0.051 + 0.0105; },
      });
    }
    // ── the bridge-ferrier: short and very broad, a wide shallow fuller; its guard is one bridge spike driven through the tang —
    //    a rose head at one end, the point at the other; tarred cord for a grip. Its idea: a tool of the river, river-dark.
    case 'w_ferry': {
      const L = 0.66, w = taper([[0, 0.041], [0.04, 0.0405], [0.68, 0.038], [0.84, 0.032], [0.93, 0.021], [0.975, 0.01], [1, 0.0008]]), th = taper([[0, 0.0054], [0.7, 0.0042], [0.95, 0.0022], [1, 0.0007]]);
      const fl = (s) => smooth(0, 0.03, s) * smooth(0.82, 0.7, s);
      const sec = (s) => { const W = w(s), t = th(s), sharp = smooth(0.02, 0.08, s); return { w: W, t, bw: W * mix(0.92, 0.78, sharp), ew: mix(0.0006, 0.0026, sharp) * Math.min(1, W / 0.012), te: mix(t * 0.8, Math.min(t * 0.5, 0.002), sharp), fw: W * 0.5, fd: t * 0.4 * fl(s) }; };
      return sword({
        gh: 0.02, blade: { L, mat: 'blade_river', ring: (s, y) => ringFlat(sec(s), y) }, skins: [{ mat: 'blade_fuller', strip: fullerStrip(sec, fl) }],
        guard: (m, y) => {
          // the spike: square in section, set on its corner, tapering from the head to the point
          barX(m, 'gauntsteel', [[-0.108, 0.0012, 0.0012], [-0.09, 0.0046, 0.0046], [-0.03, 0.0082, 0.0082], [0.05, 0.0096, 0.0096], [0.07, 0.0096, 0.0096]], y + 0.0098, { sides: 4, crease: 30 });
          m.add(new Mesh().lathe('gauntsteel', [[0, 0], [0.0128, 0], [0.02, 0.004], [0.02, 0.0082], [0.0112, 0.016], [0, 0.018]], { seg: 6, uv: BOX, crease: 20 }), X(T(0.068, y + 0.0098, 0), RZ(-PI / 2)));     // the rose head
          ecusson(m, 'hiltiron', y - 0.003, y + 0.0215, 0.0215, 0.0128, 0.004);
          for (const sd of [-1, 1]) rivet(m, 'gauntsteel', [0, y + 0.0098, sd * 0.0128], [0, 0, sd], 0.0036, { seg: 6 });
        },
        grip: { r: 0.0138, risers: [0.12, 0.5, 0.88], mat: 'grip_black', amp: 0.0009, turns: 22, ferrule: 'hiltiron' },
        pommel: (m, yt) => { turned(m, 'hiltiron', [[0, yt - 0.05], [0.0062, yt - 0.05], [0.0094, yt - 0.045], [0.0176, yt - 0.04], [0.0236, yt - 0.028], [0.0216, yt - 0.012], [0.016, yt - 0.004], [0.014, yt], [0, yt]], { seg: 8, crease: 22, flat: 0.8 }); peen(m, 'gauntsteel', yt - 0.05); return 0.0605; },
      });
    }
    // ── the ember falchion: single-edged, heavy-backed, swelling to a clipped point; the steel is scorched dark and a vein of
    //    dull fire lies in the groove under its back. S-shaped guard, a hooked cap of latten. Its idea: a blade that has not cooled.
    case 'w_ember': {
      const L = 0.72, wp = taper([[0, 0.028], [0.35, 0.034], [0.66, 0.046], [0.8, 0.047], [0.88, 0.041], [0.94, 0.03], [0.98, 0.0165], [1, 0.0062]]);
      const wn = taper([[0, 0.0125], [0.8, 0.0125], [0.86, 0.011], [0.92, 0.0062], [0.97, -0.001], [1, -0.0056]]);   // the clip: the back sweeps in to meet the edge at the point
      const th = taper([[0, 0.006], [0.7, 0.0048], [0.9, 0.0031], [1, 0.0007]]), fl = (s) => smooth(0.03, 0.08, s) * smooth(0.76, 0.64, s);
      const sec = (s) => ({ wp: wp(s), wn: wn(s), t: th(s) * (s > 0.93 ? mix(1, 0.4, (s - 0.93) / 0.07) : 1), fd: th(s) * 0.42 * fl(s), cx: 0.004, ew: 0.0028 * Math.min(1, wp(s) / 0.02) });
      const ss = [0, 0.03, 0.06, 0.1, 0.2, 0.3, 0.4, 0.5, 0.58, 0.64, 0.7, 0.76, 0.82, 0.86, 0.9, 0.93, 0.955, 0.975, 0.99, 1];
      const vein = (s) => { if (fl(s) < 0.5) return null; const q = sec(s), xs = q.cx - q.wn, W = q.cx + q.wp - xs, at = (f) => xs + W * f, t = q.t, fd = q.fd; return [[at(0.275), t - fd * 0.7], [at(0.22), t - fd], [at(0.165), t - fd * 0.7]]; };
      return sword({
        blade: { L, mat: 'blade_ember', ring: (s, y) => ringBack(sec(s), y), ss }, skins: [{ mat: 'ember_vein', strip: vein, lift: 0.00035 }],
        guard: (m, y) => {   // S-curved: the forward quillon turns up along the edge, the back one down toward the hand; each ends in a knop
          barX(m, 'hiltiron', [[-0.066, 0.0038, 0.0036, -0.024], [-0.062, 0.0072, 0.0064, -0.018], [-0.056, 0.0076, 0.0068, -0.014], [-0.04, 0.006, 0.0058, -0.004], [-0.016, 0.0074, 0.007, 0], [0.016, 0.0074, 0.007, 0], [0.046, 0.006, 0.0058, 0.006], [0.066, 0.0076, 0.0068, 0.02], [0.073, 0.0072, 0.0064, 0.027], [0.077, 0.0038, 0.0036, 0.033]], y + 0.0078);
          ecusson(m, 'hiltiron', y - 0.003, y + 0.018, 0.018, 0.0118);
          for (const sd of [-1, 1]) rivet(m, 'gauntbrass', [0.002, y + 0.0078, sd * 0.0118], [0, 0, sd], 0.0042, { seg: 8 });
        },
        grip: { r: 0.0134, risers: [0.5], mat: 'grip_black', ferrule: 'gauntbrass' },
        pommel: (m, yt) => {   // a hooked cap of latten leaning toward the edge
          const g = new Mesh().lathe('gauntbrass', [[0, -0.036], [0.0082, -0.036], [0.0162, -0.029], [0.0198, -0.017], [0.0172, -0.0045], [0.0142, 0], [0, 0]], { seg: 12, uv: BOX, crease: 26 });
          g.deform((q) => [q[0] + (q[1] < -0.004 ? -q[1] * 0.26 : 0), q[1], q[2] * 0.8]); m.add(g, T(0, yt, 0));
          const pk = new Mesh(); peen(pk, 'hiltiron', 0); m.add(pk, T(0.0094, yt - 0.036, 0)); return 0.0465;
        },
      });
    }
    // ── Rimeoath: long, narrow and stiff, a ridge from guard to point and a needle of a point; the steel is frosted pale and only the
    //    edges are bright. Long slender quillons with a knop at each end, a blue stone at the cross, a grip of white hide and silver wire.
    case 'w_rime': {
      const L = 0.93, w = taper([[0, 0.0245], [0.04, 0.0238], [0.3, 0.02], [0.7, 0.0126], [0.92, 0.0056], [1, 0.0004]]), th = taper([[0, 0.0058], [0.5, 0.0048], [0.9, 0.0028], [1, 0.0006]]);
      const sec = (s) => { const W = w(s), sharp = smooth(0.02, 0.07, s); return { w: W, t: th(s), ew: mix(0.0005, 0.002, sharp) * Math.min(1, W / 0.01), te: th(s) * mix(0.6, 0.2, sharp), hollow: 0.13 * sharp }; };
      return sword({
        gy: 0.07, lo: 0.064, blade: { L, mat: 'blade_rime', ring: (s, y) => ringRidge(sec(s), y), ss: [0, 0.02, 0.045, 0.07, 0.14, 0.24, 0.34, 0.44, 0.54, 0.64, 0.72, 0.8, 0.86, 0.91, 0.945, 0.97, 0.988, 1] },
        guard: (m, y) => {
          barX(m, 'hiltsilver', mirrorSt([[0.125, 0.002, 0.002, 0.0125], [0.1225, 0.0052, 0.005, 0.012], [0.118, 0.0064, 0.0062, 0.011], [0.113, 0.0052, 0.005, 0.0098], [0.109, 0.0034, 0.0034, 0.009], [0.05, 0.0046, 0.0044, 0.0018], [0, 0.0064, 0.006, 0]]), y + 0.0068);
          ecusson(m, 'hiltsilver', y - 0.004, y + 0.017, 0.014, 0.0102, 0.0036);
          for (const sd of [-1, 1]) { rivet(m, 'gem_blue', [0, y + 0.0068, sd * 0.0102], [0, 0, sd], 0.0056, { h: 0.0052, seg: 10 }); const pts = [], nn = []; for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; pts.push([Math.cos(a) * 0.0064, y + 0.0068 + Math.sin(a) * 0.0064, sd * 0.0104]); nn.push([0, 0, sd]); } bead(m, 'hiltsilver', pts, nn, 0.001, { seg: 4, loop: true }); }
          // the rain-guard: a tongue of leather lapping over the mouth of the scabbard
          m.extrude('grip_pale', [[-0.0148, 0], [0.0148, 0], [0.0148, 0.03], [0, 0.047], [-0.0148, 0.03]].map((q) => [q[0], q[1] + y + 0.012]), [], -0.0082, 0.0082, { crease: 20 });
        },
        grip: { r: 0.0122, risers: [0.5], mat: 'grip_pale', amp: 0.0005, turns: 36, oval: 0.86, ferrule: 'hiltsilver' },
        pommel: (m, yt) => { turned(m, 'hiltsilver', [[0, yt - 0.054], [0.0056, yt - 0.054], [0.0082, yt - 0.049], [0.0148, yt - 0.042], [0.0188, yt - 0.028], [0.0168, yt - 0.0115], [0.0124, yt - 0.003], [0.012, yt], [0, yt]], { seg: 8, crease: 22 }); peen(m, 'hiltsilver', yt - 0.054, 0.9); return 0.0635; },
      });
    }
    // ── the Vesper sword of state: a bright blade with gold laid in a fuller that runs nearly its whole length; a broad gilded
    //    cross whose arms end in trefoils; a grip bound in gold wire; a lobed pommel set with a yellow stone. Its idea: ceremony, kept bright.
    case 'w_vesper': {
      const L = 0.875, w = taper([[0, 0.032], [0.04, 0.0312], [0.72, 0.0288], [0.86, 0.0268], [0.93, 0.0212], [0.975, 0.0112], [1, 0.0008]]), th = taper([[0, 0.0052], [0.8, 0.004], [0.97, 0.0021], [1, 0.0006]]);
      const fl = (s) => smooth(0, 0.03, s) * smooth(0.9, 0.8, s);
      const sec = (s) => { const W = w(s), t = th(s), sharp = smooth(0.02, 0.07, s); return { w: W, t, bw: W * mix(0.9, 0.72, sharp), ew: mix(0.0006, 0.0022, sharp) * Math.min(1, W / 0.012), te: mix(t * 0.8, Math.min(t * 0.5, 0.0019), sharp), fw: W * 0.2, fd: t * 0.36 * fl(s) }; };
      return sword({
        gy: 0.07, gh: 0.02, lo: 0.06, blade: { L, mat: 'blade_bright', ring: (s, y) => ringFlat(sec(s), y), ss: [0, 0.02, 0.045, 0.07, 0.12, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.78, 0.84, 0.88, 0.91, 0.935, 0.957, 0.975, 0.99, 1] },
        skins: [{ mat: 'hiltgold', strip: fullerStrip(sec, fl) }],
        guard: (m, y) => {
          // quillons of lozenge section — a ridge down the middle of each face, the edges drawn thin — widening to trefoils; a lozenge boss at the cross
          const up = [[0, 0.0078], [0.03, 0.0072], [0.086, 0.0086], [0.095, 0.0132], [0.101, 0.0198], [0.109, 0.0198], [0.115, 0.0134], [0.121, 0.0127], [0.129, 0.0168], [0.137, 0.0137], [0.143, 0.0062], [0.1445, 0.0008]];
          const tz = (x) => mix(0.006, 0.0038, smooth(0.02, 0.125, x)) * mix(1, 0.4, smooth(0.137, 0.1445, x));
          barX(m, 'hiltgold', mirrorSt(up.slice().reverse().map(([x, h]) => [x, h, tz(x)])), y + 0.0095, { sides: 4, crease: 14 });
          for (const sd of [-1, 1]) { m.add(new Mesh().lathe('hiltgold', [[0, 0], [0.013, 0], [0.01, 0.004], [0.0048, 0.0072], [0, 0.008]], { seg: 4, uv: BOX, crease: 20 }), X(T(0, y + 0.0095, sd * 0.0046), RX(sd * PI / 2), RY(PI / 4)));
            for (const sx of [-1, 1]) rivet(m, 'gem_yellow', [sx * 0.105, y + 0.0095, sd * (tz(0.105) - 0.0006)], [0, 0, sd], 0.0042, { h: 0.004, seg: 8 }); }
          ecusson(m, 'hiltgold', y - 0.004, y + 0.004, 0.0195, 0.0115, 0.003);
        },
        grip: { r: 0.0122, mat: 'gripwire_gold', amp: 0.0008, turns: 44, oval: 0.86, ferrule: 'hiltgold' },
        pommel: (m, yt) => {   // lobed: a faceted body between two collars, pressed flat, a yellow stone on each face
          turned(m, 'hiltgold', [[0, yt - 0.056], [0.005, yt - 0.056], [0.0064, yt - 0.051], [0.0114, yt - 0.048], [0.024, yt - 0.0375], [0.0276, yt - 0.027], [0.024, yt - 0.0165], [0.0128, yt - 0.006], [0.0138, yt - 0.003], [0.0128, yt], [0, yt]], { seg: 10, crease: 22, flat: 0.72 });
          for (const sd of [-1, 1]) rivet(m, 'gem_yellow', [0, yt - 0.027, sd * 0.0196], [0, 0, sd], 0.0072, { h: 0.0058, seg: 10 });
          peen(m, 'hiltgold', yt - 0.056, 0.85); return 0.065;
        },
      });
    }
    // ── Eclipse: a black blade waisted like a leaf, its fuller a groove that gives back no light, and round all of it an edge
    //    ground pale. A crescent for a guard, horns toward the point, hairlined in gold with a violet stone at its heart; an open ring for a pommel.
    case 'w_eclipse': {
      const L = 0.86, w = taper([[0, 0.0275], [0.04, 0.027], [0.12, 0.024], [0.38, 0.026], [0.62, 0.032], [0.78, 0.0295], [0.9, 0.019], [0.965, 0.0084], [1, 0.0005]]), th = taper([[0, 0.0056], [0.6, 0.0048], [0.9, 0.0028], [1, 0.0006]]);
      const fl = (s) => smooth(0, 0.04, s) * smooth(0.84, 0.72, s);
      const sec = (s) => { const W = w(s), t = th(s), sharp = smooth(0.02, 0.07, s); return { w: W, t, bw: W * mix(0.9, 0.66, sharp), ew: mix(0.0006, 0.0028, sharp) * Math.min(1, W / 0.012), te: mix(t * 0.8, Math.min(t * 0.5, 0.002), sharp), fw: W * 0.34, fd: t * 0.52 * fl(s) }; };
      return sword({
        gy: 0.07, gh: 0.013, lo: 0.06, blade: { L, mat: 'blade_black', ring: (s, y) => ringFlat(sec(s), y), ss: [0, 0.02, 0.04, 0.07, 0.12, 0.2, 0.29, 0.38, 0.47, 0.55, 0.62, 0.7, 0.78, 0.84, 0.9, 0.935, 0.965, 0.985, 1] },
        skins: [{ mat: 'blackmatte', strip: fullerStrip(sec, fl) }],
        guard: (m, y) => {
          const R = 0.071, cy0 = y + 0.065, half = 62, n = 28, T0 = 0.0205, outer = [], inner = [];
          for (let i = 0; i <= n; i++) { const d = -half + 2 * half * i / n, a = (270 + d) * D, tk = T0 * Math.max(0, 1 - (d / half) ** 2) ** 0.8; outer.push([Math.cos(a) * R, cy0 + Math.sin(a) * R]); if (i > 0 && i < n) inner.push([Math.cos(a) * (R - tk), cy0 + Math.sin(a) * (R - tk)]); }
          m.extrude('hiltblack', [...outer, ...inner.reverse()], [], -0.006, 0.006, { crease: 26 });
          const rim = outer.map((q) => [q[0], q[1], 0]);
          bead(m, 'hiltgold', rim, rim.map((q) => [q[0], q[1] - cy0, 0]), 0.0015, { seg: 5 });
          ecusson(m, 'hiltblack', y - 0.004, y + 0.015, 0.016, 0.0108, 0.0036);
          for (const sd of [-1, 1]) rivet(m, 'gem_violet', [0, y + 0.0045, sd * 0.0108], [0, 0, sd], 0.0056, { h: 0.005, seg: 10 });
        },
        grip: { r: 0.0124, mat: 'grip_black', amp: 0.0006, turns: 30, oval: 0.86, risers: [0.3, 0.7], ferrule: 'hiltgold' },
        pommel: (m, yt) => {   // an open ring: the sun with its heart bitten out
          const R = 0.0215, r = 0.0064, fr = [], n = 28;
          for (let i = 0; i < n; i++) { const a = i / n * TAU; fr.push({ p: [Math.cos(a) * R, yt - R - 0.004 + Math.sin(a) * R, 0], n: [Math.cos(a), Math.sin(a), 0], b: [0, 0, 1] }); }
          const pr = []; for (let k = 0; k < 8; k++) { const a = k / 8 * TAU + PI / 8; pr.push([Math.cos(a) * r, Math.sin(a) * r * 0.9]); }
          m.sweep('hiltblack', pr, fr, { closed: true, loop: true, uv: BOX, crease: 30 });
          turned(m, 'hiltblack', [[0, yt - 0.008], [0.0108, yt - 0.008], [0.0128, yt - 0.003], [0.0124, yt], [0, yt]], { seg: 10, crease: 30 });
          return 2 * R + 0.012;
        },
      });
    }
    default: throw new Error('no such weapon ' + id);
  }
}

/* ───────────────────────────── shields ───────────────────────────── */
// In a fight the pilgrim looks at the BACK of their shield: the boards, the handle in their fist, the pad their forearm
// lies on, the strap buckled over it. The face is for the shop and for whoever stands in front of it.

const tintAll = (mesh, k) => { for (const p of mesh.parts.values()) p.K.fill(k, 0, p.n); return mesh; };
/** A curved board as a thick shell, face toward +Z. xl(v), xr(v): left / right edge at v (0 top … 1 bottom); faceZ(x, y). */
function board(m, mat, H, xl, xr, faceZ, t, o = {}) {
  const nu = o.nu ?? 10, nv = o.nv ?? 14, top = H / 2, v0 = o.v0 ?? 0, v1 = o.v1 ?? 1, warp = o.warp || ((q) => q);
  const f = (u, vv) => { const v = warp(v0 + (v1 - v0) * vv), y = top - v * H, a = xl(v), b = Math.max(a, xr(v)), x = a + (b - a) * u; return [x, y, faceZ(x, y)]; };
  return shell(m, mat, nu, nv, f, t, { flip: true, crease: o.crease ?? 30 });
}
/** The same surface as a skin of paint or hide lying on the face (one-sided). inset: how far it stops short of the edges. */
function facing(m, mat, H, xl, xr, faceZ, o = {}) {
  const nu = o.nu ?? 10, nv = o.nv ?? 14, top = H / 2, v0 = o.v0 ?? 0, v1 = o.v1 ?? 1, warp = o.warp || ((q) => q), ins = o.inset ?? 0.0015, lift = o.lift ?? 0.0007;
  m.grid(mat, nu, nv, (u, vv) => { const v = warp(v0 + (v1 - v0) * vv), y = top - v * H, a = xl(v) + ins, b = Math.max(a, xr(v) - ins), x = a + (b - a) * u; return [x, y, faceZ(x, y) + lift]; }, { uv: BOX, crease: 30, flip: true });
}
/** The outline of a board as a closed loop of mid-thickness points with outward normals (for rims). Flat ends are followed too. */
function outlineOf(H, half, faceZ, t, n = 26, warp = (q) => q) {
  const top = H / 2, R = [], xy = [];
  for (let i = 0; i <= n; i++) { const v = warp(i / n); R.push([half(v), top - v * H]); }
  if (half(0) > 1e-3) { const k = Math.max(2, Math.round(half(0) / 0.045)); for (let i = -k + 1; i < k; i++) xy.push([half(0) * i / k, top]); }
  xy.push(...R);
  if (half(1) > 1e-3) { const k = Math.max(2, Math.round(half(1) / 0.045)); for (let i = k - 1; i > -k; i--) xy.push([half(1) * i / k, top - H]); }
  xy.push(...R.slice().reverse().map(([x, y]) => [-x, y]));
  const q = xy.filter((p, i) => { const o = xy[(i + xy.length - 1) % xy.length]; return Math.hypot(p[0] - o[0], p[1] - o[1]) > 1e-4; }), mm = q.length;
  const pts = q.map(([x, y]) => [x, y, faceZ(x, y) - t / 2]);
  const nrm = q.map((p, i) => { const a = q[(i + mm - 1) % mm], b = q[(i + 1) % mm]; return norm([-(b[1] - a[1]), b[0] - a[0], 0]); });
  return { pts, nrm };
}
/** A strap lying on (or arching off) the back, along a path of points; flat, w wide. */
function strapOn(m, mat, pts, zEnd, w = 0.011, th = 0.0022) { bentTube(m, mat, 8, pts, () => [w, th, 4], zEnd, { crease: 40 }); }
/** A buckle of latten round a strap at p: a frame in the plane across the strap (along `across`, standing off along `off`), and its tongue. */
function buckle(m, p, across, off, w = 0.024, h = 0.0085) {
  const along = norm(cross(across, off)), c = Math.min(w, h) * 0.35, loop = [], nn = [];
  for (const [a, b] of [[-w + c, -h], [w - c, -h], [w, -h + c], [w, h - c], [w - c, h], [-w + c, h], [-w, h - c], [-w, -h + c]]) { loop.push(add(p, add(add(mul(across, a), mul(along, b)), mul(off, 0.0026)))); nn.push(off); }
  bead(m, 'gauntbrass', loop, nn, 0.0018, { seg: 4, loop: true });
  bead(m, 'gauntbrass', [add(p, add(mul(along, -h), mul(off, 0.004))), add(p, add(mul(along, h * 1.1), mul(off, 0.004)))], [off, off], 0.0012, { seg: 4 });
}
/**
 * What is on the back of a shield: a handle for the fist on two iron staples, a quilted rest for the forearm, and the strap
 * (enarme) that buckles over it. zb(x, y): the back surface. gx, gy: the handle; sx: the strap. Returns {grip, strap} for the runtime,
 * whose fist closes 4 cm behind `grip`.
 */
function fittings(m, zb, o) {
  const { gx, gy, sx } = o, HZ = 0.06, zh = zb(gx, gy) - HZ, dir = Math.sign(sx - gx) || 1;
  // the handle: a bar bound in leather cord
  { const p = [[0, -0.058]]; for (let i = 0; i <= 28; i++) p.push([0.0118 * (0.94 + 0.1 * Math.sin(PI * i / 28)) + (i % 2 ? 0.0006 : 0), mix(-0.056, 0.056, i / 28)]); p.push([0, 0.058]);
    turned(m, 'gauntleather', p, { seg: 10, crease: 60, at: [gx, gy, zh] }); }
  for (const sy of [-1, 1]) {
    bentTube(m, 'hiltiron', 6, [[gx, gy + sy * 0.07, zb(gx, gy + sy * 0.07) + 0.001], [gx, gy + sy * 0.07, zh + 0.022], [gx, gy + sy * 0.066, zh + 0.006], [gx, gy + sy * 0.054, zh]], () => [0.0046, 0.0046, 2.4], [0, 0, -1], { crease: 40 });
    const zz = zb(gx, gy + sy * 0.07); m.box('hiltiron', [gx - 0.011, gy + sy * 0.07 - 0.011, zz - 0.0022], [gx + 0.011, gy + sy * 0.07 + 0.011, zz + 0.001], { ch: 0.0012 });
  }
  // the rest for the forearm: quilted leather stuffed with tow
  if (o.pad !== false) {
    const x0 = gx + dir * 0.034, x1 = sx + dir * 0.062, ya = gy - 0.085, yb = gy + 0.05;
    // (one skin, sewn down to the board all round its edge)
    const f = (u, v) => { const x = mix(x0, x1, u), y = mix(ya, yb, v), e = Math.min(u, 1 - u, v, 1 - v), pil = (0.5 - 0.5 * Math.cos(TAU * 3 * u)) ** 0.7 * (0.5 - 0.5 * Math.cos(TAU * 2 * v)) ** 0.7; return [x, y, zb(x, y) - 0.0004 - (0.004 + 0.0085 * pil) * smooth(0, 0.09, e)]; };
    m.grid('shieldpad', 14, 10, f, { uv: BOX, crease: 50, flip: dir > 0 });
  }
  // the strap over the forearm. The runtime (viewmodel.js) carries the elbow 10 cm off the board and 6 cm low, so at the strap the
  // forearm's axis is ~12 cm behind the board and 3 cm below the handle: the loop is cut to go round it there.
  { const stand = o.stand ?? 0.186, hl = 0.082, cy = gy - 0.028, n = 16, pts = [];
    for (let i = 0; i <= n; i++) { const a = PI * i / n, y = cy - Math.cos(a) * hl; pts.push([sx, y, zb(sx, y) - 0.002 - Math.sin(a) ** 0.62 * stand]); }
    strapOn(m, 'gauntleather', pts, [0, 1, 0], 0.019, 0.0026);
    for (const sy of [-1, 1]) { const y = cy + sy * hl, zz = zb(sx, y); m.box('hiltiron', [sx - 0.012, y - 0.01, zz - 0.0056], [sx + 0.012, y + 0.01, zz - 0.0034], { ch: 0.001 }); rivet(m, 'gripwire', [sx, y, zz - 0.0056], [0, 0, -1], 0.004, { seg: 6 }); }
    const k = 3, a = PI * k / n, p = pts[k], tng = norm(sub(pts[k + 1], pts[k - 1])), off = norm(cross([1, 0, 0], tng)); void a;
    buckle(m, p, [1, 0, 0], dot(off, [0, 0, -1]) < 0 ? mul(off, -1) : off); }
  return { grip: [gx, gy, zh + 0.04], strap: [sx, gy, zh + 0.04] };
}
/** Points of nails clenched over on the back. */
const clench = (m, pts, zb) => { for (const [x, y] of pts) rivet(m, 'hiltiron', [x, y, zb(x, y) - 0.0004], [0, 0, -1], 0.0038, { h: 0.0026, seg: 5 }); };
/** The city's charge — a bell within a ring — in low relief on a face. cm: material, h: reference height. */
function bellCharge(cm, h, faceZ, cy = 0.035 * h, o = {}) {
  const c = new Mesh(), rh = (o.relief ?? 0.019) * h, sink = 0.004 * h;
  const ringOn = (cx, cyy, R, t, hh, seg) => {
    const frames = []; for (let i = 0; i < seg; i++) { const a = i / seg * TAU; frames.push({ p: [cx + R * Math.cos(a), cyy + R * Math.sin(a), 0], n: [Math.cos(a), Math.sin(a), 0], b: [0, 0, 1] }); }
    c.sweep(cm, [[t, -sink], [t, hh * 0.45], [t * 0.55, hh], [-t * 0.55, hh], [-t, hh * 0.45], [-t, -sink]], frames, { closed: true, loop: true, uv: BOX, crease: 34 });
  };
  ringOn(0, cy, 0.268 * h, 0.021 * h, rh, 32);
  const Hb = 0.3 * h, Rb = 0.132 * h, by = cy - 0.165 * h, kz = 0.21 * (o.relief ?? 0.019) / 0.019;
  const prof = [[0.9, 0], [0.99, 0.02], [1, 0.05], [0.95, 0.082], [0.99, 0.096], [0.915, 0.13], [0.83, 0.19], [0.71, 0.3], [0.61, 0.44], [0.545, 0.59], [0.5, 0.71], [0.545, 0.732], [0.485, 0.79], [0.445, 0.85], [0.365, 0.905], [0.25, 0.94], [0, 0.958]].map(([r, y]) => [r * Rb, y * Hb]);
  const halfOf = (profile, x0, y0) => {
    const b = new Mesh().lathe(cm, [[0, profile[0][1]], ...profile], { seg: 10, a0: 0, a1: PI, uv: BOX, crease: 30 });
    b.deform((p) => [p[0], p[1], p[2] * kz]); c.add(b, T(x0, y0, -sink));
  };
  halfOf(prof, 0, by);
  halfOf([[0.2, -0.2], [0.26, -0.15], [0.2, -0.08], [0.09, -0.04], [0.085, 0.01]].map(([r, y]) => [r * Rb, y * Hb]), 0, by);   // clapper
  ringOn(0, by + Hb * 0.958 + 0.021 * h, 0.024 * h, 0.0085 * h, rh * 0.8, 12);                                                    // crown loop
  c.subdivide(0.06 * h);
  c.deform((p) => [p[0], p[1], p[2] + faceZ(p[0], p[1])]);
  return c;
}

export function shield(id) {
  const m = new Mesh();
  switch (id) {
    // ── the old plank shield: four oak planks, one split from the top by an old blow, under two iron bands; painted long ago —
    //    a red pale on a bone field — and bound round the edge in rawhide. Behind: two battens, the clenched nails, a guige.
    case 's_plank': {
      const W = 0.25, H = 0.62, t = 0.016, half = (v) => W * (v < 0.3 ? 1 : Math.cos(((v - 0.3) / 0.7) * PI / 2) ** 0.78);
      const faceZ = (x) => 0.03 * (1 - (x / W) ** 2), zb = (x) => faceZ(x) - t, nb = (x) => norm([-2 * 0.03 * x / (W * W), 0, -1]);
      const gap = 0.0016, b0 = -0.084, b1 = 0.084, xs = 0.158, split = (v) => 0.012 * Math.max(0, 1 - v / 0.27) ** 1.15;
      const vAt = (x) => { let lo = 0.3, hi = 1; for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (half(mid) > x) lo = mid; else hi = mid; } return lo; };
      const planks = [[(v) => -half(v), () => b0 - gap, 108, vAt(-b0 + gap + 0.004), 'paint_bone'], [(v) => Math.max(-half(v), b0 + gap), (v) => Math.min(half(v), b1 - gap), 150, vAt(0.004), 'paint_red'],
        [() => b1 + gap, (v) => Math.min(half(v), xs - split(v) / 2 - 0.0004), 126, vAt(b1 + gap + 0.004), 'paint_bone'], [(v) => xs + split(v) / 2 + 0.0004, (v) => half(v), 132, vAt(xs + 0.005), 'paint_bone']];
      for (const [xl, xr, k, v1, paint] of planks) { const q = new Mesh(); board(q, 'shieldoak', H, xl, xr, faceZ, t, { nu: 4, nv: 14, crease: 34, v1 }); m.add(tintAll(q, k)); const p = new Mesh(); facing(p, paint, H, xl, xr, faceZ, { nu: 4, nv: 14, v1: v1 - 0.004 }); m.add(tintAll(p, k)); }
      // the joints between the planks are not daylight: a dark line of old glue lies in each
      for (const [xj, v1] of [[b0, vAt(-b0 + 0.006)], [b1, vAt(b1 + 0.006)]]) for (const sd of [1, -1]) m.grid('hiltblack', 1, 8, (u, v) => { const y = H / 2 - mix(0.002, v1, v) * H, x = xj + (u - 0.5) * 2.4 * gap; return [x, y, faceZ(x) - t * 0.5 + sd * 0.0001]; }, { uv: BOX, flip: sd > 0 });
      // iron bands across the face, nailed through and clenched behind
      const nails = [];
      for (const [y, hw] of [[0.175, 0.021], [-0.07, 0.019]]) {
        const v = (H / 2 - y) / H, xe = half(v) - 0.004;
        surfBar(m, 'hiltiron', (sv, wl) => { const x = mix(-xe, xe, sv); return { p: [x, y + wl, faceZ(x) + 0.0006], n: norm([2 * 0.03 * x / (W * W), 0, 1]) }; }, 12, hw, 0.0036, { sink: 0.002 });
        for (const x of [-0.21, -0.125, -0.042, 0.042, 0.125, 0.21]) if (Math.abs(x) < xe - 0.012) { rivet(m, 'gripwire', [x, y, faceZ(x) + 0.004], [0, 0, 1], 0.0068, { h: 0.0058, seg: 6 }); nails.push([x, y]); }
      }
      clench(m, nails, zb);
      // the edge bound in rawhide, stitched through
      { const ol = outlineOf(H, half, faceZ, t, 26); bead(m, 'shieldhide', ol.pts, ol.nrm, 0.0094, { seg: 6, loop: true, flat: 0.62 }); }
      // battens behind, following the curve of the board
      for (const y of [0.165, -0.115]) {
        const v = (H / 2 - y) / H, xe = half(v) - 0.03, q = new Mesh();
        surfBar(q, 'shieldoak', (sv, wl) => { const x = mix(-xe, xe, sv); return { p: [x, y + wl, zb(x)], n: nb(x) }; }, 10, 0.017, 0.011, { sink: 0.001 });
        m.add(tintAll(uvMap(q, (p) => [p[1], p[0]]), 92));
        clench(m, [-0.8, -0.4, 0, 0.4, 0.8].map((k) => [k * xe, y]), (x) => zb(x) - 0.011);
      }
      // the guige: a strap to sling it by, nailed at both top corners, hanging slack against the boards
      { const pts = [[-0.172, 0.268], [-0.12, 0.236], [-0.05, 0.218], [0.03, 0.219], [0.11, 0.238], [0.168, 0.268]].map(([x, y]) => [x, y, zb(x) - 0.0035]); strapOn(m, 'gauntleather', pts, [0, 0, -1], 0.011, 0.0021);
        for (const sx of [-1, 1]) rivet(m, 'gripwire', [sx * 0.168, 0.268, zb(0.168) - 0.0056], [0, 0, -1], 0.0044, { seg: 6 });
        buckle(m, [0.03, 0.219, zb(0.03) - 0.0056], norm([0.02, 1, 0]), [0, 0, -1], 0.014, 0.008); }
      const info = fittings(m, (x) => zb(x), { gx: -0.095, gy: 0.022, sx: 0.105 });
      return { mesh: m, info: { ...info, w: 2 * W, h: H }, wear: SHIELD_WEAR };
    }
    // ── the iron-rimmed kite: boards faced with oxhide dyed dark red, an iron rim, an iron spine and boss; it narrows to a point
    //    that covers the leg. Behind: bare boards, the nails of the boss, a guige.
    case 's_kite': {
      const W = 0.235, H = 0.94, t = 0.014, a = 0.25;
      const half = (v) => W * (v <= a ? Math.sqrt(Math.max(0, 1 - (1 - v / a) ** 2)) ** 0.92 : Math.max(0, 1 - ((v - a) / (1 - a)) ** 1.5) ** 0.92);
      const faceZ = (x, y) => 0.066 * (1 - (x / W) ** 2) + 0.012 * (1 - (2 * y / H) ** 2), zb = (x, y) => faceZ(x, y) - t;
      const warp = (q) => (q < 0.3 ? a * (1 - Math.cos(q / 0.3 * PI / 2)) : a + (0.994 - a) * (q - 0.3) / 0.7);   // even steps round the top arc; the very tip is blunted
      board(m, 'shieldoak', H, (v) => -half(v), half, faceZ, t, { nu: 10, nv: 22, crease: 34, warp });
      facing(m, 'shieldhide_red', H, (v) => -half(v), half, faceZ, { nu: 10, nv: 22, warp, inset: 0.006 });
      const ol = outlineOf(H, half, faceZ, t, 38, warp);
      bead(m, 'hiltiron', ol.pts, ol.nrm, 0.0098, { seg: 6, loop: true });
      const fn = (x, y) => surfNormal((u, v) => [u, v, faceZ(u, v)], x, y, 1e-3, [0, 0, 1]);
      surfBar(m, 'hiltiron', (sv, wl) => { const y = mix(H / 2 - 0.03, -H / 2 + 0.05, sv); return { p: [wl, y, faceZ(wl, y) + 0.0006], n: fn(wl, y) }; }, 18, (sv) => 0.011 * (1 - 0.55 * sv), 0.0042, { sink: 0.002 });
      const by = H / 2 - 0.235, nails = [];
      m.add(new Mesh().lathe('hiltiron', [[0, -0.004], [0.062, -0.004], [0.062, 0.002], [0.05, 0.006], [0.044, 0.016], [0.03, 0.034], [0.012, 0.044], [0, 0.046]], { seg: 18, uv: BOX, crease: 30 }), X(T(0, by, faceZ(0, by)), RX(PI / 2)));
      for (let k = 0; k < 8; k++) { const ang = (k + 0.5) / 8 * TAU, x = Math.cos(ang) * 0.054, y = by + Math.sin(ang) * 0.054; rivet(m, 'gripwire', [x, y, faceZ(x, y) + 0.004], [0, 0, 1], 0.0055, { h: 0.005, seg: 6 }); nails.push([x, y]); }
      for (const [x, y] of [[-0.15, 0.3], [0.15, 0.3], [-0.16, 0.12], [0.16, 0.12], [-0.115, -0.1], [0.115, -0.1]]) { rivet(m, 'gripwire', [x, y, faceZ(x, y) + 0.001], fn(x, y), 0.0062, { h: 0.0055, seg: 6 }); nails.push([x, y]); }
      clench(m, nails, zb);
      { const pts = [[-0.15, 0.39], [-0.1, 0.36], [-0.03, 0.345], [0.04, 0.347], [0.1, 0.362], [0.15, 0.39]].map(([x, y]) => [x, y, zb(x, y) - 0.0035]); strapOn(m, 'gauntleather', pts, [0, 0, -1], 0.011, 0.0021);
        for (const sx of [-1, 1]) rivet(m, 'gripwire', [sx * 0.15, 0.39, zb(0.15, 0.39) - 0.0056], [0, 0, -1], 0.0044, { seg: 6 }); buckle(m, [0.04, 0.347, zb(0.04, 0.347) - 0.0056], norm([0.02, 1, 0]), [0, 0, -1], 0.014, 0.008); }
      const info = fittings(m, zb, { gx: -0.09, gy: 0.195, sx: 0.1 });
      return { mesh: m, info: { ...info, w: 2 * W, h: H }, wear: SHIELD_WEAR };
    }
    // ── the gate ward's pavise: a tall board in an iron frame, painted bone, the city's bell struck on it in black iron.
    case 's_gate': {
      const W = 0.265, H = 0.92, t = 0.018, half = (v) => W * (v < 0.07 ? 0.9 + 0.1 * Math.sin((v / 0.07) * PI / 2) : v > 0.94 ? 0.92 + 0.08 * Math.sin(((1 - v) / 0.06) * PI / 2) : 1);
      const faceZ = (x) => 0.056 * (1 - (x / W) ** 2), zb = (x) => faceZ(x) - t;
      board(m, 'shieldoak', H, (v) => -half(v), half, faceZ, t, { nu: 10, nv: 14, crease: 34 });
      facing(m, 'paint_bone', H, (v) => -half(v), half, faceZ, { nu: 10, nv: 14, inset: 0.008 });
      const ol = outlineOf(H, half, faceZ, t, 26);
      bead(m, 'hiltiron', ol.pts, ol.nrm, 0.0105, { seg: 6, loop: true });
      const fn = (x, y) => surfNormal((u, v) => [u, v, faceZ(u, v)], x, y, 1e-3, [0, 0, 1]), nails = [];
      for (const y of [H / 2 - 0.085, -H / 2 + 0.085]) {
        surfBar(m, 'hiltiron', (sv, wl) => { const x = mix(-W + 0.012, W - 0.012, sv); return { p: [x, y + wl, faceZ(x, y) + 0.0006], n: fn(x, y) }; }, 14, 0.022, 0.0038, { sink: 0.002 });
        for (const x of [-0.21, -0.13, 0.13, 0.21]) { rivet(m, 'gripwire', [x, y, faceZ(x, y) + 0.0042], fn(x, y), 0.0068, { h: 0.0058, seg: 6 }); nails.push([x, y]); }
      }
      clench(m, nails, zb);
      m.add(bellCharge('hiltblack', 0.62, (x) => faceZ(x) + 0.0006, 0.03, { relief: 0.011 }));
      // a red line ruled inside the frame
      for (const sx of [-1, 1]) m.grid('paint_red', 1, 10, (u, v) => { const x = sx * (W - 0.05 + 0.008 * u), y = mix(-H / 2 + 0.14, H / 2 - 0.14, v); return [x, y, faceZ(x) + 0.0011]; }, { uv: BOX, flip: sx < 0 });
      for (const y of [0.262, -0.158]) { const q = new Mesh(); surfBar(q, 'shieldoak', (sv, wl) => { const x = mix(-W + 0.04, W - 0.04, sv); return { p: [x, y + wl, zb(x)], n: norm([-2 * 0.056 * x / (W * W), 0, -1]) }; }, 10, 0.018, 0.012, { sink: 0.001 }); m.add(tintAll(uvMap(q, (p) => [p[1], p[0]]), 92)); }
      const info = fittings(m, (x) => zb(x), { gx: -0.1, gy: 0.085, sx: 0.11 });
      return { mesh: m, info: { ...info, w: 2 * W, h: H }, wear: SHIELD_WEAR };
    }
    // ── the rimebound targe: a fluted dish of frosted steel with a boss of latten at its heart and a ring of nails; lined with hide.
    case 's_rime': {
      const R = 0.285, d = new Mesh();
      d.lathe('rimeplate', [[0, -0.014], [R * 0.6, -0.008], [R - 0.012, 0.004], [R, 0.006], [R + 0.004, 0.014], [R, 0.022], [R - 0.012, 0.021], [R - 0.022, 0.03], [R * 0.72, 0.046], [R * 0.4, 0.058], [0.07, 0.064], [0, 0.064]], { seg: 64, uv: BOX, crease: 30 });
      d.deform((p) => { const r = Math.hypot(p[0], p[2]), ang = Math.atan2(p[2], p[0]), k = smooth(0.08, 0.16, r) * smooth(R - 0.02, R - 0.07, r) * (p[1] > 0.025 ? 1 : 0); return [p[0], p[1] + 0.0042 * k * Math.cos(16 * ang), p[2]]; });
      d.lathe('gauntbrass', [[0, 0.06], [0.074, 0.06], [0.078, 0.064], [0.074, 0.07], [0.062, 0.072], [0.056, 0.084], [0.04, 0.104], [0.02, 0.116], [0.007, 0.119], [0.0085, 0.126], [0, 0.129]], { seg: 24, uv: BOX, crease: 28 });
      for (let k = 0; k < 16; k++) { const ang = (k + 0.5) / 16 * TAU, r = R * 0.83; rivet(d, 'gauntbrass', [Math.cos(ang) * r, 0.039, Math.sin(ang) * r], [0, 1, 0], 0.0066, { h: 0.006, seg: 6 }); }
      m.add(d, X(T(0, 0, -0.03), RX(PI / 2)));
      const zb = () => -0.044;
      // the lining: a disc of hide, its edge pinked
      m.add(new Mesh().lathe('shieldhide', [[0, -0.0018], [R * 0.86, -0.0018], [R * 0.87, 0], [0, 0]], { seg: 40, uv: BOX, crease: 30 }).deform((p) => { const r = Math.hypot(p[0], p[2]), ang = Math.atan2(p[2], p[0]); const k = r > R * 0.5 ? 1 + 0.012 * Math.cos(40 * ang) : 1; return [p[0] * k, p[1], p[2] * k]; }), X(T(0, 0, -0.0445), RX(PI / 2)));
      const info = fittings(m, zb, { gx: -0.09, gy: 0.005, sx: 0.1 });
      return { mesh: m, info: { ...info, w: 2 * R, h: 2 * R }, wear: SHIELD_WEAR };
    }
    // ── the shield of the seal: a heater of bright steel cast with the bell and ring, gilded; a line of gold round its edge.
    case 's_seal': {
      const h = 0.74, W = 0.4 * h, wv = (v) => W * (v < 0.26 ? 1 : Math.cos(((v - 0.26) / 0.74) * PI / 2) ** 0.82);
      const faceZ = (x, y) => 0.034 * h + 0.058 * h * (1 - Math.min(1, (x / W) ** 2)) + 0.014 * h * (1 - Math.min(1, (y / (h / 2)) ** 2));
      m.add(o_shieldRelief({ h, mat: 'hiltsilver', chargeMat: 'hiltgold', strap: false }));
      const ol = outlineOf(h, (v) => wv(Math.min(v, 0.995)), (x, y) => faceZ(x, y) + 0.004, 0, 34);
      bead(m, 'hiltgold', ol.pts, ol.nrm.map((q) => norm([q[0], q[1], 0.9])), 0.0052, { seg: 5, loop: true });
      const zb = () => 0;
      // the back lined with red hide inside a border of bare steel
      m.grid('shieldlining', 8, 10, (u, v) => { const vv = 0.04 + 0.9 * v, y = h / 2 - vv * h, x = (u * 2 - 1) * Math.max(0.01, wv(vv) - 0.03); return [x, y, -0.0008]; }, { uv: BOX });
      const info = fittings(m, zb, { gx: -0.1, gy: 0.095, sx: 0.11 });
      return { mesh: m, info: { ...info, w: 2 * W, h }, wear: SHIELD_WEAR };
    }
    // ── the dark wheel: a wheel of black steel with its heart missing — the hole sits off centre, like the bitten sun; a hair of gold
    //    round the hole, a corona of rays struck out from it. Held by a bar across the hole.
    case 's_wheel': {
      const R = 0.31, hole = 0.128, hc = [0.046, 0.05], t = 0.011, faceZ = (x, y) => 0.034 * (1 - (x * x + y * y) / (R * R));
      const rin = (a) => { const dc = Math.cos(a) * hc[0] + Math.sin(a) * hc[1]; return dc + Math.sqrt(dc * dc - (hc[0] ** 2 + hc[1] ** 2) + hole * hole); };
      const P = (a, r) => [Math.cos(a) * r, Math.sin(a) * r, faceZ(Math.cos(a) * r, Math.sin(a) * r)];
      shell(m, 'hiltblack', 64, 4, (u, v) => P(u * TAU, mix(rin(u * TAU), R, v)), t, { flip: true, crease: 30 });
      const NB = 64, ring = (rf, dz) => { const pts = [], nn = []; for (let i = 0; i < NB; i++) { const a = i / NB * TAU, p = P(a, rf(a)); pts.push([p[0], p[1], p[2] + dz]); nn.push([Math.cos(a), Math.sin(a), 0]); } return { pts, nn }; };
      const ro = ring(() => R, -t / 2); bead(m, 'hiltblack', ro.pts, ro.nn, 0.0086, { seg: 6, loop: true });
      const ri = ring(rin, -t / 2); bead(m, 'hiltgold', ri.pts, ri.nn.map((q) => mul(q, -1)), 0.0036, { seg: 5, loop: true });
      const fn = (x, y) => surfNormal((u, v) => [u, v, faceZ(u, v)], x, y, 1e-3, [0, 0, 1]);
      for (let k = 0; k < 28; k++) {
        const a = (k + 0.5) / 28 * TAU, r0 = rin(a) + 0.01, L = (R - r0 - 0.016) * (k % 2 ? 0.52 : 0.9), tx = -Math.sin(a), ty = Math.cos(a);
        surfBar(m, 'blade_black', (sv, wl) => { const r = r0 + L * sv, x = Math.cos(a) * r + tx * wl, y = Math.sin(a) * r + ty * wl; return { p: [x, y, faceZ(x, y)], n: fn(x, y) }; }, 4, (sv) => 0.0058 * (1 - sv) + 0.0006, 0.0034, { sink: 0.001 });
      }
      // the grip: an iron bar across the hole, bound in leather where the fist closes; a strap for the forearm on the rim beyond
      const zg = faceZ(hc[0], hc[1]) - t - 0.05, y0 = hc[1] - hole - 0.012, y1 = hc[1] + hole + 0.012, gx = hc[0] - 0.045;
      turned(m, 'hiltiron', [[0, y0], [0.0072, y0], [0.0072, y1], [0, y1]], { seg: 8, crease: 40, at: [gx, 0, zg] });
      { const p = [[0, -0.058]]; for (let i = 0; i <= 24; i++) p.push([0.012 * (0.94 + 0.1 * Math.sin(PI * i / 24)) + (i % 2 ? 0.0006 : 0), mix(-0.056, 0.056, i / 24)]); p.push([0, 0.058]); turned(m, 'gauntleather', p, { seg: 10, crease: 60, at: [gx, hc[1], zg] }); }
      for (const y of [y0 + 0.004, y1 - 0.004]) bentTube(m, 'hiltiron', 6, [[gx, y, faceZ(gx, y) - t + 0.001], [gx, y, zg + 0.012], [gx, y, zg]], () => [0.0052, 0.0052, 2.4], [0, 1, 0], { crease: 40 });
      return { mesh: m, info: { grip: [gx, hc[1], zg + 0.04], strap: [gx + 0.2, hc[1], zg + 0.04], w: 2 * R, h: 2 * R }, wear: SHIELD_WEAR };
    }
    default: throw new Error('no such shield ' + id);
  }
}
/** Wear bake for shields: boards and bands, worn at the scale of a finger's breadth. */
const SHIELD_WEAR = { R: 0.03, curv: { spread: 0.006 } };
// (the second set of arms, gen/actors/arms2.js, is built with the same pieces)
export { taper, ringFlat, ringRidge, ringBack, skin, fullerStrip, barX, mirrorSt, turned, gripOf, wheelPommel, peen, ecusson, sword, tintAll, board, facing, outlineOf, strapOn, buckle, fittings, clench, bellCharge, SHIELD_WEAR };

// The third set of arms — homage arms. Seven kinds of thing that other games and other peoples have made famous, made here
// by type and by culture and never after any one game's or film's prop: a sabre whose blade is light, a Japanese sword, a
// Chinese sword, an Egyptian sickle-sword, a war hammer of the north, an iron staff banded with gold, a Greek round shield
// with a gorgon at its heart. They are built as the first two sets were (arms.js, arms2.js): each part the thing itself,
// forged, worn, heavy.
//
// Frames (the runtime depends on them), as in arms.js / arms2.js:
//   weapons   grip centre at the origin (the middle of the fist), the blade along +Y; a single edge toward +X, flats toward ±Z
//   shields   centre at the origin, face toward +Z, up +Y; info.grip (the fist closes 4 cm behind it) and info.strap on the back
// gen/actors/build.js exports them under their own names (item/w_beam …); an item of data.js wears one through `shape`.
// Offline look: node <scratch>/preview3.mjs (raster) — or the game's own shader with gen/actors/studio.js in a hidden page.
import { Mesh, triangulate, ccw } from '../lib/mesh.js';
import { add, sub, mul, dot, cross, norm, len, mix, clamp, smooth, RNG, T, RX, RZ, X, PI, TAU, DEG } from '../lib/math.js';
import { BOX, lin1, spline1, secPt, bead, rivet, bentTube, surfBar, fanPlate } from '../kit/statue-lib.js';
import { taper, ringRidge, turned, HAND_WEAR, SHIELD_WEAR } from './arms.js';

const D = DEG;
export const MODEL_IDS_3 = ['w_beam', 'w_katana', 'w_jian', 'w_khopesh', 'w_hammer', 'w_staff', 's_round'];

/* ───────────────────────────── pieces ───────────────────────────── */

/** A smooth path through pts (3-D) in n spans: a cubic through them, keyed by the distance along. */
function curve(pts, n) {
  let L = 0; const keys = pts.map((q, i) => { if (i) L += len(sub(q, pts[i - 1])); return [L, ...q]; }), f = spline1(keys);
  return Array.from({ length: n + 1 }, (_, i) => f(L * i / n));
}
/** A small ring standing in a plane: centre c, the plane spanned by unit vectors a and b, radius R, wire r. */
function loopRing(m, mat, c, a, b, R, r, o = {}) {
  const n = o.n ?? 16, pts = [], nn = [];
  for (let i = 0; i < n; i++) { const q = i / n * TAU, v = add(mul(a, Math.cos(q)), mul(b, Math.sin(q))); pts.push(add(c, mul(v, R))); nn.push(v); }
  bead(m, mat, pts, nn, r, { seg: o.seg ?? 5, loop: true });
}
/** A point on a body turned about Y: radius r, angle ph from +Z toward +X, height y; and the way out of it there. */
const onRev = (r, ph, y) => [r * Math.sin(ph), y, r * Math.cos(ph)];
const radial = (ph) => [Math.sin(ph), 0, Math.cos(ph)];
/** A quarter circle for rounding off the end of a turned profile: from [r, yc] round to the axis (up = 1) or down to it (up = −1). */
const dome = (r, yc, n = 6, up = 1) => Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * PI / 2; return [r * Math.cos(a), yc + up * r * Math.sin(a)]; });
const oval = (ax, ay, n = 32, cx = 0, cy = 0) => Array.from({ length: n }, (_, i) => { const a = i / n * TAU; return [cx + Math.cos(a) * ax, cy + Math.sin(a) * ay]; });

/**
 * A band lying on a surface along pts, the surface's outward normals nrm beside them: w across (in the surface), t thick (off it).
 * o.lift raises it; o.tk(f) / o.wk(f) scale its thickness / width along it (f 0 … 1); o.round: a round section instead of a flat one.
 */
function ribbon(m, mat, pts, nrm, w, t, o = {}) {
  const n = pts.length, frames = [], L = !!o.loop;
  for (let i = 0; i < n; i++) {
    const f = n > 1 ? i / (n - 1) : 0, tg = norm(sub(pts[L ? (i + 1) % n : Math.min(n - 1, i + 1)], pts[L ? (i - 1 + n) % n : Math.max(0, i - 1)]));
    let up = norm(nrm[i]); const lat = norm(cross(up, tg)); up = cross(tg, lat);
    const tk = o.tk ? o.tk(f) : 1, wk = o.wk ? o.wk(f) : 1;
    frames.push({ p: add(pts[i], mul(up, (o.lift ?? 0) + t * tk / 2)), n: mul(lat, w * wk / 2), b: mul(up, t * tk / 2) });
  }
  const prof = o.round ? Array.from({ length: o.seg ?? 6 }, (_, k) => { const a = k / (o.seg ?? 6) * TAU; return [Math.cos(a), Math.sin(a)]; })
    : o.lozenge ? [[1, 0], [0, 1], [-1, 0], [0, -1]] : o.thin ? [[1, 0], [0.55, 1], [-0.55, 1], [-1, 0], [-0.55, -1], [0.55, -1]]
      : [[1, 0], [0.86, 0.72], [0.45, 1], [-0.45, 1], [-0.86, 0.72], [-1, 0], [-0.86, -0.72], [-0.45, -1], [0.45, -1], [0.86, -0.72]];
  m.sweep(mat, prof, frames, { closed: true, caps: o.caps !== false, loop: !!o.loop, uv: BOX, crease: o.crease ?? 44 });
}
/** A round wire along a path (a strand of cord, a fillet), smooth-shaded: r its radius, seg its sides. o.loop closes it. */
function tube(m, mat, pts, r, o = {}) {
  const n = pts.length, ref = o.ref || [0, 0, 1], frames = [];
  for (let i = 0; i < n; i++) {
    const a = pts[o.loop ? (i - 1 + n) % n : Math.max(0, i - 1)], b = pts[o.loop ? (i + 1) % n : Math.min(n - 1, i + 1)], tg = norm(sub(b, a));
    let u = cross(tg, ref); if (len(u) < 1e-6) u = cross(tg, [1, 0, 0]); u = norm(u); const v = cross(u, tg), k = o.rk ? o.rk(i / (n - 1)) : 1;
    frames.push({ p: pts[i], n: mul(u, r * k), b: mul(v, r * k) });
  }
  const seg = o.seg ?? 6, prof = Array.from({ length: seg }, (_, k) => { const a = k / seg * TAU; return [Math.cos(a), Math.sin(a)]; });
  m.sweep(mat, prof, frames, { closed: true, loop: !!o.loop, caps: !o.loop, uv: BOX, crease: o.crease ?? 80 });
}
/** Straight strokes lying on a surface, each a little raised bar: list [[[s0, t0], [s1, t1]], …] in the surface's own 2-D frame, at(s, t) → {p, n}. */
function strokes(m, mat, list, at, w, h, o = {}) {
  for (const [a, b] of list) {
    const d = [b[0] - a[0], b[1] - a[1]], L = Math.hypot(d[0], d[1]) || 1e-6, u = [d[0] / L, d[1] / L], v = [-u[1], u[0]], ext = o.ext ?? w * 0.5;
    surfBar(m, mat, (s, wl) => { const k = -ext + s * (L + 2 * ext); return at(a[0] + u[0] * k + v[0] * wl, a[1] + u[1] * k + v[1] * wl); }, Math.max(1, Math.round(L / (o.step ?? 0.004))), w / 2, h, { sink: o.sink ?? 0.0004, crease: 30 });
  }
}
/** A flat piece lying on a surface: an outline [[s, t], …] in the surface's own 2-D frame, map(s, t, h) → the point h above it. */
function decal(m, mat, outline, map, lift, o = {}) {
  const tr = triangulate(ccw(outline)), g = new Mesh(), grp = g.group();
  for (const f of tr.faces) g.tri(mat, [...tr.pts[f[0]], 0], [...tr.pts[f[1]], 0], [...tr.pts[f[2]], 0], { group: grp, crease: 60 });
  g.subdivide(o.step ?? 0.0012); g.deform(([s, t]) => map(s, t, lift)); m.add(g);
}
/**
 * Skin a run of closed rings (all the same count) choosing the stuff of each quad: matAt(j, k) for the strip between ring j and
 * j + 1, from point k to k + 1. Which way the rings wind is found as Mesh.loft finds it (their Newell normal against the travel).
 */
function loftMats(m, rings, matAt, o = {}) {
  const nr = rings.length, np = rings[0].length, cen = (r) => r.reduce((c, q) => add(c, mul(q, 1 / r.length)), [0, 0, 0]);
  let j0 = 0; while (j0 < nr - 2 && len(sub(rings[j0][1], rings[j0][Math.floor(np / 2)])) < 1e-7) j0++;
  const r0 = rings[j0], nn = [0, 0, 0];
  for (let k = 0; k < np; k++) { const a = r0[k], b = r0[(k + 1) % np]; nn[0] += (a[1] - b[1]) * (a[2] + b[2]); nn[1] += (a[2] - b[2]) * (a[0] + b[0]); nn[2] += (a[0] - b[0]) * (a[1] + b[1]); }
  const flip = dot(nn, sub(cen(rings[j0 + 1]), cen(r0))) < 0, groups = new Map(), grp = (mt) => { if (!groups.has(mt)) groups.set(mt, m.group()); return groups.get(mt); };
  for (let j = 0; j < nr - 1; j++) for (let k = 0; k < np; k++) {
    const k1 = (k + 1) % np, A = rings[j][k], B = rings[j][k1], C = rings[j + 1][k1], Dd = rings[j + 1][k], mt = matAt(j, k), st = { grid: false, group: grp(mt), crease: o.crease ?? 30 };
    if (flip) m.quad(mt, Dd, C, B, A, st); else m.quad(mt, A, B, C, Dd, st);
  }
}
/** A lancet window's outline: straight sides from yb to the springing ys, then two arcs meeting in a point. [s, y], half width hw. */
function lancet(hw, yb, ys, n = 6) {
  const out = [[-hw, yb], [hw, yb]];
  for (let i = 0; i <= n; i++) { const a = (i / n) * PI / 3; out.push([-hw + 2 * hw * Math.cos(a), ys + 2 * hw * Math.sin(a)]); }
  for (let i = 1; i <= n; i++) { const a = PI * 2 / 3 + (i / n) * PI / 3; out.push([hw + 2 * hw * Math.cos(a), ys + 2 * hw * Math.sin(a)]); }
  return out;
}
/** A flat spiral: centre c (2-D), outer radius r0 to inner r1 over `turns`, starting at angle a0, turning by `dir`. */
const spiral = (c, r0, r1, turns, a0 = 0, dir = 1, n = 24) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, a = a0 + dir * t * turns * TAU, r = mix(r0, r1, t); return [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r]; });

/* ───────────────────────────── the sabre of light ───────────────────────────── */

// ── a hilt turned and milled from steel: a cap with a lanyard ring, a grip of black cut in rings between two collars of brass,
//    a switch-plate with its stud, and a shroud flaring to the mouth the light leaves by — six lancet windows pierced round it,
//    for this one was made where windows are pointed. Then the blade: a white-hot core in a sheath of coloured light.
//    The sheath is an inside-out tube: only its far wall is drawn, so from every side the core shows in front of the colour.
function beam() {
  const m = new Mesh(), HI = 'beam_hilt', GR = 'beam_grip', BR = 'beam_brass';
  turned(m, HI, [[0, -0.1021], [0.0086, -0.1021], [0.0099, -0.1038], [0.0153, -0.1038], [0.0171, -0.1025], [0.0178, -0.1004], [0.0178, -0.0908], [0.0166, -0.0902], [0.0166, -0.0889], [0.0178, -0.0883],
    [0.0178, -0.0809], [0.0166, -0.0803], [0.0166, -0.0790], [0.0178, -0.0784], [0.0178, -0.0716], [0.0163, -0.0679], [0.0150, -0.0664], [0, -0.0664]], { seg: 28, crease: 32 });
  m.box(HI, [-0.0140, -0.1066, -0.0022], [-0.0062, -0.1030, 0.0022], { ch: 0.0006 });
  loopRing(m, HI, [-0.0101, -0.1142, 0], [1, 0, 0], [0, 1, 0], 0.0080, 0.0016, { n: 16, seg: 6 });
  for (const [y0, y1] of [[-0.0666, -0.0604], [0.0565, 0.0627]]) turned(m, BR, [[0.0128, y0], [0.0152, y0 + 0.0003], [0.0159, y0 + 0.0013], [0.0159, y1 - 0.0013], [0.0152, y1 - 0.0003], [0.0128, y1]], { seg: 28, crease: 40 });
  { const y0 = -0.0606, y1 = 0.0567, n = 15, pitch = (y1 - y0) / n, p = [[0, y0], [0.0126, y0]];
    for (let i = 0; i < n; i++) { const y = y0 + i * pitch; p.push([0.0137, y + 0.0014], [0.0137, y + pitch - 0.0022], [0.0126, y + pitch - 0.0004]); }
    p.push([0, y1]); turned(m, GR, p, { seg: 20, crease: 50 }); }
  turned(m, HI, [[0, 0.0600], [0.0132, 0.0600], [0.0150, 0.0628], [0.0152, 0.0660], [0.0152, 0.0958], [0.0143, 0.0966], [0.0143, 0.0984], [0.0152, 0.0992], [0.0157, 0.1034],
    [0.0191, 0.1084], [0.0196, 0.1110], [0.0196, 0.1352], [0.0199, 0.1600], [0.0213, 0.1700], [0.0216, 0.1732], [0.0208, 0.1760], [0.0169, 0.1760], [0.0160, 0.1744], [0.0158, 0.1630], [0.0150, 0.1612], [0, 0.1612]], { seg: 32, crease: 32 });
  turned(m, BR, [[0.0188, 0.1240], [0.0212, 0.1246], [0.0219, 0.1262], [0.0219, 0.1330], [0.0212, 0.1346], [0.0188, 0.1352]], { seg: 32, crease: 40 });
  turned(m, BR, [[0, 0.1614], [0.0150, 0.1614], [0.0150, 0.1624], [0.0124, 0.1634], [0.0100, 0.1631], [0.0084, 0.1622], [0, 0.1622]], { seg: 24, crease: 40 });
  // the windows: each a dark lancet framed in a hair of brass
  { const r = 0.0198, out = lancet(0.0026, 0.1380, 0.1502);
    for (let k = 0; k < 6; k++) {
      const ph0 = (k + 0.5) / 6 * TAU, map = (s, y, h) => onRev(r + h, ph0 + s / r, y);
      decal(m, GR, out, map, 0.00025, { step: 0.0032 });
      bead(m, BR, out.map(([s, y]) => map(s, y, 0.0003)), out.map(([s]) => radial(ph0 + s / r)), 0.00055, { seg: 4, loop: true });
    } }
  // the switch-plate, turned toward the eye of whoever holds it, with its stud and a smaller one, and two screws
  { const ph = -0.75 * PI, r = 0.0152;
    surfBar(m, HI, (s, w) => ({ p: onRev(r, ph + w / r, mix(0.0700, 0.0926, s)), n: radial(ph + w / r) }), 4, 0.0047, 0.0013, { sink: 0.0008 });
    rivet(m, BR, onRev(r + 0.0013, ph, 0.0790), radial(ph), 0.0031, { h: 0.0026, seg: 12 });
    rivet(m, BR, onRev(r + 0.0013, ph, 0.0874), radial(ph), 0.0017, { h: 0.0012, seg: 10 });
    for (const y of [0.0721, 0.0906]) rivet(m, HI, onRev(r + 0.0012, ph, y), radial(ph), 0.0009, { h: 0.0005, seg: 6 }); }
  // the blade of light
  const yC = 1.1085, yG = 1.1120, rC = 0.0052, rG = 0.0138;
  { const c = new Mesh(); c.lathe('beam_core', [[0, 0.150], [0.0050, 0.150], [rC, 0.18], [rC, yC], ...dome(rC, yC, 5).slice(1)], { seg: 12, uv: BOX, crease: 75 }); m.add(c); }
  { const g = new Mesh(); g.lathe('beam_glow', [[0.0090, 0.163], [0.0112, 0.1705], [0.0127, 0.181], [0.0135, 0.196], [rG, 0.225], [rG, yG], ...dome(rG, yG, 6).slice(1)], { seg: 16, uv: BOX, crease: 75, flip: true }); m.add(g); }
  return { mesh: m, info: { length: +(yG + rG).toFixed(4), guard: 0.0627, pommel: 0.1038, bladeLen: +(yG + rG - 0.176).toFixed(4) }, wear: HAND_WEAR };
}

/* ───────────────────────────── the katana ───────────────────────────── */

// ── a blade that curves evenly from the collar to the point, the edge on the outside of the curve: a ridge-line (shinogi) a
//    third of the way from the back, the back itself a roof of two faces, the point a separate grinding cut off by a crisp
//    line; along the edge the hardened band, frosted, its line wandering in slow waves and following the edge into the point.
//    A gold collar filed with slanting lines; a rounded-square iron guard with a raised rim, two openings for the little knife
//    and the skewer, a moon and waves inlaid in gold; washers of copper-gold; an iron collar and cap; white ray-skin under a
//    flat cord wound in crossing turns so that it leaves diamonds; a gold flower under the cord on either side.
function katana() {
  const m = new Mesh(), ST = 'katana_steel', HA = 'katana_hamon', FE = 'tsuba_iron', AU = 'habaki_gold', IT = 'katana_ito', SA = 'katana_same';
  const by = 0.0735, L = 0.72, TH = 0.205, sY = 0.9375, x0 = -0.0156, Rr = L / TH;
  const spineAt = (s) => [x0 - Rr * (1 - Math.cos(TH * s)), by + Rr * Math.sin(TH * s)], across = (s) => [Math.cos(TH * s), Math.sin(TH * s)];
  const Wb = (s) => mix(0.0312, 0.0218, Math.min(s, sY) / sY);
  // the section on the +Z face from the back's ridge (u = 0) to the edge (u = W), as [u, z]: 0 back · 3 shinogi · 7 the hamon's line · 12 the edge
  const sec = (s) => {
    const q = s > sY ? (s - sY) / (1 - sY) : 0, Wy = Wb(sY), W = s > sY ? Wy * (1 - q * q) : Wb(s);
    const ts = mix(0.0035, 0.0024, smooth(0, 1, Math.min(s, sY) / sY)) * (1 - q ** 1.4) ** 0.6, tm = ts * 0.66;
    const rm = Math.min(0.0019, W * 0.12), us = s > sY ? 0.29 * Wy * (1 - q) ** 0.85 : 0.29 * W, step = s >= sY ? 0.00026 * (1 - q) : 0;
    const zji = (v) => ts * (1 - 0.3 * v - 0.7 * v ** 2.3) - step * (1 - v);
    let dh = 0.0058 + 0.0016 * Math.sin(TAU * 11.5 * s + 0.6) + 0.0007 * Math.sin(TAU * 27 * s + 1.9) + 0.0005 * Math.sin(TAU * 4.7 * s);
    dh *= 0.45 + 0.55 * smooth(0, 0.035, s);
    if (s > sY - 0.02) dh = mix(dh, 0.0034, smooth(sY - 0.02, sY + 0.01, s));
    const span = Math.max(1e-7, W - us), vh = clamp(1 - dh / Math.max(span, 1e-6), 0.22, 0.9);
    const pts = [[0, 0], [rm, tm], [mix(rm, us, 0.5), mix(tm, ts, 0.55)], [us, ts]];
    for (const v of [vh * 0.3, vh * 0.6, vh * 0.85, vh]) pts.push([us + span * v, zji(v)]);
    for (const f of [0.25, 0.5, 0.72, 0.9, 1]) { const v = mix(vh, 1, f); pts.push([us + span * v, f === 1 ? 0 : zji(v)]); }
    return pts;
  };
  const ss = []; for (let i = 0; i <= 100; i++) ss.push(sY * 0.9995 * i / 100); ss.push(sY); for (let i = 1; i <= 12; i++) ss.push(sY + (1 - sY) * (i / 12) ** 0.9);
  const rings = ss.map((s) => { const p = sec(s), o = spineAt(s), a = across(s), P = ([u, z]) => [o[0] + a[0] * u, o[1] + a[1] * u, z]; return [...p.map(P), ...p.slice(1, 12).reverse().map(([u, z]) => P([u, -z]))]; });
  const blade = new Mesh(); loftMats(blade, rings, (j, k) => (k >= 7 && k <= 16 ? HA : ST), { crease: 12 });
  // the collar (habaki): a rounded wedge round the blade's root, gilt, filed with slanting lines
  { const W0 = Wb(0), cx = x0 + W0 / 2 + 0.0002, e = 4, hl0 = W0 / 2 + 0.0016;
    // a section boxy enough that its faces are nearly flat: thick at the back (u −1), thinner toward the edge (u +1)
    const zt = (u, grow) => mix(0.0052, 0.0031, (u + 1) / 2) + grow;
    const ringH = (y, grow) => Array.from({ length: 32 }, (_, i) => { const a = i / 32 * TAU, c = Math.cos(a), sn = Math.sin(a), u = Math.sign(c) * Math.abs(c) ** (2 / e); return [cx + (hl0 + grow) * u, y, zt(u, grow) * Math.sign(sn) * Math.abs(sn) ** (2 / e)]; });
    const faceZ = (x) => { const u = clamp((x - cx) / (hl0 + 0.0005), -1, 1), cc = Math.abs(u) ** (e / 2); return zt(u, 0.0005) * Math.sqrt(Math.max(0, 1 - cc * cc)) ** (2 / e); };
    blade.loft(AU, [ringH(by - 0.0018, 0.0002), ringH(by + 0.0010, 0.0006), ringH(by + 0.0236, 0.0004), ringH(by + 0.0266, 0.0000), ringH(by + 0.0272, -0.0012)], { uv: BOX, capStart: true, capEnd: true, crease: 30 });
    // the file's slanting strokes over both faces, clipped to the face
    const xL = x0 + 0.0012, xR = x0 + W0 - 0.0010, yB = by + 0.0040, yT = by + 0.0222;
    for (const sd of [1, -1]) for (let k = -6; k <= 9; k++) {
      let a = [xL + k * 0.0032, yB], b = [a[0] + (yT - yB) * 0.7, yT];
      if (a[0] < xL) a = [xL, yB + (xL - a[0]) / 0.7]; if (b[0] > xR) b = [xR, yT - (b[0] - xR) / 0.7];
      if (a[1] >= b[1] - 0.003) continue;
      const pts = [0, 1].map((t) => { const x = mix(a[0], b[0], t); return [x, mix(a[1], b[1], t), sd * faceZ(x)]; });
      ribbon(blade, AU, pts, pts.map(() => [0, 0, sd]), 0.0005, 0.0004, { lift: -0.0001, lozenge: true }); } }
  m.add(blade, X(T(0, by, 0), RZ(-2 * D), T(0, -by, 0)));   // (the blade leans two degrees toward its edge at the collar, so the point is not far off the line of the grip)
  // washers (seppa) under and over the guard
  for (const y0 of [0.0637, 0.0711]) m.add(new Mesh().extrude(AU, oval(0.0236, 0.0156, 36), [], 0, 0.0021, { crease: 30 }), X(T(0, y0, 0), RX(-PI / 2)));
  // the guard (tsuba): built lying in XY, then laid flat (its local +Z becomes +Y, toward the blade)
  { const g = new Mesh(), ax = 0.0378, ay = 0.0358, e = 3.3, N = 64;
    const outline = Array.from({ length: N }, (_, i) => { const a = i / N * TAU, c = Math.cos(a), sn = Math.sin(a); return [ax * Math.sign(c) * Math.abs(c) ** (2 / e), ay * Math.sign(sn) * Math.abs(sn) ** (2 / e)]; });
    const nrm2 = outline.map((p, i) => { const a = outline[(i + N - 1) % N], b = outline[(i + 1) % N], t = norm([b[0] - a[0], b[1] - a[1], 0]); return [t[1], -t[0]]; });
    const inset = (d) => outline.map((p, i) => [p[0] - nrm2[i][0] * d, p[1] - nrm2[i][1] * d]);
    const koz = Array.from({ length: 13 }, (_, i) => { const a = PI * i / 12; return [0.0060 * Math.cos(a), 0.0184 + 0.0080 * Math.sin(a)]; });
    const kog = Array.from({ length: 24 }, (_, i) => { const a = i / 24 * TAU; return [0.0066 * Math.cos(a), -0.0216 + Math.sin(a) * (0.0031 + 0.0012 * Math.cos(2 * a))]; });
    g.extrude(FE, inset(0.0020), [koz, kog], 0.0007, 0.0045, { crease: 30 });
    // the rim (mimi): rounded, standing a little proud of both faces
    { const prof = [[0.0002, 0.0026], [0.0, 0.0006], [-0.0012, 0], [-0.0026, 0.0003], [-0.0030, 0.0026], [-0.0026, 0.0049], [-0.0012, 0.0052], [0.0, 0.0046]];
      g.sweep(FE, prof, outline.map((p, i) => ({ p: [p[0], p[1], 0], n: [nrm2[i][0], nrm2[i][1], 0], b: [0, 0, 1] })), { closed: true, loop: true, uv: BOX, crease: 40 }); }
    for (const [z0, z1] of [[0.0003, 0.0007], [0.0045, 0.0049]]) g.extrude(FE, oval(0.0256, 0.0172, 40), [], z0, z1, { crease: 30 });   // where the washers sit
    // the inlay, on both faces: a moon over three waves on the edge side, a drift of cloud on the back's
    for (const [z, sd] of [[0.0045, 1]]) {   // (on the face toward the blade, the one the bearer sees)
      const P = (x, y) => [x, y, z], nn = [0, 0, sd], line = (pts, w = 0.0007) => ribbon(g, AU, pts.map(([x, y]) => P(x, y)), pts.map(() => nn), w, 0.00034, { lift: -0.0001, lozenge: true });
      for (const r of [0.0038, 0.0062, 0.0086]) line(Array.from({ length: 8 }, (_, i) => { const a = PI * i / 7; return [0.0262 + Math.cos(a) * r * 0.9, -0.0128 + Math.sin(a) * r]; }));
      line(Array.from({ length: 10 }, (_, i) => { const a = (40 + 280 * i / 9) * D; return [0.0270 + Math.cos(a) * 0.0058, 0.0108 + Math.sin(a) * 0.0058]; }), 0.0011);
      line(Array.from({ length: 7 }, (_, i) => { const a = (62 + 236 * i / 6) * D; return [0.0284 + Math.cos(a) * 0.0040, 0.0108 + Math.sin(a) * 0.0042]; }), 0.0006);
      line(spiral([-0.0262, 0.0062], 0.0052, 0.0012, 1.25, 0, 1, 13)); line(spiral([-0.0292, -0.0090], 0.0040, 0.0010, 1.1, PI, -1, 10));
      line([[-0.0310, 0.0012], [-0.0262, -0.0020], [-0.0210, -0.0012], [-0.0180, 0.0010]]);
    }
    m.add(g, X(T(0, 0.0658, 0), RX(-PI / 2)));
  }
  // the iron collar (fuchi) of the grip, a hair of gold round its foot
  turned(m, FE, [[0, 0.0484], [0.0170, 0.0486], [0.0175, 0.0498], [0.0175, 0.0612], [0.0181, 0.0620], [0.0181, 0.0632], [0.0170, 0.0637], [0, 0.0637]], { seg: 28, flat: 0.78, crease: 36 });
  turned(m, AU, [[0.0172, 0.0489], [0.0179, 0.0491], [0.0179, 0.0497], [0.0172, 0.0499]], { seg: 28, flat: 0.78, crease: 40 });
  // the grip: ray-skin over the core, the cord over that
  const yK = -0.1712, yF = 0.0486, FL = 0.78, aOf = (y) => { const t = clamp((y - yK) / (yF - yK)); return 0.0151 - 0.0009 * Math.sin(PI * t) ** 1.2 + 0.0004 * t; };
  { const p = [[0, yK - 0.001]]; for (let i = 0; i <= 12; i++) { const y = mix(yK - 0.001, yF + 0.001, i / 12); p.push([aOf(y), y]); } p.push([0, yF + 0.001]); turned(m, SA, p, { seg: 24, flat: FL, crease: 50 }); }
  const surf = (ph, y, h) => { const a = aOf(y); return [(a + h) * Math.sin(ph), y, (a * FL + h) * Math.cos(ph)]; };
  const nrmAt = (ph, y) => { const a = aOf(y); return norm([Math.sin(ph) / a, 0, Math.cos(ph) / (a * FL)]); };
  const MEN = [[0, -0.030], [PI, -0.072]], angd = (a, b) => { let d = (a - b) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return Math.abs(d); };
  const lump = (ph, y) => MEN.reduce((h, [pm, ym]) => h + 0.0026 * Math.max(0, 1 - ((y - ym) / 0.0165) ** 2 - (angd(ph, pm) / 0.5) ** 2) ** 0.6, 0);
  { const P = 0.0236, cY = -0.0340, yA = yK + 0.0008, yB = yF + 0.0004;
    for (const fam of [1, -1]) for (const k0 of [0, 1]) {
      // the cord's centre: y = cY + k0·P + fam·P·φ/π — the two families cross on the middle of each face, and at its sides
      const ph0 = (yA - cY - k0 * P) * PI / P * fam, ph1 = (yB - cY - k0 * P) * PI / P * fam, n = Math.ceil(Math.abs(ph1 - ph0) / (PI / 8)), pts = [], nr = [];
      for (let i = 0; i <= n; i++) { const ph = mix(ph0, ph1, i / n), y = cY + k0 * P + fam * P * ph / PI, over = fam > 0 ? Math.cos(ph) ** 2 : Math.sin(ph) ** 2;
        pts.push(surf(ph, y, 0.00012 + 0.0008 * over + lump(ph, y))); nr.push(nrmAt(ph, y)); }
      ribbon(m, IT, pts, nr, 0.0076, 0.00125, { thin: true, crease: 50 });
    } }
  // the flowers under the cord (menuki): a chrysanthemum of gold between two leaves
  for (const [pm, ym] of MEN) {
    const n = nrmAt(pm, ym); fanPlate(m, AU, surf(pm, ym, 0.0001), n, [0, 1, 0], 0.0058, { flutes: 10, scallop: 0.18, boss: 0.0024, rim: 0.0009, seg: 20 });
    for (const sy of [-1, 1]) { const p0 = surf(pm, ym + sy * 0.0052, 0.0006), p1 = surf(pm + 0.12 * sy, ym + sy * 0.0105, 0.0011), p2 = surf(pm + 0.05 * sy, ym + sy * 0.0150, 0.0004);
      bentTube(m, AU, 6, [p0, p1, p2], (t) => { const w = 0.0034 * Math.sin(PI * (0.08 + 0.92 * t)) ** 0.8 + 0.0003; return [w, 0.0009, 2.2]; }, n, { crease: 40 }); }
  }
  // the cap (kashira), the cord tied over it, and the gold eyelets it passes through
  turned(m, FE, [[0, -0.2055], [0.0062, -0.2052], [0.0112, -0.2036], [0.0146, -0.2004], [0.0164, -0.1958], [0.0170, -0.1900], [0.0170, -0.1738], [0.0176, -0.1728], [0.0176, -0.1714], [0.0158, -0.1706], [0, -0.1706]], { seg: 28, flat: FL, crease: 34 });
  { const prof = [[0.0170, -0.1745], [0.0170, -0.1900], [0.0164, -0.1958], [0.0146, -0.2004], [0.0112, -0.2036], [0.0062, -0.2052], [0.0, -0.2055]];
    for (const ph1 of [0.42, -0.42]) {
      const side = (ph, rev) => (rev ? prof.slice().reverse() : prof).map(([r, y]) => { const rr = r + 0.0009, c = [0, -0.1850, 0], p = [rr * Math.sin(ph), y, rr * FL * Math.cos(ph)]; return { p, n: norm(sub(p, c)) }; });
      const path = [...side(ph1, false), ...side(ph1 + PI, true).slice(1)];
      ribbon(m, IT, path.map((q) => q.p), path.map((q) => q.n), 0.0068, 0.0012, { thin: true, crease: 50 });
    }
    for (const sx of [-1, 1]) rivet(m, AU, [sx * 0.0171, -0.1830, 0], [sx, 0, 0], 0.0021, { h: 0.0012, seg: 10 }); }
  const tip = (() => { const o = spineAt(1), c = Math.cos(-2 * D), s = Math.sin(-2 * D), y = o[1] - by; return [o[0] * c - y * s, by + o[0] * s + y * c]; })();
  return { mesh: m, info: { length: +Math.hypot(tip[0], tip[1]).toFixed(4), guard: 0.0637, pommel: 0.2055, bladeLen: L, tipX: +tip[0].toFixed(4) }, wear: HAND_WEAR };
}

/* ───────────────────────────── the jian ───────────────────────────── */

// ── a straight blade with two edges and a ridge down its middle, its faces ground a little hollow, its point an arch; the seven
//    stars of the Northern Dipper inlaid near the root and joined by a hair of bronze. A narrow guard of bronze whose wings turn
//    toward the blade, a boss and two cloud-scrolls in low relief on each face; a grip of cord wound close; a flattened pommel
//    with a girdle; a red tassel hanging from a ring beneath it, its threads stiff, as a tassel is in a picture.
function jian() {
  const m = new Mesh(), ST = 'jian_steel', BZ = 'jian_bronze', GR = 'jian_grip', TS = 'jian_tassel';
  const L = 0.80, gy = 0.0705, by = gy + 0.0192;
  const w = taper([[0, 0.0157], [0.06, 0.0155], [0.5, 0.0144], [0.86, 0.0131], [0.92, 0.0114], [0.96, 0.0082], [0.985, 0.0043], [1, 0.0005]]);
  const th = taper([[0, 0.0038], [0.5, 0.0031], [0.88, 0.0024], [0.96, 0.0015], [1, 0.0005]]);
  const sec = (s) => { const W = w(s), sharp = smooth(0.0, 0.05, s); return { w: W, t: th(s), ew: mix(0.0006, 0.0017, sharp) * Math.min(1, W / 0.009), te: th(s) * mix(0.62, 0.24, sharp), hollow: 0.1 }; };
  const ss = [0, 0.02, 0.05, 0.1, 0.16, 0.24, 0.32, 0.4, 0.48, 0.56, 0.64, 0.72, 0.8, 0.86, 0.9, 0.93, 0.955, 0.975, 0.99, 1];
  m.loft(ST, ss.map((s) => ringRidge(sec(s), by + s * L)), { uv: BOX, capStart: true, capEnd: true, crease: 16 });
  const faceZ = (x, s) => { const q = sec(s), W = q.w, t = q.t, ew = Math.min(q.ew, W * 0.3), we = W - ew, te = Math.min(q.te, t), hz = t * (0.56 - q.hollow), ax = Math.abs(x);
    return ax <= W / 2 ? mix(t, hz, ax / (W / 2)) : ax <= we ? mix(hz, te, (ax - W / 2) / (we - W / 2)) : mix(te, 0, (ax - we) / Math.max(1e-6, W - we)); };
  { const DIP = [[0, 0.052], [0.0016, 0.074], [0.0023, 0.096], [0.0020, 0.118], [-0.0025, 0.125], [-0.0027, 0.153], [0.0025, 0.156]], LINES = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 3]];
    for (const sd of [1, -1]) {
      const at = (x, yy) => [x, yy, sd * (faceZ(x, (yy - by) / L) + 0.00005)];
      for (const [x, yy] of DIP) rivet(m, BZ, at(x, by + yy), [0, 0, sd], 0.0015, { h: 0.0007, seg: 6 });
      for (const [a, b] of LINES) { const A = DIP[a], B = DIP[b], pts = []; for (let i = 0; i <= 4; i++) pts.push(at(mix(A[0], B[0], i / 4), by + mix(A[1], B[1], i / 4))); ribbon(m, BZ, pts, pts.map(() => [0, 0, sd]), 0.0005, 0.00026, { lift: -0.00008, lozenge: true }); }
    } }
  // the guard: sections along X, [x, bottom, top, half thickness] measured from its middle height
  const yc = gy + 0.0115;
  const GS = [[0, -0.0118, 0.0102, 0.0118], [0.0075, -0.0090, 0.0103, 0.0116], [0.0150, -0.0066, 0.0108, 0.0110], [0.0225, -0.0053, 0.0118, 0.0101], [0.0290, -0.0044, 0.0134, 0.0090],
    [0.0335, -0.0030, 0.0150, 0.0079], [0.0366, 0.0002, 0.0158, 0.0067], [0.0384, 0.0060, 0.0145, 0.0051], [0.0391, 0.0098, 0.0120, 0.0032]];
  { const full = [...GS.slice().reverse().map(([x, a, b, c]) => [-x, a, b, c]), ...GS.slice(1)];
    const sect = ([x, yb, yt, hz]) => { const c = Math.min(0.0024, hz * 0.4, (yt - yb) * 0.3); return [[yt, hz - c], [yt - c * 0.3, hz - c * 0.3], [yt - c, hz], [yb + c, hz], [yb + c * 0.3, hz - c * 0.3], [yb, hz - c], [yb, -hz + c], [yb + c * 0.3, -hz + c * 0.3], [yb + c, -hz], [yt - c, -hz], [yt - c * 0.3, -hz + c * 0.3], [yt, -hz + c]].map(([y, z]) => [x, yc + y, z]); };
    m.loft(BZ, full.map(sect), { uv: BOX, capStart: true, capEnd: true, crease: 30 });
    const hzAt = (x) => lin1(GS.map(([xx, , , h]) => [xx, h]))(Math.abs(x))[0];
    for (const sd of [1, -1]) {
      rivet(m, BZ, [0, yc + 0.0004, sd * 0.0114], [0, 0, sd], 0.0056, { h: 0.0019, seg: 16 });
      loopRing(m, BZ, [0, yc + 0.0004, sd * 0.0119], [1, 0, 0], [0, 1, 0], 0.0072, 0.0008, { n: 20, seg: 5 });
      for (const sx of [-1, 1]) { const sp = spiral([sx * 0.0236, yc + 0.0030], 0.0049, 0.0008, 1.45, sx > 0 ? PI : 0, -sx, 22); sp.unshift([sx * 0.0104, yc - 0.0032], [sx * 0.0146, yc - 0.0016], [sx * 0.0174, yc + 0.0012]);
        const pts = curve(sp.map(([x, y]) => [x, y, 0]), 24).map(([x, y]) => [x, y, sd * (hzAt(x) + 0.0001)]); tube(m, BZ, pts, 0.00075, { seg: 5, ref: [0, 0, 1] }); }
    } }
  // the grip: a core, a cord wound close over it, a ferrule of bronze at either end
  const yg0 = -0.0735, yg1 = gy - 0.0115, GF = 0.82, ga = (y) => 0.0127 + 0.0006 * Math.sin(PI * clamp((y - yg0) / (yg1 - yg0)));
  { const p = [[0, yg0]]; for (let i = 0; i <= 12; i++) { const y = mix(yg0, yg1, i / 12); p.push([ga(y), y]); } p.push([0, yg1]); turned(m, GR, p, { seg: 20, flat: GF, crease: 50 }); }
  { const pitch = 0.0046, y0 = yg0 + 0.0030, y1 = yg1 - 0.0030, n = Math.round((y1 - y0) / pitch * 10), pts = [];
    for (let i = 0; i <= n; i++) { const ph = i / 10 * TAU, y = y0 + (y1 - y0) * i / n, a = ga(y) + 0.0012; pts.push([a * Math.sin(ph), y, (a * GF + 0.0012 * (1 - GF)) * Math.cos(ph)]); }
    tube(m, GR, pts, 0.0020, { seg: 5, ref: [0, 1, 0], crease: 75 }); }
  turned(m, BZ, [[0, yg1 - 0.0004], [0.0146, yg1], [0.0150, yg1 + 0.0012], [0.0150, gy - 0.0040], [0.0158, gy - 0.0030], [0.0158, gy - 0.0012], [0.0150, gy], [0, gy + 0.0003]], { seg: 24, flat: GF, crease: 36 });
  turned(m, BZ, [[0, yg0 - 0.0118], [0.0150, yg0 - 0.0116], [0.0158, yg0 - 0.0104], [0.0158, yg0 - 0.0086], [0.0150, yg0 - 0.0076], [0.0150, yg0 + 0.0002], [0, yg0 + 0.0006]], { seg: 24, flat: GF, crease: 36 });
  // the pommel: broad, pressed flat, a girdle round its widest part, a curl on each face
  const yp = yg0 - 0.0118, PF = 0.56, PP = [[0, yp - 0.0360], [0.0050, yp - 0.0358], [0.0112, yp - 0.0348], [0.0165, yp - 0.0325], [0.0201, yp - 0.0290], [0.0219, yp - 0.0245], [0.0222, yp - 0.0200], [0.0212, yp - 0.0140], [0.0185, yp - 0.0085], [0.0160, yp - 0.0040], [0.0150, yp - 0.0008], [0.0130, yp], [0, yp]];
  turned(m, BZ, PP, { seg: 28, flat: PF, crease: 30 });
  { const Rp = lin1(PP.slice(1, -1).map(([r, y]) => [y, r])), pts = [], nr = []; for (let i = 0; i < 32; i++) { const a = i / 32 * TAU; pts.push([0.0223 * Math.cos(a), yp - 0.0222, 0.0223 * PF * Math.sin(a)]); nr.push(norm([Math.cos(a), 0, Math.sin(a) / PF])); } bead(m, BZ, pts, nr, 0.0011, { seg: 5, loop: true });
    for (const sd of [1, -1]) for (const sx of [-1, 1]) { const sp = spiral([sx * 0.0082, yp - 0.0132], 0.0038, 0.0007, 1.3, sx > 0 ? PI : 0, -sx, 13).map(([x, y]) => { const rr = Rp(y)[0]; return [x, y, sd * (PF * Math.sqrt(Math.max(0, rr * rr - x * x)) + 0.0002)]; }); tube(m, BZ, sp, 0.0006, { seg: 5 }); } }
  loopRing(m, BZ, [0, yp - 0.0398, 0], [1, 0, 0], [0, 1, 0], 0.0040, 0.0010, { n: 14 });
  // the tassel: a cord through the ring knotted below it, a head whipped round, then the threads
  { const y0 = yp - 0.0438, rnd = RNG(733);
    for (const sx of [-1, 1]) bentTube(m, TS, 6, [[sx * 0.0012, y0 + 0.0014, 0], [sx * 0.0022, y0 - 0.0060, 0.0004], [sx * 0.0010, y0 - 0.0130, 0]], () => [0.0012, 0.0012, 2], [0, 0, 1], { crease: 60 });
    const yk = y0 - 0.0175; turned(m, TS, [[0, yk - 0.0045], [0.0026, yk - 0.0044], [0.0040, yk - 0.0030], [0.0046, yk - 0.0012], [0.0040, yk - 0.0003], [0.0046, yk + 0.0008], [0.0040, yk + 0.0026], [0.0026, yk + 0.0040], [0, yk + 0.0042]], { seg: 12, crease: 40 });
    bentTube(m, TS, 6, [[0, yk - 0.0040, 0], [0.0004, yk - 0.0070, 0], [0, yk - 0.0100, 0]], () => [0.0013, 0.0013, 2], [0, 0, 1], { crease: 60 });
    const yh = yk - 0.0110; turned(m, TS, [[0, yh - 0.0070], [0.0052, yh - 0.0070], [0.0058, yh - 0.0055], [0.0058, yh - 0.0035], [0.0052, yh - 0.0025], [0.0050, yh], [0.0040, yh + 0.0040], [0.0024, yh + 0.0058], [0, yh + 0.0062]], { seg: 14, crease: 40 });
    turned(m, BZ, [[0.0054, yh - 0.0052], [0.0061, yh - 0.0050], [0.0061, yh - 0.0038], [0.0054, yh - 0.0036]], { seg: 14, crease: 40 });   // a bronze band whipped round the head
    for (let i = 0; i < 24; i++) {
      const a = (i + rnd() * 0.6) / 24 * TAU, r0 = 0.0030 + 0.0018 * rnd(), r1 = 0.0058 + 0.0042 * rnd(), Lt = 0.084 + 0.016 * rnd(), c = Math.cos(a), s = Math.sin(a), yb = yh - 0.0065;
      bentTube(m, TS, 4, [[c * r0, yb, s * r0], [c * mix(r0, r1, 0.45), yb - Lt * 0.4, s * mix(r0, r1, 0.45)], [c * mix(r0, r1, 0.8), yb - Lt * 0.75, s * mix(r0, r1, 0.8)], [c * r1, yb - Lt, s * r1]], (t) => [0.0011 * (1 - 0.35 * t), 0.0011 * (1 - 0.35 * t), 2], [c, 0, s], { crease: 70 });
    } }
  return { mesh: m, info: { length: +(by + L).toFixed(4), guard: gy, pommel: +(-(yp - 0.0360)).toFixed(4), bladeLen: L }, wear: HAND_WEAR };
}

/* ───────────────────────────── the khopesh ───────────────────────────── */

// ── one casting of bronze: a straight shank with a midrib, then the blade bends forward and round into a crescent and its tip
//    comes back toward the hand; the edge is on the outside of the curve and ground bright, the inside is a thick blunt back for
//    hooking a shield's rim. The hilt is the same casting: a flanged bar with scales of black wood between the flanges, three
//    gold-capped rivets through them, and a foot that spreads into a fan hollowed like a new moon.
function khopesh() {
  const m = new Mesh(), BZ = 'khopesh_bronze', ED = 'khopesh_edge', AU = 'hiltgold', WD = 'grip_black';
  const y0 = 0.066, Ls = 0.172, Rc = 0.090, THk = 172 * D, Lt = Ls + Rc * THk;
  const pathAt = (l) => { if (l <= Ls) return { p: [0, y0 + l], t: [0, 1] }; const a = (l - Ls) / Rc; return { p: [Rc - Rc * Math.cos(a), y0 + Ls + Rc * Math.sin(a)], t: [Math.sin(a), Math.cos(a)] }; };
  // the outer (cutting) side swells into a moon; the inner side keeps close to the line, with a little spur where the blade begins
  const WOUT = spline1([[0, 0.0106], [Ls - 0.024, 0.0102], [Ls + 0.006, 0.0160], [Ls + 0.040, 0.0330], [Ls + 0.085, 0.0440], [Ls + 0.140, 0.0425], [Ls + 0.190, 0.0330], [Ls + 0.225, 0.0200], [Ls + 0.250, 0.0090], [Lt, 0]]);
  const WIN = spline1([[0, 0.0106], [Ls - 0.024, 0.0102], [Ls - 0.002, 0.0100], [Ls + 0.010, 0.0150], [Ls + 0.020, 0.0098], [Ls + 0.150, 0.0085], [Ls + 0.225, 0.0060], [Lt, 0]]);
  const sect = (l) => {
    const wi = Math.max(0, WIN(l)[0]), wo = Math.max(0, WOUT(l)[0]), sh = smooth(Ls - 0.005, Ls + 0.035, l), k = clamp((Lt - l) / 0.08) ** 0.7, tb = 0.0031 * k, tsp = 0.0046 * k;
    const ew = Math.min(0.0105 * Math.min(1, wo / 0.016), wo * 0.6), te = 0.0021 * k, mid = (-wi + Math.min(0.0046, wi) + wo - ew) / 2;
    const shank = [[-wi, 0], [-wi, tb * 0.82], [-wi + Math.min(0.0012, wi), tb], [-wi + Math.min(0.0046, wi), tsp], [0, 0.0054 * k], [wo - Math.min(0.0046, wo), tsp], [wo - Math.min(0.0012, wo), tb], [wo, tb * 0.82], [wo, 0]];
    const blade = [[-wi, 0], [-wi, tb * 0.82], [-wi + Math.min(0.0012, wi), tb], [-wi + Math.min(0.0046, wi), tsp], [mid, (tsp + te) / 2 + 0.0002 * k], [wo - ew, te], [wo - ew * 0.52, te * 0.46], [wo - ew * 0.14, te * 0.12], [wo, 0]];
    return shank.map((q, i) => [mix(q[0], blade[i][0], sh), mix(q[1], blade[i][1], sh)]);
  };
  const ls = []; for (let i = 0; i <= 10; i++) ls.push(Ls * i / 10); for (let i = 1; i <= 72; i++) ls.push(Ls + (Lt - Ls) * (i / 72) ** 0.95);
  const rings = ls.map((l) => { const { p, t } = pathAt(l), n = [-t[1], t[0]], q = sect(l), P = ([u, z]) => [p[0] + n[0] * u, p[1] + n[1] * u, z]; return [...q.map(P), ...q.slice(1, 8).reverse().map(([u, z]) => P([u, -z]))]; });
  const EDGE = new Set([5, 6, 7, 8, 9, 10]);
  loftMats(m, rings, (j, k) => (EDGE.has(k) && ls[j] > Ls + 0.012 ? ED : BZ), { crease: 24 });
  // where the shank leaves the hilt: a collar with two grooves
  turned(m, BZ, [[0, 0.0500], [0.0150, 0.0500], [0.0172, 0.0525], [0.0172, 0.0558], [0.0160, 0.0572], [0.0168, 0.0588], [0.0168, 0.0622], [0.0150, 0.0660], [0.0128, 0.0720], [0.0119, 0.0760], [0, 0.0760]], { seg: 24, flat: 0.58, crease: 34 });
  // the hilt: the flanged bar (its edges show between the scales), the scales, the rivets, the foot
  const hx = (y) => lin1([[-0.0880, 0.0236], [-0.0800, 0.0232], [-0.0740, 0.0215], [-0.0660, 0.0172], [-0.0560, 0.0140], [-0.0300, 0.0121], [0.0000, 0.0116], [0.0300, 0.0119], [0.0525, 0.0128]])(y)[0];
  { const out = [], n = 26;
    for (let i = 0; i <= 12; i++) { const x = mix(-0.0236, 0.0236, i / 12); out.push([x, -0.0880 + 0.0074 * (1 - (x / 0.0236) ** 2)]); }   // the foot's hollow, left to right
    for (let i = 1; i <= n; i++) { const y = mix(-0.0880, 0.0525, i / n); out.push([hx(y), y]); }                                       // up the right side
    for (let i = n; i >= 1; i--) { const y = mix(-0.0880, 0.0525, i / n); out.push([-hx(y), y]); }                                      // down the left
    m.extrude(BZ, out, [], -0.0042, 0.0042, { crease: 30 });
    const footO = out.slice(0, 13);
    for (let i = 1; i <= 6; i++) { const y = mix(-0.0880, -0.0590, i / 6); footO.push([hx(y), y]); }
    for (let i = 6; i >= 1; i--) { const y = mix(-0.0880, -0.0590, i / 6); footO.push([-hx(y), y]); }
    m.extrude(BZ, footO, [], -0.0086, 0.0086, { crease: 30 });
  }
  { const rs = []; for (let i = 0; i <= 14; i++) { const y = mix(-0.0592, 0.0500, i / 14), hs = hx(y) - 0.0017, hz = 0.0094 + 0.0009 * Math.sin(PI * i / 14); rs.push(Array.from({ length: 22 }, (_, k) => { const q = secPt(k / 22 * TAU, hs, hz, 2.6); return [q[0], y, q[1]]; })); }
    m.loft(WD, rs, { uv: BOX, capStart: true, capEnd: true, crease: 40 }); }
  for (const sd of [1, -1]) {
    for (const y of [-0.0400, -0.0040, 0.0320]) { rivet(m, AU, [0, y, sd * 0.0101], [0, 0, sd], 0.0036, { h: 0.0026, seg: 12 }); loopRing(m, AU, [0, y, sd * 0.0100], [1, 0, 0], [0, 1, 0], 0.0044, 0.0006, { n: 14, seg: 4 }); }
    rivet(m, AU, [0, -0.0735, sd * 0.0086], [0, 0, sd], 0.0042, { h: 0.0026, seg: 12 });
  }
  const hi = m.bounds().hi[1];
  return { mesh: m, info: { length: +hi.toFixed(4), guard: 0.0525, pommel: 0.088, bladeLen: +Lt.toFixed(4), reach: +m.bounds().hi[0].toFixed(4) }, wear: HAND_WEAR };
}

/* ───────────────────────────── the war hammer ───────────────────────────── */

// ── a heavy head of iron, a block with a bevelled striking face at each end and a collar behind each, swelling a little
//    round the eye; on its two broad faces an interlace laid in silver (or in light), framed; along its top a word in the old
//    runes. A short haft of iron, a stretch of it twisted hot; straps riveted down from the head; a grip of leather wound
//    from the butt up, each turn lapping the last; an iron butt with a ring and a thong through it.
function hammer() {
  const m = new Mesh(), HD = 'hammer_head', RU = 'hammer_rune', GR = 'grip_brown', FE = 'hiltiron';
  const yh = 0.396;
  const st = [[-0.0794, 0.0200, 0.0160], [-0.0790, 0.0262, 0.0218], [-0.0782, 0.0300, 0.0255], [-0.0768, 0.0333, 0.0283], [-0.0752, 0.0342, 0.0292], [-0.0690, 0.0342, 0.0292], [-0.0675, 0.0360, 0.0310], [-0.0602, 0.0360, 0.0310],
    [-0.0588, 0.0336, 0.0286], [-0.0520, 0.0326, 0.0276], [-0.0300, 0.0322, 0.0286], [-0.0120, 0.0322, 0.0300], [0, 0.0322, 0.0302]].map(([x, a, b]) => [x * 1.07, a * 1.08, b * 1.08]);
  const HY = st[st.length - 1][1];
  const full = [...st, ...st.slice(0, -1).reverse().map(([x, a, b]) => [-x, a, b])];
  const sect = ([x, hy, hz]) => { const c = Math.min(0.0034, hy * 0.3, hz * 0.3); return [[hy, hz - c], [hy - c * 0.29, hz - c * 0.29], [hy - c, hz], [-hy + c, hz], [-hy + c * 0.29, hz - c * 0.29], [-hy, hz - c], [-hy, -hz + c], [-hy + c * 0.29, -hz + c * 0.29], [-hy + c, -hz], [hy - c, -hz], [hy - c * 0.29, -hz + c * 0.29], [hy, -hz + c]].map(([y, z]) => [x, yh + y, z]); };
  m.loft(HD, full.map(sect), { uv: BOX, capStart: true, capEnd: true, crease: 30 });
  const hzAt = (x) => lin1(st.map(([xx, , hz]) => [-xx, hz]).reverse())(Math.abs(x))[0];
  // the interlace: a closed knot (a Lissajous figure 3:2), its strands passing over and under by turns, inside a frame
  for (const sd of [1, -1]) {
    const onF = (x, y) => [x, yh + y, sd * (hzAt(x) + 0.0001)], N = 180, Ax = 0.0436, Ay = 0.0203;
    const C = Array.from({ length: N }, (_, i) => { const t = i / N * TAU; return [Ax * Math.cos(3 * t), Ay * Math.sin(2 * t)]; });
    const cuts = [];
    for (let i = 0; i < N; i++) for (let j = i + 2; j < N; j++) {
      if (i === 0 && j === N - 1) continue;
      const a = C[i], b = C[(i + 1) % N], c = C[j], d = C[(j + 1) % N], den = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0]); if (Math.abs(den) < 1e-14) continue;
      const u = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / den, v = ((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / den;
      if (u >= 0 && u < 1 && v >= 0 && v < 1) cuts.push(i + u, j + v);
    }
    cuts.sort((p, q) => p - q);
    // every other passage along the strand goes under; the strand that goes under is broken for 3.3 mm either side of it
    const S = [0]; for (let i = 1; i <= N; i++) S.push(S[i - 1] + Math.hypot(C[i % N][0] - C[i - 1][0], C[i % N][1] - C[i - 1][1]));
    const sAt = (c) => { const i = Math.floor(c); return mix(S[i], S[i + 1], c - i); }, Ltot = S[N], under = cuts.filter((_, k) => k % 2 === 1).map(sAt);
    const inGap = (i) => under.some((c) => { let d = Math.abs(S[i] - c); d = Math.min(d, Ltot - d); return d < 0.0033; });
    let run = []; const flush = () => { if (run.length > 2) { const pts = run.map(([x, y]) => onF(x, y)); ribbon(m, RU, pts, pts.map(() => [0, 0, sd]), 0.0023, 0.00056, { lift: -0.00024, lozenge: true }); } run = []; };
    let s0 = 0; while (!inGap(s0)) s0++; while (inGap(s0)) s0++;
    for (let k = 0; k <= N; k++) { const i = (s0 + k) % N; if (inGap(i)) flush(); else run.push(C[i]); }
    flush();
    // the frame: a rounded rectangle of the same
    const fr = [], fx = 0.0536, fy = 0.0257, rr = 0.0048;
    for (const [cx, cy, a0] of [[fx - rr, fy - rr, 0], [-fx + rr, fy - rr, 90], [-fx + rr, -fy + rr, 180], [fx - rr, -fy + rr, 270]]) for (let i = 0; i <= 4; i++) { const a = (a0 + 90 * i / 4) * D; fr.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]); }
    const frp = []; for (let i = 0; i < fr.length; i++) { const a = fr[i], b = fr[(i + 1) % fr.length], k = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.006)); for (let j = 0; j < k; j++) frp.push([mix(a[0], b[0], j / k), mix(a[1], b[1], j / k)]); }
    const pts = frp.map(([x, y]) => onF(x, y)); ribbon(m, RU, pts, pts.map(() => [0, 0, sd]), 0.0018, 0.00056, { lift: -0.00024, lozenge: true, loop: true, caps: false });
  }
  // the word along the top: ᚺ ᚨ ᛗ ᚨ ᚱ
  { const G = { h: [[[0.1, 0], [0.1, 1]], [[0.9, 0], [0.9, 1]], [[0.1, 0.66], [0.9, 0.36]]], a: [[[0.18, 0], [0.18, 1]], [[0.18, 1], [0.86, 0.68]], [[0.18, 0.68], [0.86, 0.36]]], m: [[[0.1, 0], [0.1, 1]], [[0.9, 0], [0.9, 1]], [[0.1, 1], [0.9, 0.52]], [[0.9, 1], [0.1, 0.52]]], r: [[[0.16, 0], [0.16, 1]], [[0.16, 1], [0.82, 0.78]], [[0.82, 0.78], [0.16, 0.55]], [[0.16, 0.55], [0.86, 0]]] };
    const word = ['h', 'a', 'm', 'a', 'r'], gw = 0.0092, gh = 0.0186, pitch = 0.0170, yT = yh + HY, list = [];
    word.forEach((c, i) => { const x0 = (i - 2) * pitch - gw / 2; for (const [a, b] of G[c]) list.push([[x0 + a[0] * gw, gh / 2 - a[1] * gh], [x0 + b[0] * gw, gh / 2 - b[1] * gh]]); });
    strokes(m, RU, list, (x, z) => ({ p: [x, yT, z], n: [0, 1, 0] }), 0.0017, 0.0003, { sink: 0.0003, step: 0.006 }); }
  // the haft: an iron bar of rounded-square section, twisted for a stretch
  { const hs = 0.0112, rs = [], tw = (y) => 3 * PI * smooth(0.150, 0.262, y);
    for (const y of [0.100, 0.118, 0.136, ...Array.from({ length: 31 }, (_, i) => 0.146 + 0.120 * i / 30), 0.282, 0.306, 0.330, 0.354, yh - 0.020]) { const a = tw(y); rs.push(Array.from({ length: 20 }, (_, k) => { const q = secPt((k + 0.5) / 20 * TAU, hs, hs, 5); return [q[0] * Math.cos(a) - q[1] * Math.sin(a), y, q[0] * Math.sin(a) + q[1] * Math.cos(a)]; })); }
    m.loft(FE, rs, { uv: BOX, capStart: true, capEnd: true, crease: 34 });
    for (const y of [0.146, 0.266]) turned(m, FE, [[0, y - 0.0040], [0.0168, y - 0.0034], [0.0174, y - 0.0016], [0.0174, y + 0.0016], [0.0168, y + 0.0034], [0, y + 0.0040]], { seg: 20, crease: 34 });
    // straps let into the head and riveted down the haft
    for (const sd of [1, -1]) { const tg = [[-0.0062, yh - 0.020], [0.0062, yh - 0.020], [0.0062, 0.304], [0, 0.294], [-0.0062, 0.304]]; m.extrude(FE, tg, [], sd > 0 ? hs - 0.0004 : -hs - 0.0019, sd > 0 ? hs + 0.0019 : -hs + 0.0004, { crease: 30 });
      for (const y of [0.318, 0.346]) rivet(m, FE, [0, y, sd * (hs + 0.0019)], [0, 0, sd], 0.0026, { h: 0.0017, seg: 8 }); } }
  // the grip: leather wound up from the butt, each turn lapping over the last
  turned(m, GR, [[0, -0.1120], [0.0128, -0.1120], [0.0128, 0.1000], [0, 0.1000]], { seg: 20, crease: 50 });
  { const p = 0.0205, y0 = -0.1105, y1 = 0.0985, wB = 0.0232, n = Math.floor((y1 - y0 - p) / p * 22), frames = [];
    for (let i = 0; i <= n; i++) { const ph = i / 22 * TAU, y = y0 + p / 2 + p * i / 22, r = 0.0128, o = [r * Math.sin(ph), y, r * Math.cos(ph)], out = radial(ph), tg = norm([Math.cos(ph) * r * TAU, p, -Math.sin(ph) * r * TAU]), lat = norm(cross(out, tg));
      frames.push({ p: o, n: lat, b: out }); }
    // the strip's section across it: thin at its upper edge (tucked under the next turn), thick at its lower (lying on the last)
    const sp = [[-wB / 2, 0.0001], [wB / 2, 0.0001], [wB / 2, 0.0004], [wB / 2 - 0.003, 0.0006], [-wB / 2 + 0.0026, 0.0013], [-wB / 2, 0.0012]];
    m.sweep(GR, sp, frames, { closed: true, caps: true, uv: BOX, crease: 40 }); }
  turned(m, FE, [[0, 0.0965], [0.0150, 0.0975], [0.0160, 0.0992], [0.0160, 0.1060], [0.0148, 0.1082], [0, 0.1095]], { seg: 20, crease: 34 });
  // the butt: an iron cap with a ring, a thong of leather through it
  turned(m, FE, [[0, -0.1405], [0.0080, -0.1402], [0.0128, -0.1385], [0.0160, -0.1350], [0.0172, -0.1300], [0.0172, -0.1215], [0.0160, -0.1180], [0.0150, -0.1135], [0.0138, -0.1105], [0, -0.1105]], { seg: 24, crease: 30 });
  turned(m, FE, [[0, -0.1440], [0.0030, -0.1438], [0.0036, -0.1418], [0.0030, -0.1396], [0, -0.1396]], { seg: 10, crease: 40 });
  loopRing(m, FE, [0, -0.1488, 0], [1, 0, 0], [0, 1, 0], 0.0058, 0.0015, { n: 16, seg: 6 });
  bentTube(m, GR, 6, curve([[0.0016, -0.1430, 0.0030], [0.0060, -0.1620, 0.0070], [0.0110, -0.1950, 0.0040], [0.0040, -0.2200, -0.0030], [-0.0070, -0.2010, -0.0060], [-0.0060, -0.1680, -0.0040], [-0.0016, -0.1430, -0.0030]], 20), () => [0.0040, 0.0011, 3], [0, 0, 1], { crease: 50 });
  return { mesh: m, info: { length: +(yh + 0.0360 * 1.08).toFixed(4), guard: 0.1095, pommel: 0.1546, bladeLen: +(2 * 0.0360 * 1.08).toFixed(4), head: [+(2 * 0.0794 * 1.07).toFixed(4), +(2 * 0.0360 * 1.08).toFixed(4), +(2 * 0.0310 * 1.08).toFixed(4)] }, wear: HAND_WEAR };
}

/* ───────────────────────────── the staff ───────────────────────────── */

// ── a rod of iron as thick as two fingers, lacquered a red so dark it is nearly black, held near one end like a sword; a broad
//    hoop of gold at either end, rimmed, a band of square spirals (the 回 fret) struck round it, a gold rose on the end-face; two
//    thin gold bands mark where the hand goes.
function staff() {
  const m = new Mesh(), IR = 'staff_iron', AU = 'staff_gold', r0 = 0.0147, yLo = -0.250, yHi = 1.250, HL = 0.150, KR = 1.06, KY = HL / 0.118;
  { const p = [[0, yLo + HL - 0.004]]; for (let i = 0; i <= 14; i++) p.push([r0, mix(yLo + HL - 0.004, yHi - HL + 0.004, i / 14)]); p.push([0, yHi - HL + 0.004]); turned(m, IR, p, { seg: 24, crease: 40 }); }
  // (the hoop's profile from its end-face inward: an end rounded off, a rim, a fillet, the band, a fillet, a rim, a step down onto the iron)
  const HOOP = [[0, 0], [0.0098, 0], [0.0118, 0.0005], [0.0150, 0.0016], [0.0166, 0.0036], [0.0172, 0.0062], [0.0172, 0.0098], [0.0182, 0.0108], [0.0182, 0.0168], [0.0172, 0.0178], [0.0170, 0.0240], [0.0176, 0.0246], [0.0176, 0.0262], [0.0170, 0.0268],
    [0.0170, 0.0896], [0.0176, 0.0902], [0.0176, 0.0918], [0.0170, 0.0924], [0.0172, 0.0986], [0.0182, 0.0996], [0.0182, 0.1056], [0.0172, 0.1066], [0.0168, 0.1120], [0.0150, 0.118], [0, 0.118]].map(([r, y]) => [r === 0 ? 0 : Math.max(r * KR, r0 + 0.0004), y * KY]);
  for (const [yEnd, dir] of [[yLo, 1], [yHi, -1]]) {
    turned(m, AU, dir > 0 ? HOOP.map(([r, y]) => [r, yEnd + y]) : HOOP.slice().reverse().map(([r, y]) => [r, yEnd - y]), { seg: 24, crease: 30 });
    fanPlate(m, AU, [0, yEnd - dir * 0.0002, 0], [0, -dir, 0], [1, 0, 0], 0.0094, { flutes: 8, scallop: 0.14, boss: 0.0036, rim: 0.0010, seg: 24 });
    // the fret: six square spirals round the band, each turned the other way from the last, between two fillets
    const r = 0.0170 * KR, U = 0.0158, g = U / 4, ym = yEnd + dir * 0.0582 * KY, path = [[0, 0], [4, 0], [4, 4], [0, 4], [0, 1], [3, 1], [3, 3], [1, 3], [1, 2], [2, 2]];
    for (let k = 0; k < 6; k++) {
      const ph0 = k / 6 * TAU, mir = k % 2 ? -1 : 1, list = [];
      for (let i = 0; i < path.length - 1; i++) { const P = ([a, b]) => [mir * (a - 2) * g, (b - 2) * g]; list.push([P(path[i]), P(path[i + 1])]); }
      strokes(m, AU, list, (s, t) => ({ p: onRev(r, ph0 + s / r, ym + t), n: radial(ph0 + s / r) }), 0.0015, 0.0008, { sink: 0.0004, step: 0.05 });
    }
    for (const t of [-0.0122, 0.0122]) turned(m, AU, [[0.0172 * KR, ym + t - 0.0008], [0.0180 * KR, ym + t - 0.0006], [0.0182 * KR, ym + t], [0.0180 * KR, ym + t + 0.0006], [0.0172 * KR, ym + t + 0.0008]], { seg: 28, crease: 50 });
  }
  for (const y of [-0.0580, 0.0580]) turned(m, AU, [[0, y - 0.0058], [0.0156, y - 0.0052], [0.0162, y - 0.0036], [0.0158, y - 0.0018], [0.0163, y], [0.0158, y + 0.0018], [0.0162, y + 0.0036], [0.0156, y + 0.0052], [0, y + 0.0058]], { seg: 24, crease: 50 });
  return { mesh: m, info: { length: yHi, guard: 0.0638, pommel: -yLo, bladeLen: +(yHi - 0.0638).toFixed(4) }, wear: HAND_WEAR };
}

/* ───────────────────────────── the round shield ───────────────────────────── */

// ── a deep dish of bronze over a wooden core, with a flat offset rim: the rim rolled over a wire at its edge and run round with
//    a cable of two strands; at the heart the gorgon's face in high relief, archaic — a round face under a frowning brow, almond
//    eyes staring from under heavy lids, a broad nose, a moustache over a grin with tusks, the tongue out over a beard of locks,
//    snail-curls along the brow and snakes writhing out from either side — inside a ring of pearls. Behind: the bare wood, a
//    hand-grip bound in leather on bronze mounts, a bronze band for the forearm with palmettes where it is riveted, a cord in
//    loops round the inside of the rim (held, as the arm is everywhere in this game, by the hand at the middle).
function roundShield() {
  const m = new Mesh(), FB = 'round_bronze', BS = 'round_boss', RM = 'round_rim', LE = 'gauntleather', WD = 'cudgel_wood';   // (the core's inside: wood dark with oil)
  const R = 0.425, Rd = 0.362, z0 = 0.006, Dp = 0.104, tW = 0.011;
  const g = (u) => 1 - 0.25 * u * u - 0.75 * u ** 4;
  const zf = (r) => z0 + Dp * g(Math.min(1, r / Rd)), zb = (r) => zf(r) - tW;
  const rOf = (v) => Rd * (1 - (1 - v) ** 1.35);
  m.grid(FB, 64, 16, (u, v) => { const a = u * TAU, r = rOf(v); return [Math.cos(a) * r, Math.sin(a) * r, zf(r)]; }, { uv: BOX, crease: 50, flip: true });
  m.grid(WD, 56, 12, (u, v) => { const a = u * TAU, r = rOf(v) * 0.995; return [Math.cos(a) * r, Math.sin(a) * r, zb(r)]; }, { uv: BOX, crease: 50 });
  // the rim: a lathe about the shield's axis (built about Y, then turned so that Y becomes Z)
  { const prof = [[0.3540, -0.0060], [0.3720, -0.0060], [0.3925, -0.0060], [0.4130, -0.0060]];   // (points across each flat face, so the wear bake sees it flat)
    for (let i = 0; i <= 8; i++) { const a = -PI / 2 + (i / 8) * PI; prof.push([0.4205 + 0.0072 * Math.cos(a), 0.0034 + 0.0072 * Math.sin(a)]); }
    prof.push([0.4135, 0.0106], [0.3990, 0.0106], [0.3845, 0.0106], [0.3700, 0.0106], [0.3668, 0.0122], [0.3630, 0.0134], [0.3592, 0.0124], [0.3560, 0.0090], [0.3540, 0.0010]);
    m.add(new Mesh().lathe(RM, prof, { seg: 64, uv: BOX, crease: 34, closed: true }), RX(PI / 2)); }
  // the cable on the rim's face: two strands crossing over and under
  { const N = 26, rc = 0.3918, A = 0.0086, zr = 0.0106, n = N * 7;
    for (const sd of [1, -1]) { const pts = []; for (let i = 0; i < n; i++) { const a = i / n * TAU, rr = rc + sd * A * Math.sin(N * a); pts.push([rr * Math.cos(a), rr * Math.sin(a), zr + 0.0017 + sd * 0.0010 * Math.cos(N * a)]); } tube(m, RM, pts, 0.0027, { seg: 5, loop: true }); }
  }
  // ── the gorgon. Its ground is a height field over a disc — the medallion, the roll of hair and beard round the face, the
  //    face with its frowning brows, the balls of the eyes, cheeks, a broad nose, the mouth cut back — and the crisp parts are
  //    modelled on it: lids, irises, moustache, lips, teeth, tusks, tongue, locks of the beard, snail-curls, snakes.
  const RB = 0.150, cyF = 0.004, FR = 0.104, top = (x, y) => zf(Math.hypot(x, y));
  const bump = (dx, dy, rx, ry) => { const q = (dx / rx) ** 2 + (dy / ry) ** 2; return q >= 1 ? 0 : (1 - q) ** 1.6; };
  const segD = (x, y, ax, ay, bx, by) => { const vx = bx - ax, vy = by - ay, t = clamp(((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy)); return Math.hypot(x - ax - vx * t, y - ay - vy * t); };
  const MW = 0.064, yU = (x) => -0.036 - 0.0045 * Math.max(0, 1 - (x / MW) ** 2), yL = (x) => -0.036 - 0.034 * Math.max(0, 1 - (x / MW) ** 2) ** 0.9;
  const EX = 0.037, EY = 0.016, EA = 0.025, tilt = (sx, dx) => 0.0022 * clamp(sx * dx / EA, -1, 1);
  const eyeUp = (sx, dx) => EY + tilt(sx, dx) + 0.0135 * Math.max(0, 1 - (dx / EA) ** 2) ** 0.85, eyeLo = (sx, dx) => EY + tilt(sx, dx) - 0.0098 * Math.max(0, 1 - (dx / EA) ** 2) ** 0.9;
  const hG = (x, y) => {
    const r = Math.hypot(x, y), rf = Math.hypot(x, y - cyF);
    let h = 0.0045 * smooth(RB, RB - 0.006, r) - 0.0008 * smooth(RB - 0.002, RB, r);
    h += 0.0095 * Math.max(0, Math.sin(PI * clamp((rf - 0.094) / 0.052))) ** 0.8 * smooth(RB, RB - 0.006, r);
    h += 0.0175 * Math.max(0, 1 - (rf / FR) ** 2) ** 0.6;
    for (const sx of [-1, 1]) {
      h += 0.0060 * Math.exp(-((segD(x, y, sx * 0.009, 0.033, sx * 0.064, 0.048) / 0.0115) ** 2));   // (the brow's swelling: its crisp ridge is modelled below)
      const dx = x - sx * EX, q = (dx / 0.024) ** 2 + ((y - EY - tilt(sx, dx)) / 0.0128) ** 2; if (q < 1) h += 0.0060 * Math.sqrt(1 - q);
      h -= 0.0022 * bump(dx, y - EY, 0.033, 0.0215);
      h += 0.0072 * bump(x - sx * 0.060, y + 0.018, 0.024, 0.021);
      h -= 0.0045 * bump(x - sx * 0.0115, y + 0.0235, 0.0052, 0.0034);
    }
    { const t = clamp((0.030 - y) / 0.050), wn = mix(0.0065, 0.0215, t ** 0.9), k = Math.max(0, 1 - (x / wn) ** 2) ** 0.8 * smooth(0.036, 0.026, y) * smooth(-0.030, -0.021, y); h += 0.016 * k * (0.4 + 0.6 * t); }
    if (Math.abs(x) < MW) { const d = Math.min(yU(x) - y, y - yL(x), (MW - Math.abs(x)) * 0.6); if (d > 0) h -= 0.0090 * smooth(0, 0.005, d); }
    return h;
  };
  const gAt = (x, y, lift = 0) => { const r = Math.hypot(x, y); return [x, y, (r < RB ? top(x, y) + hG(x, y) : zf(r) - 0.0008) + lift]; };
  const gN = (x, y) => { const e = 0.0007, a = gAt(x + e, y), b = gAt(x - e, y), c = gAt(x, y + e), d = gAt(x, y - e); return norm(cross(sub(a, b), sub(c, d))); };
  m.grid(BS, 68, 36, (u, v) => { const a = u * TAU, r = RB * v ** 1.1; return gAt(Math.cos(a) * r, Math.sin(a) * r); }, { uv: BOX, crease: 46, flip: true });
  const onG = (pts, lift = 0) => pts.map(([x, y]) => gAt(x, y, lift)), nG = (pts) => pts.map(([x, y]) => gN(x, y));
  for (const sx of [-1, 1]) {
    // the eyes: almond-shaped, the upper lid heavy, the iris half under it, a drilled pupil
    const up = [], lo = []; for (let i = 0; i <= 16; i++) { const dx = mix(-EA, EA, i / 16); up.push([sx * EX + dx, eyeUp(sx, dx) + 0.0004]); lo.push([sx * EX + dx, eyeLo(sx, dx) - 0.0004]); }
    bead(m, BS, onG(up, 0.0012), nG(up), 0.0025, { seg: 6 }); bead(m, BS, onG(lo, 0.0008), nG(lo), 0.0017, { seg: 5 });
    const ir = []; for (let i = 0; i <= 28; i++) { const a = -PI / 2 + (i / 28 - 0.5) * 1.62 * PI, x = sx * EX + 0.0086 * Math.cos(a), y = EY + 0.0012 + 0.0086 * Math.sin(a); if (y < eyeUp(sx, x - sx * EX) - 0.0018 && y > eyeLo(sx, x - sx * EX) + 0.0008) ir.push([x, y]); }
    if (ir.length > 2) bead(m, BS, onG(ir, 0.0004), nG(ir), 0.0009, { seg: 5 });
    rivet(m, BS, gAt(sx * EX, EY + 0.0010, -0.0002), gN(sx * EX, EY + 0.001), 0.0033, { h: 0.0016, seg: 10 });
    // the brow: a hard ridge, frowning down toward the nose
    tube(m, BS, onG(curve([[sx * 0.008, 0.0318], [sx * 0.024, 0.0385], [sx * 0.043, 0.0455], [sx * 0.060, 0.0482], [sx * 0.071, 0.0455]].map(([x, y]) => [x, y, 0]), 14), 0.0022), 0.0040, { seg: 6, rk: (t) => 1 - 0.55 * t * t });
    // the moustache, curling up at the corners of the grin
    tube(m, BS, onG(curve([[sx * 0.007, -0.0305], [sx * 0.022, -0.0335], [sx * 0.038, -0.0338], [sx * 0.052, -0.0318], [sx * 0.062, -0.0262], [sx * 0.065, -0.0195], [sx * 0.0605, -0.0150], [sx * 0.0555, -0.0170]].map(([x, y]) => [x, y, 0]), 18), 0.0016), 0.0027, { seg: 5, rk: (t) => 1 - 0.5 * t });
    // the tusks: the upper pair hang, the lower pair rise outside them over the lip
    bentTube(m, BS, 6, onG([[sx * 0.040, yU(0.040) + 0.002], [sx * 0.0425, yU(0.040) - 0.012], [sx * 0.0405, yU(0.040) - 0.0265]], 0.0030), (t) => [0.0042 * (1 - 0.9 * t) + 0.0003, 0.0042 * (1 - 0.9 * t) + 0.0003, 2], [0, 0, 1], { crease: 50 });
    bentTube(m, BS, 6, onG([[sx * 0.054, yL(0.054) - 0.002], [sx * 0.0575, yL(0.054) + 0.011], [sx * 0.0560, yL(0.054) + 0.0245]], 0.0034), (t) => [0.0040 * (1 - 0.9 * t) + 0.0003, 0.0040 * (1 - 0.9 * t) + 0.0003, 2], [0, 0, 1], { crease: 50 });
    for (const x of [0.030, 0.041]) { const y = yL(x) + 0.0042, z = top(sx * x, y) + hG(sx * x, y); m.box(BS, [sx * x - 0.0032, y - 0.0036, z - 0.002], [sx * x + 0.0032, y + 0.0036, z + 0.0044], { ch: 0.0012 }); }
  }
  { const up = [], lo = []; for (let i = 0; i <= 22; i++) { const x = mix(-0.062, 0.062, i / 22); up.push([x, yU(x) + 0.0006]); lo.push([x, yL(x) - 0.0008]); }
    bead(m, BS, onG(up, 0.0014), nG(up), 0.0022, { seg: 6 }); bead(m, BS, onG(lo, 0.0018), nG(lo), 0.0026, { seg: 6 });
    for (let k = 0; k < 6; k++) { const x = (k - 2.5) * 0.0080, y = yU(x) - 0.0046, z = top(x, y) + hG(x, y); m.box(BS, [x - 0.0033, y - 0.0037, z - 0.002], [x + 0.0033, y + 0.0037, z + 0.0046], { ch: 0.0013 }); } }
  // the tongue, out over the chin, a furrow down it
  { const pts = [[0, -0.0440], [0, -0.0600], [0, -0.0760], [0, -0.0920], [0, -0.1080]].map(([x, y], i) => [x, y, top(x, y) + Math.max(0, hG(x, y)) + [0.0006, 0.0055, 0.0090, 0.0100, 0.0095][i]]);
    bentTube(m, BS, 12, curve(pts, 12), (t) => [0.0062 + 0.0145 * Math.sin(PI * t ** 0.8) ** 0.6, 0.0048 * (1 - 0.3 * t), 2.6, -0.0013, 0, 0.22], [0, 0, 1], { crease: 40 }); }
  // the beard: locks hanging round the jaw either side of the tongue
  for (const ad of [-57, -68, -79, -101, -112, -123]) { const a = ad * D, c = [Math.cos(a), Math.sin(a)], s = [-c[1], c[0]], fl = ad < -90 ? -1 : 1;
    const p2 = Array.from({ length: 7 }, (_, i) => { const t = i / 6, rf = mix(0.097, 0.143, t), w = fl * 0.0048 * Math.sin(t * 1.6 * PI); return [c[0] * rf + s[0] * w, cyF + c[1] * rf + s[1] * w]; });
    tube(m, BS, onG(curve(p2.map(([x, y]) => [x, y, 0]), 12), 0.0024), 0.0044, { seg: 6, rk: (t) => 1 - 0.7 * t ** 1.3 }); }
  // snail-curls along the brow
  for (let k = 0; k < 11; k++) { const a = (27 + 126 * k / 10) * D, c = [0.121 * Math.cos(a), cyF + 0.121 * Math.sin(a)];
    tube(m, BS, onG(spiral(c, 0.0102, 0.0022, 1.35, a + PI, k % 2 ? 1 : -1, 13), 0.0020), 0.0027, { seg: 5, rk: (t) => 1 - 0.35 * t }); }
  // snakes, five either side, writhing out from the hair over the face of the shield
  const snakeAngles = [];
  for (const sx of [-1, 1]) for (const [ad, ph] of [[27, 0], [3, 1.3], [-21, 0.5], [-45, 1.8]]) {
    const a = (sx > 0 ? ad : 180 - ad) * D, dir = [Math.cos(a), Math.sin(a)], side = [-dir[1], dir[0]]; snakeAngles.push(a);
    const p2 = Array.from({ length: 11 }, (_, i) => { const t = i / 10, rf = mix(0.124, 0.208, t), w = 0.0105 * Math.sin(t * 1.7 * PI + ph) * smooth(0, 0.3, t); return [dir[0] * rf + side[0] * w, cyF + dir[1] * rf + side[1] * w]; });
    const body = onG(curve(p2.map(([x, y]) => [x, y, 0]), 16), 0.0040);
    // the body thickening a little toward the neck, then the head: broad and flat, a blunt snout
    bentTube(m, BS, 6, body, (t) => { const w = t < 0.8 ? 0.0034 + 0.0012 * t : 0.0046 + 0.0034 * Math.sin(PI * 0.5 * clamp((t - 0.8) / 0.12)) * (1 - clamp((t - 0.93) / 0.07) ** 2) - 0.0022 * clamp((t - 0.93) / 0.07) ** 2; return [w, Math.min(w, 0.0046) * 0.85, 2.2]; }, [0, 0, 1], { crease: 50 });
    { const n = body.length, hd = body[n - 3], tg = norm(sub(body[n - 1], body[n - 4])), sd2 = norm(cross([0, 0, 1], tg)); for (const k of [-1, 1]) rivet(m, BS, add(add(hd, mul(sd2, k * 0.0046)), [0, 0, 0.0030]), norm(add(mul(sd2, k * 0.7), [0, 0, 1])), 0.0012, { h: 0.0010, seg: 5 }); }
      }
  // the ring of pearls round the medallion (left out where a snake crosses it)
  for (let k = 0; k < 48; k++) { const a = k / 48 * TAU; if (snakeAngles.some((b) => { let d = Math.abs(a - ((b + TAU) % TAU)); d = Math.min(d, TAU - d); return d < 0.06; })) continue;
    const r = RB + 0.0048; rivet(m, BS, [r * Math.cos(a), r * Math.sin(a), zf(r) + 0.0002], gN(r * Math.cos(a), r * Math.sin(a)), 0.0031, { h: 0.0026, seg: 4 }); }
  // ── behind: the hand-grip on two bronze mounts, the forearm's band, the cord round the rim
  const gx = -0.020, gyy = 0.0, HZ = 0.060, zh = zb(Math.hypot(gx, gyy)) - HZ, sx0 = 0.190, zbXY = (x, y) => zb(Math.hypot(x, y));
  // a plate laid on the back: built flat at its centre, then bent so that it keeps its height above the curved wood everywhere
  const onBack = (cx, cy, off, build) => { const g = new Mesh(), z0 = zbXY(cx, cy) - off; build(g, z0); g.deform(([x, y, z]) => [x, y, zbXY(x, y) - off - (z0 - z)]); m.add(g); };
  { const p = [[0, -0.058]]; for (let i = 0; i <= 28; i++) p.push([0.0118 * (0.94 + 0.1 * Math.sin(PI * i / 28)) + (i % 2 ? 0.0006 : 0), mix(-0.056, 0.056, i / 28)]); p.push([0, 0.058]); turned(m, LE, p, { seg: 10, crease: 60, at: [gx, gyy, zh] }); }
  for (const sy of [-1, 1]) {
    const y = gyy + sy * 0.072, zz = zbXY(gx, y);
    bentTube(m, RM, 6, [[gx, y, zz + 0.002], [gx, y, zh + 0.024], [gx, gyy + sy * 0.0675, zh + 0.006], [gx, gyy + sy * 0.055, zh]], () => [0.0048, 0.0048, 2.4], [0, 0, -1], { crease: 40 });
    void zz; onBack(gx, y, -0.0006, (g, z0) => fanPlate(g, RM, [gx, y, z0], [0, 0, -1], [0, sy, 0], 0.0150, { flutes: 8, scallop: 0.16, boss: 0.0034, rim: 0.0016, seg: 24 }));
  }
  { const stand = 0.186, hl = 0.082, cy = gyy - 0.028, n = 18, pts = [];
    for (let i = 0; i <= n; i++) { const a = PI * i / n, y = cy - Math.cos(a) * hl; pts.push([sx0, y, zbXY(sx0, y) - 0.0024 - Math.sin(a) ** 0.62 * stand]); }
    bentTube(m, RM, 8, pts, () => [0.0016, 0.0200, 4], [1, 0, 0], { crease: 40 });
    for (const sy of [-1, 1]) { const y = cy + sy * hl, zz = zbXY(sx0, y); onBack(sx0, y + sy * 0.012, 0.0004, (g, z0) => fanPlate(g, RM, [sx0, y + sy * 0.012, z0], [0, 0, -1], [0, sy, 0], 0.0230, { flutes: 7, scallop: 0.22, egg: 0.32, boss: 0.0040, rim: 0.0018, seg: 28 }));
      for (const dx of [-0.010, 0.010]) rivet(m, RM, [sx0 + dx, y, zz - 0.0040], [0, 0, -1], 0.0028, { h: 0.0018, seg: 8 }); } }
  { const K = 12, rA = 0.334, pts = [];
    for (let k = 0; k < K; k++) {
      const a0 = (k + 0.25) / K * TAU, a1 = (k + 1.25) / K * TAU, at = (a, r, dz) => [r * Math.cos(a), r * Math.sin(a), zb(r) - dz];
      rivet(m, RM, at(a0, rA, 0.0004), [0, 0, -1], 0.0040, { h: 0.0028, seg: 6 }); loopRing(m, RM, at(a0, rA, 0.0060), [Math.cos(a0), Math.sin(a0), 0], [0, 0, -1], 0.0050, 0.0011, { n: 9, seg: 4 });
      for (let i = 0; i < 8; i++) { const t = i / 8, a = mix(a0, a1, t), sag = Math.sin(PI * t) ** 0.9; pts.push(at(a, rA - 0.020 * sag, 0.0060 + 0.026 * sag)); }
    }
    tube(m, LE, pts, 0.0024, { seg: 6, loop: true }); }
  return { mesh: m, info: { grip: [gx, gyy, +(zh + 0.04).toFixed(4)], strap: [sx0, gyy, +(zh + 0.04).toFixed(4)], w: +(2 * (R + 0.0027)).toFixed(4), h: +(2 * (R + 0.0027)).toFixed(4) }, wear: SHIELD_WEAR };
}

/** The model of one of the homage arms: {mesh, info, wear}. */
export function item3(id) {
  switch (id) {
    case 'w_beam': return beam();
    case 'w_katana': return katana();
    case 'w_jian': return jian();
    case 'w_khopesh': return khopesh();
    case 'w_hammer': return hammer();
    case 'w_staff': return staff();
    case 's_round': return roundShield();
    default: throw new Error('no such item in the third set: ' + id);
  }
}

// Things for the harbour in the sea cave: boats, a crane, nets, an anchor, bollards, coils of rope, torch posts.
// Each is built at its own origin (the boats with the waterline at y = 0, the rest standing on y = 0).
import { Mesh } from '../lib/mesh.js';
import { T, RY, RX, RZ, X, basis, RNG } from '../lib/math.js';
import { polyFrames } from '../lib/paths.js';

const PI = Math.PI;

/** A beam (rectangular section w × h) from a to b; `up` picks the section's orientation. */
function beam(m, mat, a, b, w, h, o = {}) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d), vertical = Math.abs(d[1]) > 0.9 * L;
  m.sweep(mat, [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], polyFrames([a, b], { up: vertical ? [0, 0, 1] : [0, 1, 0] }), { closed: true, caps: true, ...o });
}
/** A round pole (radius r) from a to b. */
function pole(m, mat, a, b, r, seg = 8, o = {}) {
  const pr = []; for (let i = 0; i < seg; i++) { const t = i / seg * 2 * PI; pr.push([Math.cos(t) * r, Math.sin(t) * r]); }
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d);
  m.sweep(mat, pr, polyFrames([a, b], { up: Math.abs(d[1]) > 0.9 * L ? [0, 0, 1] : [0, 1, 0] }), { closed: true, caps: true, ...o });
}
/** A rope hanging from a to b with a little sag. */
export function rope(m, a, b, sag = 0.05, r = 0.018) {
  const pts = []; for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * PI) * sag, a[2] + (b[2] - a[2]) * t]); }
  const pr = []; for (let i = 0; i < 5; i++) { const t = i / 5 * 2 * PI; pr.push([Math.cos(t) * r, Math.sin(t) * r]); }
  m.sweep('rope', pr, polyFrames(pts, { up: [0, 1, 0] }), { closed: true, caps: false, noCollide: true, noShadow: false });
}

/**
 * A clinker-built working boat, double-ended, its waterline at y = 0, bow toward +x. o: {L, B (beam), D (depth amidships),
 * draft (how much of D is under water), mast, seed, collide (hull and floor solid, for one that is walked into)}.
 * Outer planking oak with a red strake under the gunwale; the inside paler; thwarts, floorboards, stem and sternpost, oars.
 */
export function boat(o = {}) {
  const L = o.L ?? 7, B = o.B ?? 2.2, D = o.D ?? 1.0, draft = o.draft ?? 0.45, m = new Mesh(), rng = RNG(o.seed ?? 3);
  const col = o.collide ? {} : { noCollide: true };
  const ns = 22, nu = 9;
  const hb = (s) => B / 2 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(s), 2.4)), 0.62);      // half-breadth at the gunwale
  const sheer = (s) => D - draft + 0.32 * Math.pow(Math.abs(s), 3.2);                         // gunwale height (rises to the ends)
  const keel = (s) => -draft * (1 - 0.35 * s * s);                                             // keel line
  // a point of the hull: s along (−1 stern … +1 bow), u from the keel (0) to the gunwale (1), side ±1; inset for the inside skin
  const P3 = (s, u, side, inset = 0) => {
    const b = hb(s) * Math.pow(Math.sin(u * PI / 2), 0.75), y0 = keel(s), y1 = sheer(s), y = y0 + (y1 - y0) * Math.pow(u, 1.35);
    return [s * L / 2, y + inset * 0.6, side * Math.max(0, b - inset)];
  };
  const S = (i) => -1 + 2 * i / ns;
  for (const side of [-1, 1]) {
    // outer skin in two parts: the hull, and the painted strake under the gunwale
    m.grid('oak', ns, nu - 2, (a, b) => P3(-0.985 + 1.97 * a, b * (nu - 2) / nu, side), { flip: side < 0, crease: 40, ...col });
    m.grid('paint_red', ns, 2, (a, b) => P3(-0.985 + 1.97 * a, (nu - 2 + b * 2) / nu, side), { flip: side < 0, crease: 40, ...col });
    // inner skin
    m.grid('oak_pale', ns, nu, (a, b) => P3(-0.94 + 1.88 * a, 0.06 + b * 0.94, side, 0.05), { flip: side > 0, crease: 40, noCollide: true });
    // the gunwale's cap: a rail along the top of the side
    const top = []; for (let i = 1; i < ns; i++) { const s = S(i); top.push(P3(s * 0.985, 1, side, 0.0)); }
    m.sweep('oak', [[-0.03, -0.035], [0.05, -0.035], [0.05, 0.03], [-0.03, 0.03]], polyFrames(top, { up: [0, 1, 0] }), { closed: true, caps: true, ...col });
    // clinker lands: a thin lap along each strake
    for (let k = 1; k < nu - 2; k++) { const pts = []; for (let i = 1; i < ns; i++) pts.push(P3(S(i) * 0.985, k / nu, side, -0.012)); m.sweep('oak', [[0, -0.012], [0.016, -0.012], [0.016, 0.012], [0, 0.012]], polyFrames(pts, { up: [0, 1, 0] }), { closed: true, caps: false, noCollide: true }); }
  }
  // stem and sternpost: curved timbers rising from the keel at the ends
  for (const e of [-1, 1]) {
    const pts = []; for (let k = 0; k <= 6; k++) { const t = k / 6, s = e * (0.86 + 0.14 * t); pts.push([s * L / 2 + e * t * 0.18, keel(s) + (sheer(s) + 0.28 - keel(s)) * Math.pow(t, 0.9), 0]); }
    m.sweep('oak', [[-0.06, -0.05], [0.06, -0.05], [0.06, 0.05], [-0.06, 0.05]], polyFrames(pts, { up: [0, 0, 1] }), { closed: true, caps: true, ...col });
  }
  // keel
  { const pts = []; for (let i = 2; i < ns - 1; i++) { const s = S(i) * 0.9; pts.push([s * L / 2, keel(s) - 0.04, 0]); } m.sweep('oak', [[-0.06, -0.06], [0.06, -0.06], [0.06, 0.04], [-0.06, 0.04]], polyFrames(pts, { up: [0, 0, 1] }), { closed: true, caps: true, noCollide: true }); }
  // floorboards and thwarts
  // floorboards high enough to stand on above the waterline, as wide as the hull is there (the sea stays outside)
  const yf = keel(0) + 0.45, uf = Math.pow((yf - keel(0)) / (sheer(0) - keel(0)), 1 / 1.35), wf = hb(0) * Math.pow(Math.sin(uf * PI / 2), 0.75) - 0.06;
  m.box('oak_pale', [-L * 0.32, yf - 0.03, -wf], [L * 0.32, yf, wf], { ...col, tint: 'rand' });
  for (const s of [-0.48, -0.12, 0.26]) { const y = sheer(s) - 0.32, w = hb(s) - 0.06; m.box('oak_pale', [s * L / 2 - 0.13, y - 0.05, -w], [s * L / 2 + 0.13, y, w], { ch: 0.01, noCollide: true, tint: 'rand' }); }
  if (o.collide) {     // what the feet find: the floor, and walls up to the gunwale (so nobody walks out through the side)
    m.quad('dark', [-L * 0.36, yf, -wf - 0.2], [L * 0.36, yf, -wf - 0.2], [L * 0.36, yf, wf + 0.2], [-L * 0.36, yf, wf + 0.2], { colOnly: true });
  }
  // oars across the thwarts, and a mast with its sail furled on the yard
  for (const s of [-1, 1]) { const y = sheer(0) - 0.28; pole(m, 'oak_pale', [-L * 0.28 + s * 0.12, y + 0.02, -hb(0) * 0.6 + s * 0.2], [L * 0.22 + s * 0.1, y + 0.05, hb(0) * 0.7 + s * 0.05], 0.025, 6, { noCollide: true }); }
  if (o.mast) {
    const x = L * 0.12, h = o.mast;
    pole(m, 'oak', [x, yf, 0], [x, yf + h, 0], 0.07, 8, { noCollide: true });
    const yy = yf + h * 0.82; pole(m, 'oak_pale', [x, yy, -L * 0.3], [x, yy, L * 0.3], 0.045, 6, { noCollide: true });
    m.add(new Mesh().lathe('cloth_red', [[0, -L * 0.27], [0.12, -L * 0.25], [0.16, -L * 0.1], [0.17, 0], [0.16, L * 0.1], [0.12, L * 0.25], [0, L * 0.27]], { seg: 9, noCollide: true }), basis([0, 0, 1], [1, 0, 0], [0, 1, 0], [x + 0.02, yy - 0.16, 0]));
    rope(m, [x, yf + h, 0], [L * 0.46, sheer(0.92) + 0.05, 0], 0.08); rope(m, [x, yf + h, 0], [-L * 0.46, sheer(-0.92) + 0.05, 0], 0.08);
    for (const s of [-1, 1]) rope(m, [x, yf + h * 0.9, 0], [x - 0.3, sheer(0.1), s * (hb(0.1) - 0.02)], 0.03);
  }
  m.flag(4);   // (small, low and under the cave's roof: no shadow worth its cost)
  return m;
}

/** A timber post crane: stone base, post, raking jib with a brace, rope to a hook with a bundle of goods in a net. */
export function crane(o = {}) {
  const m = new Mesh(), H = o.H ?? 5.6, J = o.J ?? 4.6, a = o.a ?? 0.32;
  m.box('ashlar', [-0.85, 0, -0.85], [0.85, 0.55, 0.85], { ch: 0.04 });
  beam(m, 'oak', [0, 0.55, 0], [0, H, 0], 0.36, 0.36);
  const tip = [J * Math.cos(a), H - 0.3 + J * Math.sin(a), 0], root = [0, H - 0.3, 0];
  beam(m, 'oak', root, tip, 0.24, 0.28);
  beam(m, 'oak', [0, H - 2.4, 0], [J * 0.55 * Math.cos(a), H - 0.3 + J * 0.55 * Math.sin(a), 0], 0.18, 0.18);
  for (const y of [0.9, H - 0.6]) m.box('iron', [-0.2, y - 0.05, -0.2], [0.2, y + 0.05, 0.2], { noCollide: true });
  // the block at the tip, the fall of rope, the hook and the load
  m.add(new Mesh().lathe('oak', [[0, -0.12], [0.14, -0.1], [0.16, 0], [0.14, 0.1], [0, 0.12]], { seg: 10, noCollide: true }), basis([0, 0, 1], [1, 0, 0], [0, 1, 0], [tip[0], tip[1] - 0.2, 0]));
  const yl = o.load ?? 1.9;
  rope(m, [tip[0], tip[1] - 0.3, 0], [tip[0], yl + 0.9, 0], 0, 0.022);
  rope(m, root, [0.25, 1.2, 0.2], 0.3, 0.02);
  m.add(new Mesh().lathe('iron', [[0.0, 0], [0.05, 0.02], [0.05, 0.25], [0.0, 0.27]], { seg: 6, noCollide: true }), T(tip[0], yl + 0.62, 0));
  // the load: a net bag of casks (lumps under a rope-coloured skin)
  const bag = new Mesh(); bag.lathe('rope', [[0, -0.55], [0.42, -0.45], [0.6, -0.1], [0.55, 0.25], [0.25, 0.5], [0, 0.58]], { seg: 12, noCollide: true });
  m.add(bag, T(tip[0], yl, 0));
  m.flag(4);
  return m;
}

/** A net hung to dry from a rail between two posts (posts at x = 0 and x = L), drooping in folds. */
export function netRack(o = {}) {
  const m = new Mesh(), L = o.L ?? 4.2, H = o.H ?? 2.3, rng = RNG(o.seed ?? 5);
  for (const x of [0, L]) { beam(m, 'oak', [x, 0, 0], [x, H + 0.12, 0], 0.16, 0.16); m.box('oak', [x - 0.25, 0, -0.25], [x + 0.25, 0.08, 0.25], { noCollide: true }); }
  beam(m, 'oak', [-0.1, H, 0], [L + 0.1, H, 0], 0.1, 0.12);
  const f = (u, v) => { const x = 0.12 + u * (L - 0.24), fold = Math.sin(u * PI * 7 + rng() * 0.2) * 0.06 * v; return [x, H - 0.04 - v * (H - 0.35) - Math.sin(u * PI) * 0.15 * v, (v * 0.25 + fold) * (o.side ?? 1)]; };
  m.grid('rope', 24, 6, f, { noCollide: true });
  m.grid('rope', 24, 6, f, { noCollide: true, flip: true });
  m.flag(4);
  return m;
}

/** A heap of net on the ground (lumpy dome of rope). */
export function netHeap(o = {}) {
  const m = new Mesh(), r = o.r ?? 0.9, rng = RNG(o.seed ?? 11);
  const prof = []; for (let i = 0; i <= 7; i++) { const t = i / 7; prof.push([r * Math.cos(t * PI / 2) * (1 + 0.08 * Math.sin(i * 2.3)), (o.h ?? 0.45) * Math.sin(t * PI / 2)]); }
  m.lathe('rope', prof, { seg: 14, noCollide: true });
  for (let i = 0; i < 4; i++) m.add(new Mesh().lathe('iron', [[0, -0.03], [0.06, -0.02], [0.06, 0.02], [0, 0.03]], { seg: 6, noCollide: true }), T((rng() - 0.5) * r * 1.2, 0.04, (rng() - 0.5) * r * 1.2));
  m.flag(4);
  return m;
}

/** A coil of rope lying on the ground. */
export function coil(o = {}) {
  const m = new Mesh(), R = o.R ?? 0.35, n = o.n ?? 4, r = 0.03;
  for (let k = 0; k < n; k++) { const rr = R - k * 0.045; m.lathe('rope', [[rr - r, k * 0.02], [rr, k * 0.02 + r], [rr + r, k * 0.02], [rr, k * 0.02 - r + 0.001]], { seg: 16, noCollide: true }); }
  m.flag(4);
  return m;
}

/** A stone mooring bollard. */
export function bollard() {
  const m = new Mesh();
  m.lathe('trim', [[0, 0], [0.26, 0], [0.26, 0.1], [0.2, 0.16], [0.17, 0.55], [0.23, 0.62], [0.24, 0.72], [0.16, 0.8], [0, 0.82]], { seg: 14 });
  return m;
}

/** A great iron anchor lying on its side or leaning (origin at the crown, shank along +y). */
export function anchor(o = {}) {
  const m = new Mesh(), L = o.L ?? 2.4;
  pole(m, 'iron', [0, 0, 0], [0, L, 0], 0.07, 8);
  const arm = (s) => { const pts = []; for (let k = 0; k <= 8; k++) { const t = k / 8, a = t * 1.15; pts.push([s * Math.sin(a) * 0.85, 0.85 - Math.cos(a) * 0.85 + 0.0, 0]); } return pts; };
  for (const s of [-1, 1]) {
    const pts = arm(s); m.sweep('iron', [[-0.06, -0.05], [0.06, -0.05], [0.06, 0.05], [-0.06, 0.05]], polyFrames(pts, { up: [0, 0, 1] }), { closed: true, caps: true });
    const e = pts[pts.length - 1]; m.box('iron', [e[0] - 0.12 + s * 0.05, e[1] - 0.02, -0.16], [e[0] + 0.12 + s * 0.05, e[1] + 0.32, 0.16], { ch: 0.02 });
  }
  beam(m, 'oak', [0, L - 0.35, -0.9], [0, L - 0.35, 0.9], 0.14, 0.14);
  m.add(new Mesh().lathe('iron', [[0.15, -0.03], [0.19, 0], [0.15, 0.03], [0.11, 0]], { seg: 12 }), basis([1, 0, 0], [0, 0, 1], [0, 1, 0], [0, L + 0.17, 0]));
  return m;
}

/** A torch post: an oak post with an iron basket on top (the fire is an anchor, lit in the bake). */
export function torchPost(m, p, h = 2.6) {
  const g = new Mesh();
  beam(g, 'oak', [0, 0, 0], [0, h, 0], 0.16, 0.16);
  g.box('trim', [-0.3, 0, -0.3], [0.3, 0.25, 0.3], { ch: 0.03 });
  g.anchor('brazier', [0, h + 0.02, 0], { kind: 'bowl-small' });
  m.add(g, T(p[0], p[1], p[2]));
}

/** A gangway: two planks side by side with cleats, from a to b. */
export function gangway(m, a, b, w = 0.75, o = {}) {
  const d = [b[0] - a[0], b[2] - a[2]], L = Math.hypot(d[0], d[1]), side = [-d[1] / L * w / 2, d[0] / L * w / 2];
  const g = new Mesh();
  for (const s of [-1, 1]) {
    const o2 = [side[0] * (s > 0 ? 0.02 : -1), 0, side[1] * (s > 0 ? 0.02 : -1)];
    const A = [a[0] + o2[0], a[1], a[2] + o2[2]], B = [b[0] + o2[0], b[1], b[2] + o2[2]];
    g.quad('oak_pale', A, B, [B[0] + side[0] * 0.98, B[1], B[2] + side[1] * 0.98], [A[0] + side[0] * 0.98, A[1], A[2] + side[1] * 0.98], o.collide === false ? { noCollide: true } : {});
  }
  for (let i = 1; i < 7; i++) { const t = i / 7, c = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + 0.02, a[2] + (b[2] - a[2]) * t]; beam(g, 'oak', [c[0] - side[0], c[1], c[2] - side[1]], [c[0] + side[0], c[1], c[2] + side[1]], 0.05, 0.03, { noCollide: true }); }
  m.add(g);
}

/** Lobster pot: a domed basket of withies on a wooden base. */
export function pot(o = {}) {
  const m = new Mesh(), r = o.r ?? 0.32;
  m.lathe('oak_pale', [[0, 0], [r, 0], [r, 0.06], [r * 0.98, 0.25], [r * 0.7, 0.42], [0, 0.48]], { seg: 10, noCollide: true });
  return m;
}

// What the warden of the bridge wears that is not steel: its cloak, and the tabard that hangs from its belt.
// Each is one whole piece of cloth, not a tile: u runs across it (the cloak repeats in u), v = 1 is the top (the first
// row of the image) and v = 0 the hem. The alpha channel tears the lower edge into rags and eats a few holes: the thing
// has knelt on a bridge for centuries with a fire inside it, and its cloth has been singed from within and rotted from below.
import { F, clamp, mix, smooth, hex, ihash, fbmField, worleyField } from './img.js';
import { finish } from './finish.js';

const WOOL = hex('#581519'), DEEP = hex('#2e090d'), FADE = hex('#74392e'), DUST = hex('#6d6052'), CHAR = hex('#0c0908'), THREAD = [0.3, 0.2, 0.07], THREAD_D = hex('#2a1e0f');

/**
 * The torn lower edge. Returns edge(u, v) → the height below which nothing is left there (before the fine fraying): strips of
 * different lengths between rips that lean, each wider at the hem and closing upward, one side steeper than the other. Periodic in u.
 */
function ragEdge(seed, o) {
  const n = o.tears, rnd = (i, k) => ihash(i, k, seed), T = [];
  for (let i = 0; i < n; i++) T.push({ u: (i + 0.15 + 0.7 * rnd(i, 1)) / n, d: o.depth * (0.2 + 0.8 * rnd(i, 2) ** 1.5), wl: o.width * (0.3 + 1.2 * rnd(i, 3)), wr: o.width * (0.3 + 1.2 * rnd(i, 6)), lean: (rnd(i, 4) - 0.5) * o.width * 9, pw: 0.45 + 0.5 * rnd(i, 7) });
  const strip = T.map((_, i) => o.strip * rnd(i, 5) ** 1.4), slant = T.map((_, i) => (rnd(i, 8) - 0.5) * o.strip * 6);   // each strip hangs short by a different amount, cut on a slant
  return (u, v) => {
    let k = n - 1; for (let i = 0; i < n; i++) if (u < T[i].u) { k = (i + n - 1) % n; break; }
    let dk = u - T[k].u; dk -= Math.floor(dk);
    let e = Math.max(0, strip[k] + slant[k] * (dk - 0.5 / n));
    for (const t of T) { let du = u - t.u - t.lean * v; du -= Math.round(du); const a = du > 0 ? du / t.wr : -du / t.wl; if (a < 1) e = Math.max(e, t.d * (1 - a) ** t.pw); }
    return e;
  };
}

/** The city's badge as a signed distance (negative inside), about its centre: a bell hanging in a ring. Unit: the ring's radius. */
function bellInRing(dx, dy) {                                                      // dy grows downward
  const lin = (k, t) => { if (t <= k[0][0]) return k[0][1]; for (let i = 1; i < k.length; i++) if (t <= k[i][0]) { const a = k[i - 1], b = k[i], f = (t - a[0]) / (b[0] - a[0]); return a[1] + (b[1] - a[1]) * (f * f * (3 - 2 * f) * 0.6 + f * 0.4); } return k[k.length - 1][1]; };
  const bw = (t) => lin([[0, 0.143], [0.07, 0.22], [0.28, 0.28], [0.58, 0.337], [0.8, 0.436], [0.93, 0.555], [1, 0.597]], t);
  const ring = Math.abs(Math.hypot(dx, dy) - 1) - 0.057;
  const by0 = -0.567, by1 = 0.493, hB = by1 - by0, t = (dy - by0) / hB;
  let body = 1e9;
  if (t > -0.2 && t < 1.25) { const w = bw(clamp(t)), lip = by1 + 0.042 * (1 - Math.min(1, (dx / 0.597) ** 2)); body = Math.max((Math.abs(dx) - w) * 0.82, by0 - dy, dy - lip); }
  const crown = Math.max(Math.abs(Math.hypot(dx, dy - (by0 - 0.09)) - 0.08) - 0.033, -(dy - (by0 - 0.224)));
  const neck = Math.max(Math.abs(dx) - 0.09, Math.abs(dy - (by0 - 0.012)) - 0.036);
  const clap = Math.min(Math.hypot(dx, dy - (by1 + 0.155)) - 0.09, Math.max(Math.abs(dx) - 0.024, Math.abs(dy - (by1 + 0.066)) - 0.066));
  const wire = (tt) => Math.abs(dy - (by0 + hB * tt) - 0.036 * (1 - Math.min(1, (dx / bw(tt)) ** 2)) * tt) - 0.0115;
  return [Math.min(ring, body, crown, neck, clap), body < 0 ? Math.min(wire(0.16), wire(0.23), wire(0.84), wire(0.905)) : 1];
}

/**
 * One piece of worn oxblood wool. o: { w, h, seed, wm, hm (its size in metres, for the scale of the weave and the wear),
 * rag {tears, depth, width, strip}, holes {cx, cy, p, r}, sides (fray the side edges), thread(xm, ym, u, v) → [amount 0..1, outline 0..1] }
 */
function cloth(name, o) {
  const W = o.w, H = o.h, s = o.seed * 100, wm = o.wm, hm = o.hm, pxm = wm / W;
  const cells = (m) => Math.max(2, Math.round(wm / m)), cellsV = (m) => Math.max(2, Math.round(hm / m));
  const nLow = fbmField(W, H, cells(0.5), { cy: cellsV(0.6), oct: 4, gain: 0.55, seed: s + 1 }), nMid = fbmField(W, H, cells(0.07), { cy: cellsV(0.07), oct: 3, seed: s + 2 });
  const fold = fbmField(W, H, cells(0.085), { cy: cellsV(1.1), oct: 3, gain: 0.6, seed: s + 3 });      // long vertical streaks: where the folds have rubbed
  const fibre = fbmField(W, H, cells(0.006), { cy: cellsV(0.06), oct: 2, seed: s + 4 });               // threads hanging at the torn edge
  const weave = fbmField(W, H, cells(0.004), { cy: cellsV(0.004), oct: 2, seed: s + 5 }), stain = fbmField(W, H, cells(0.3), { cy: cellsV(0.22), oct: 4, gain: 0.6, seed: s + 6 });
  const bare = fbmField(W, H, cells(0.12), { cy: cellsV(0.12), oct: 4, gain: 0.62, seed: s + 7 });     // threadbare patches
  const wl = worleyField(W, H, o.holes.cx, o.holes.cy, s + 8, 0.7, { offset: true, f2: true });
  const edge = ragEdge(s + 9, o.rag), wob = fbmField(W, H, cells(0.05), { cy: cellsV(0.05), oct: 2, seed: s + 10 });
  const alb = new Float32Array(W * H * 3), alpha = new F(W, H), rough = new F(W, H), metal = new F(W, H), Hh = new F(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, u = (x + 0.5) / W, v = 1 - (y + 0.5) / H, xm = u * wm, ym = (1 - v) * hm;
    // ---- what is left of it
    const strand = ihash(x >> 1, 7, s + 11) > 0.9 ? 0.02 + 0.03 * ihash(x >> 1, 9, s + 12) : 0;        // a few threads hang lower than the rest
    const e0 = v < o.rag.depth + 0.12 ? edge(u + 0.006 * wob.d[i], v) : 0, ev = e0 + 0.016 * fibre.d[i] + 0.008 * nMid.d[i] - strand * smooth(0.02, 0.2, e0 + 0.05);
    let a = smooth(-1.2 / H, 1.2 / H, v - ev);
    const hv = smooth(0.92, 0.8, v) * (0.35 + 0.65 * smooth(0.75, 0.15, v));                           // holes: none at the top, more toward the hem
    const hid = wl.id.d[i], isHole = hid < o.holes.p * hv, hr = o.holes.r * (0.35 + 0.65 * ihash(Math.round(hid * 9973), 3, s)), inCell = wl.f2.d[i] - wl.f1.d[i];
    const hd = Math.hypot(wl.dx.d[i], wl.dy.d[i] * 0.8) + 0.05 * nMid.d[i] + 0.03 * fibre.d[i] + Math.max(0, 0.2 - inCell) * 2;       // (kept clear of the cell's border, so no hole is cut straight)
    if (isHole) a *= smooth(hr * 0.94, hr * 1.04, hd);
    const sideFray = o.sides ? smooth(0, 1, (Math.min(u, 1 - u) - 0.004 - 0.006 * (fibre.d[i] * 0.5 + 0.5) - 0.003 * nMid.d[i]) * W / 1.5 + 0.5) : 1;
    alpha.d[i] = a * sideFray;
    // ---- wear
    const nearEdge = smooth(0.11, 0.0, v - ev), char = isHole ? smooth(hr * 2.4, hr * 1.05, hd) * smooth(0.0, 0.22, inCell) : 0;   // frayed and filthy toward the torn edge; singed about the holes
    const rub = smooth(0.1, 0.62, fold.d[i] * 0.9 + bare.d[i] * 0.5), thin = smooth(0.28, 0.62, bare.d[i] + nearEdge * 0.4);
    const dust = clamp(smooth(0.34, 0.02, v + nLow.d[i] * 0.07) * 0.7 + nearEdge * 0.35), damp = smooth(0.1, 0.5, stain.d[i]) * smooth(0.75, 0.2, v) * 0.6;
    const [th0, outl] = o.thread ? o.thread(xm, ym, u, v) : [0, 0], thread = th0 * (1 - 0.8 * smooth(-0.3, 0.3, bare.d[i] + nMid.d[i] * 0.3 + weave.d[i] * 0.2)) * (0.78 + 0.22 * weave.d[i]) * (1 - char) * (1 - dust * 0.5);   // the gold thread has worn off in patches
    const lay = Math.sin((xm + ym * 0.6) * 2 * Math.PI / 0.0042 + nMid.d[i] * 2);
    const twill = Math.sin((x + y) * Math.PI * 0.5), k = 1 + 0.09 * nLow.d[i] + 0.06 * nMid.d[i] + 0.07 * weave.d[i] + 0.035 * twill * (1 - thin * 0.6);
    for (let c = 0; c < 3; c++) {
      let f = mix(WOOL[c], DEEP[c], clamp(0.35 - fold.d[i] * 0.7) * 0.8) * k;
      f = mix(f, FADE[c] * (0.92 + 0.1 * weave.d[i]), rub * 0.42 + thin * 0.2);                          // rubbed pale along the folds
      f = mix(f, DEEP[c] * 0.7, damp);
      f = mix(f, DUST[c] * (0.8 + 0.25 * nMid.d[i]), dust * 0.5);
      let q = mix(f, THREAD[c] * (0.8 + 0.2 * lay) * (1 + 0.08 * nMid.d[i]), thread);
      q = mix(q, THREAD_D[c], clamp(outl) * 0.7 * (1 - thread));
      alb[i * 3 + c] = mix(q, CHAR[c], clamp(char * 0.92 + nearEdge * 0.25));
    }
    metal.d[i] = thread * 0.7 * (1 - dust * 0.5);
    rough.d[i] = mix(clamp(0.9 + 0.04 * weave.d[i] - 0.05 * thin, 0.8, 0.96), 0.5 + 0.12 * (lay * 0.5 + 0.5), thread);
    Hh.d[i] = twill * 0.00007 * (1 - thin) + weave.d[i] * 0.00009 + fold.d[i] * 0.0005 + thread * (0.0005 + lay * 0.00006) + clamp(outl) * 0.0002 - thin * 0.00018 + nMid.d[i] * 0.0001 - char * 0.0003;
  }
  return finish(name, { w: W, h: H, tile: [1, 1], alb, alpha, height: Hh, rough, metal }, { nScale: 1.2 * (1 / W) / pxm, ao: { r1: 0.003, d1: 0.0015, r2: 0.01, d2: 0.003, k1: 0.3, k2: 0.2 }, lit: { tiles: 1, persp: false, wall: true } });
}

/** The cloak: about 1.3 m at the hem and 1.85 m long. A band of worn gold-thread lozenges runs above the rags. */
export const cloak = () => cloth('cloak', {
  w: 1024, h: 1024, seed: 231, wm: 1.2, hm: 1.85,
  rag: { tears: 13, depth: 0.19, width: 0.016, strip: 0.085 }, holes: { cx: 6, cy: 8, p: 0.26, r: 0.26 },
  thread: (xm, ym, u, v) => {
    const b = (v - 0.255) / 0.012, n = 24, fu = u * n - Math.floor(u * n) - 0.5, q = Math.abs(fu) / 0.36 + Math.abs(b);
    const loz = smooth(1.05, 0.9, q) * (1 - smooth(0.3, 0.18, Math.hypot(fu / 0.36, b))), guard = smooth(0.24, 0.1, Math.abs(Math.abs(b) - 1.9));
    return [clamp(Math.max(guard, loz)), clamp(smooth(1.35, 1.05, q) - smooth(1.05, 0.9, q)) * 0.8];
  },
});

/** The tabard: a narrow apron 0.215 m wide where it is pinned (it hangs straight) and 0.64 m long, the city's bell in its ring worked in tarnished thread. */
export const tabard = () => cloth('tabard', {
  w: 512, h: 1024, seed: 232, wm: 0.215, hm: 0.64, sides: true,
  rag: { tears: 5, depth: 0.15, width: 0.045, strip: 0.06 }, holes: { cx: 3, cy: 6, p: 0.24, r: 0.2 },
  thread: (xm, ym, u, v) => {
    const R = 0.062, [ce, cut] = bellInRing((xm - 0.1075) / R, (ym - 0.2) / R), px = 0.215 / 512 / R;
    const charge = smooth(px, -px, ce) * smooth(-px, px, cut), outline = smooth(4.5 * px, 2.5 * px, Math.abs(ce)) * (1 - charge);
    const e = Math.min(u, 1 - u) * 0.215, side = smooth(0.0032, 0.0018, Math.abs(e - 0.016)) + smooth(0.0022, 0.001, Math.abs(e - 0.0245));       // two guard lines down each side
    const foot = smooth(0.0034, 0.002, Math.abs(ym - 0.505)) * smooth(0.0125, 0.016, e);
    return [clamp(charge + side * smooth(0.5, 0.47, ym / 0.64 - 0.3) + foot), outline];
  },
});

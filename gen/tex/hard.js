// Roof slate, metals, timber.
import { RNG } from '../lib/math.js';
import { F, clamp, mix, smooth, hex, mod, ihash, fbmField, worleyField, blur } from './img.js';
import { finish } from './finish.js';

// ---------------------------------------------------------------- slate (u along the eave, v up the slope)
export function slate(size = 1024, seed = 101) {
  const W = size, H = size, TILE = 2, px = TILE / W, rng = RNG(seed), s = seed * 100, ROWS = 8, COLS = 6, rh = H / ROWS, sw = W / COLS;
  const TONES = [hex('#4b5661'), hex('#4b5661'), hex('#4b5661'), hex('#4d5560'), hex('#52525e'), hex('#4c5758'), hex('#46525d'), hex('#535559')];
  const slates = [];
  for (let r = 0; r < ROWS; r++) {
    const row = []; const off = (r % 2 ? 0.5 : 0) * sw + rng.range(-8, 8);
    for (let k = 0; k < COLS; k++) row.push({ off, col: rng.pick(TONES), val: 1 + rng.range(-0.1, 0.09), t: rng.range(0.006, 0.0095), tx: rng.range(-0.0016, 0.0016), ty: rng.range(-0.0012, 0.0012),
      gapL: rng.range(1.0, 2.6), gapR: rng.range(1.0, 2.6), drop: rng.range(0, 7), chipL: rng.chance(0.22) ? rng.range(6, 16) : 0, chipR: rng.chance(0.22) ? rng.range(6, 16) : 0,
      ox: rng.int(0, W - 1), oy: rng.int(0, H - 1), lich: rng.range(0.2, 1), slip: rng.chance(0.05) ? rng.range(6, 14) : 0 });
    slates.push(row);
  }
  const edge = fbmField(W, H, 60, { cy: 2, oct: 2, seed: s + 1 }), riv = fbmField(W, H, 14, { cy: 60, oct: 4, gain: 0.55, seed: s + 2 }), nMid = fbmField(W, H, 40, { oct: 3, seed: s + 3 }), nHi = fbmField(W, H, 256, { oct: 2, seed: s + 4 });
  const streak = fbmField(W, H, 70, { cy: 3, oct: 2, seed: s + 5 }), tone = fbmField(W, H, 9, { oct: 3, seed: s + 6 }), wLich = worleyField(W, H, 90, 90, s + 7), wSpk = worleyField(W, H, 300, 300, s + 8);
  const Hh = new F(W, H), alb = new Float32Array(W * H * 3), rough = new F(W, H);
  const find = (r, x) => { const row = slates[mod(r, ROWS)], q = (x - row[0].off) / sw, k = Math.floor(q); return [row[mod(k, COLS)], (q - k) * sw]; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    // which row? each slate's lower edge is hand-dressed: it wanders and may hang a little low or high
    let r = Math.floor(y / rh), [sl, lx] = find(r, x);
    let ly = y - r * rh;
    // pixels below this slate's edge show the slate of the row beneath; pixels above the edge of the row above belong to that row
    const [up, ulx] = find(r - 1, x), upLow = up.drop + up.slip + edge.d[i] * 2.2;            // how far the upper slate overhangs into this row
    if (ly < upLow) { r -= 1; sl = up; lx = ulx; ly += rh; }
    const low = sl.drop + sl.slip + edge.d[i] * 2.2, yb = rh + low - ly;                      // distance up from this slate's lower edge (px)
    const chip = (sl.chipL && lx + yb < sl.chipL) || (sl.chipR && (sw - lx) + yb < sl.chipR);   // a knocked-off lower corner
    const gap = lx < sl.gapL || sw - lx < sl.gapR || chip;
    const j = ((y + sl.oy) % H) * W + (x + sl.ox) % W, f = clamp(ly / rh, 0, 1.2);
    const rv = riv.d[j], cleave = (Math.floor(rv * 9) + smooth(0, 0.18, rv * 9 - Math.floor(rv * 9))) / 9;     // riven: fine cleavage steps
    let h = sl.t * f + sl.tx * (lx / sw * 2 - 1) + sl.ty * (f * 2 - 1) + cleave * 0.0011 + nMid.d[j] * 0.00025 + nHi.d[j] * 0.0001;
    h -= 0.0012 * smooth(4, 0, yb) + 0.0006 * smooth(3, 0, Math.min(lx - sl.gapL, sw - lx - sl.gapR));          // dressed edges fall away
    if (gap) h = sl.t * f - sl.t - 0.001;
    Hh.d[i] = h;
    const lid = wLich.id.d[i], lich = lid > 0.94 ? smooth(0.38, 0.12, wLich.f1.d[i] + nHi.d[i] * 0.5 + nMid.d[i] * 0.3) * sl.lich * smooth(-0.1, 0.25, tone.d[i]) : 0;
    const sid = wSpk.id.d[j], spk = sid > 0.97 ? 0.1 * smooth(0.35, 0.1, wSpk.f1.d[j]) : 0;
    let m = sl.val * (1 + 0.05 * tone.d[j] + 0.03 * nMid.d[j] + 0.02 * nHi.d[j] + 0.04 * (cleave - 0.5) + 0.035 * streak.d[i] + spk) * (1 + 0.1 * smooth(3.5, 0, yb)) * (1 - 0.06 * smooth(0.3, 0, f));
    if (gap) m *= 0.38;
    const LC = lid > 0.985 ? [0.42, 0.38, 0.2] : [0.36, 0.39, 0.33];
    for (let c = 0; c < 3; c++) alb[i * 3 + c] = mix(sl.col[c] * m, LC[c], lich * 0.55);
    rough.d[i] = clamp(0.63 + 0.05 * nMid.d[j] + 0.04 * nHi.d[j] + 0.1 * (cleave - 0.5) + 0.25 * lich + (gap ? 0.2 : 0), 0.5, 0.92);
  }
  return finish('slate', { w: W, h: H, tile: [TILE, TILE], alb, height: Hh, rough }, { nScale: 1.3, ao: { r1: 0.004, d1: 0.006, r2: 0.02, d2: 0.014, k1: 0.5, k2: 0.4 }, sheet: true });
}

// ---------------------------------------------------------------- metals
function metalSet(name, W, H, tile, fn, o = {}) {
  const alb = new Float32Array(W * H * 3), rough = new F(W, H), metal = new F(W, H), Hh = new F(W, H), out = { c: [0, 0, 0], r: 0.5, m: 1, h: 0 };
  for (let i = 0; i < W * H; i++) { fn(i, i % W, (i / W) | 0, out); alb[i * 3] = out.c[0]; alb[i * 3 + 1] = out.c[1]; alb[i * 3 + 2] = out.c[2]; rough.d[i] = out.r; metal.d[i] = out.m; Hh.d[i] = out.h; }
  return finish(name, { w: W, h: H, tile, alb, height: Hh, rough, metal }, { nScale: o.nScale ?? 1.3, ao: o.ao ?? { r1: 0.003, d1: 0.002, r2: 0.012, d2: 0.004, k1: 0.4, k2: 0.3 }, ...o.fin });
}

export function lead(size = 1024, seed = 111) {
  const W = size, H = size, s = seed * 100, A = hex('#7b8186'), OX = hex('#a9adad'), DK = hex('#565b60');
  const dent = fbmField(W, H, 5, { oct: 3, seed: s + 1 }), bloom = fbmField(W, H, 11, { oct: 5, gain: 0.62, seed: s + 2 }), streak = fbmField(W, H, 110, { cy: 4, oct: 3, gain: 0.6, seed: s + 3 });
  const nMid = fbmField(W, H, 40, { oct: 3, seed: s + 4 }), nHi = fbmField(W, H, 256, { oct: 2, seed: s + 5 }), scr = fbmField(W, H, 24, { cy: 500, oct: 1, seed: s + 6 }), wP = worleyField(W, H, 150, 150, s + 7);
  return metalSet('lead', W, H, [2, 2], (i, x, y, o) => {
    const b = smooth(-0.05, 0.3, bloom.d[i] + streak.d[i] * 0.5), dk = smooth(0.1, 0.4, -bloom.d[i] + nMid.d[i] * 0.3);
    const pit = wP.id.d[i] > 0.93 ? smooth(0.35, 0.1, wP.f1.d[i]) : 0, k = 1 + 0.04 * nMid.d[i] + 0.03 * nHi.d[i] + 0.05 * streak.d[i];
    for (let c = 0; c < 3; c++) o.c[c] = mix(mix(A[c], OX[c], b * 0.32), DK[c], dk * 0.25) * k * (1 - 0.25 * pit);
    o.r = clamp(0.56 + 0.08 * b - 0.03 * dk + 0.04 * nHi.d[i] + 0.05 * smooth(0.35, 0.6, scr.d[i]) + 0.08 * pit, 0.5, 0.66); o.m = 1;
    o.h = dent.d[i] * 0.0012 + nMid.d[i] * 0.00015 + nHi.d[i] * 0.00004 - pit * 0.0003 - smooth(0.42, 0.6, scr.d[i]) * 0.00005;
  });
}

export function iron(size = 1024, seed = 112) {
  const W = size, H = size, s = seed * 100, A = hex('#35353a'), HI = hex('#5e5f64'), RUST = hex('#5c351d'), SCALE = hex('#222227');
  const wH = worleyField(W, H, 34, 34, s + 1, 1, { offset: true }), wH2 = worleyField(W, H, 60, 60, s + 2, 1, { offset: true }), wP = worleyField(W, H, 190, 190, s + 3);
  const nLow = fbmField(W, H, 5, { oct: 3, seed: s + 4 }), nMid = fbmField(W, H, 40, { oct: 3, seed: s + 5 }), nHi = fbmField(W, H, 256, { oct: 2, seed: s + 6 }), sc = fbmField(W, H, 16, { oct: 4, gain: 0.55, seed: s + 7 });
  const Hh0 = new F(W, H);
  const hsh = (id, k) => ihash(Math.floor(id * 65521), k, 7) - 0.5;
  // hammer blows: overlapping shallow dishes, each struck at its own angle
  for (let i = 0; i < W * H; i++) {
    const a = wH.id.d[i], b = wH2.id.d[i];
    Hh0.d[i] = -(1 - Math.min(1, wH.f1.d[i] / 0.72) ** 2) * 0.0007 * (0.5 + ihash(Math.floor(a * 65521), 9, 7)) + (wH.dx.d[i] * hsh(a, 1) + wH.dy.d[i] * hsh(a, 2)) * 0.0011
      - (1 - Math.min(1, wH2.f1.d[i] / 0.7) ** 2) * 0.00028 + (wH2.dx.d[i] * hsh(b, 1) + wH2.dy.d[i] * hsh(b, 2)) * 0.0004;
  }
  const soft = blur(Hh0, 2.2), hb = blur(soft, 14);
  return metalSet('iron', W, H, [1, 1], (i, x, y, o) => {
    const pid = wP.id.d[i], pit = pid > 0.9 ? smooth(0.42, 0.1, wP.f1.d[i] + nHi.d[i] * 0.3) * smooth(0.9, 1, pid) : 0;
    const scale = smooth(0.12, 0.16, sc.d[i]), high = clamp((soft.d[i] - hb.d[i]) / 0.0004), rust = clamp(pit * 1.3 + smooth(0.25, 0.5, -sc.d[i] + nMid.d[i] * 0.4) * 0.35 * (1 - high));
    const k = 1 + 0.06 * nMid.d[i] + 0.05 * nHi.d[i] + 0.05 * nLow.d[i];
    for (let c = 0; c < 3; c++) o.c[c] = mix(mix(mix(A[c], SCALE[c], scale * 0.6), HI[c], high * 0.55), RUST[c], rust * 0.8) * k;
    o.m = 1 - 0.75 * rust; o.r = clamp(0.6 - 0.1 * high + 0.06 * scale + 0.12 * rust + 0.04 * nHi.d[i], 0.5, 0.72);
    o.h = soft.d[i] + scale * 0.00012 - pit * 0.00045 + nHi.d[i] * 0.00004;
  }, { nScale: 1.5 });
}

export function bronze(size = 1024, seed = 113) {
  const W = size, H = size, s = seed * 100, A = hex('#84602f'), HI = hex('#b98d49'), DK = hex('#3a2a18');
  const cloud = fbmField(W, H, 6, { oct: 6, gain: 0.65, seed: s + 1 }), cloudB = fbmField(W, H, 20, { oct: 4, gain: 0.6, seed: s + 2 }), nMid = fbmField(W, H, 44, { oct: 3, seed: s + 3 }), nHi = fbmField(W, H, 256, { oct: 2, seed: s + 4 });
  const scA = fbmField(W, H, 26, { cy: 420, oct: 1, seed: s + 5 }), scB = fbmField(W, H, 380, { cy: 22, oct: 1, seed: s + 6 }), wP = worleyField(W, H, 230, 230, s + 7);
  return metalSet('bronze', W, H, [1, 1], (i, x, y, o) => {
    const pol = smooth(-0.1, 0.35, cloud.d[i] + cloudB.d[i] * 0.4), dk = smooth(0.05, 0.4, -cloud.d[i] + cloudB.d[i] * 0.5);
    const pore = wP.id.d[i] > 0.94 ? smooth(0.32, 0.08, wP.f1.d[i]) : 0, scr = Math.max(smooth(0.42, 0.6, scA.d[i]), smooth(0.44, 0.6, scB.d[i]));
    const k = 1 + 0.05 * nMid.d[i] + 0.03 * nHi.d[i];
    for (let c = 0; c < 3; c++) o.c[c] = mix(mix(A[c], HI[c], pol * 0.4), DK[c], Math.max(dk * 0.28, pore * 0.8)) * k * (1 + 0.08 * scr * pol);
    o.m = 1; o.r = clamp(0.41 - 0.09 * pol + 0.06 * dk + 0.03 * nHi.d[i] + 0.05 * scr + 0.1 * pore, 0.3, 0.5);
    o.h = cloud.d[i] * 0.00025 + nMid.d[i] * 0.00007 + nHi.d[i] * 0.00002 - pore * 0.00018 - scr * 0.000015;
  });
}

export function gold(size = 1024, seed = 114) {
  const W = size, H = size, s = seed * 100, rng = RNG(seed), A = [0.84, 0.59, 0.21], BOLE = hex('#5e2a1c'), N = 12, cs = W / N;
  const leaves = Array.from({ length: N * N }, () => ({ v: 1 + rng.range(-0.035, 0.035), r: rng.range(-0.03, 0.03), ox: rng.range(-2.5, 2.5), oy: rng.range(-2.5, 2.5), tx: rng.range(-1, 1), ty: rng.range(-1, 1) }));
  const wear = fbmField(W, H, 9, { oct: 5, gain: 0.6, seed: s + 1 }), wearB = fbmField(W, H, 70, { oct: 3, gain: 0.6, seed: s + 2 }), wrk = fbmField(W, H, 30, { oct: 3, seed: s + 3 }), nHi = fbmField(W, H, 256, { oct: 2, seed: s + 4 });
  const dull = fbmField(W, H, 5, { oct: 3, seed: s + 5 }), scr = fbmField(W, H, 30, { cy: 440, oct: 1, seed: s + 6 });
  return metalSet('gold', W, H, [1, 1], (i, x, y, o) => {
    const cx = Math.floor(x / cs), cy = Math.floor(y / cs), lf = leaves[cy * N + cx];
    // leaf seams wander a little: each square was laid by hand and overlaps its neighbour
    const lx = mod(x + 0.5 + lf.ox + wrk.d[i] * 2, cs), ly = mod(y + 0.5 + lf.oy + wrk.d[i] * 2, cs), de = Math.min(lx, cs - lx, ly, cs - ly);
    const seam = smooth(2.2, 0.4, de), near = smooth(14, 2, de);
    const bare = smooth(0.4, 0.43, wear.d[i] * 0.55 + wearB.d[i] * 0.5 + near * 0.12);     // worn through to the bole: rare specks, mostly by the seams
    const k = lf.v * (1 + 0.025 * nHi.d[i] + 0.03 * dull.d[i] - 0.07 * seam + 0.04 * smooth(4, 2.2, de) * (1 - seam));
    for (let c = 0; c < 3; c++) o.c[c] = mix(A[c] * k, BOLE[c] * (1 + 0.1 * nHi.d[i]), bare);
    o.m = 1 - bare; o.r = clamp(0.3 + lf.r + 0.05 * smooth(-0.1, 0.4, dull.d[i]) + 0.05 * smooth(0.4, 0.6, scr.d[i]) + 0.04 * near * (0.5 + wrk.d[i]) + 0.3 * bare + 0.02 * nHi.d[i], 0.25, 0.62);
    o.h = (lf.tx * (lx / cs - 0.5) + lf.ty * (ly / cs - 0.5)) * 0.00005 + seam * 0.00003 + wrk.d[i] * near * 0.00004 - bare * 0.00003 + nHi.d[i] * 0.000008;
  }, { nScale: 1.5, ao: false });
}

export function steel(size = 1024, seed = 115) {
  const W = size, H = size, s = seed * 100, A = [0.5, 0.51, 0.53];
  const brush = fbmField(W, H, 6, { cy: 500, oct: 1, seed: s + 1 }), brushB = fbmField(W, H, 3, { cy: 260, oct: 2, seed: s + 2 }), scA = fbmField(W, H, 420, { cy: 14, oct: 1, seed: s + 3 }), scB = fbmField(W, H, 90, { cy: 300, oct: 1, seed: s + 4 });
  const cloud = fbmField(W, H, 5, { oct: 4, gain: 0.55, seed: s + 5 }), nHi = fbmField(W, H, 256, { oct: 2, seed: s + 6 }), wP = worleyField(W, H, 120, 120, s + 7);
  return metalSet('steel', W, H, [1, 1], (i, x, y, o) => {
    const sc = Math.max(smooth(0.5, 0.66, scA.d[i]), smooth(0.5, 0.66, scB.d[i])), spot = wP.id.d[i] > 0.975 ? smooth(0.45, 0.1, wP.f1.d[i] + nHi.d[i] * 0.3) : 0;
    const k = 1 + 0.035 * brush.d[i] + 0.03 * brushB.d[i] + 0.03 * cloud.d[i] + 0.05 * sc - 0.3 * spot;
    o.c[0] = A[0] * k * (1 + 0.04 * spot); o.c[1] = A[1] * k; o.c[2] = A[2] * k * (1 - 0.06 * spot);
    o.m = 1; o.r = clamp(0.25 + 0.05 * brush.d[i] + 0.04 * smooth(-0.2, 0.4, cloud.d[i]) + 0.08 * sc + 0.1 * spot, 0.2, 0.36);
    o.h = brush.d[i] * 0.000012 + brushB.d[i] * 0.00001 - sc * 0.00001 - spot * 0.00004 + cloud.d[i] * 0.00004;
  }, { nScale: 1.5, ao: false });
}

// ---------------------------------------------------------------- timber (u along the grain)
function wood(name, o) {
  const W = 1024, H = 512, px = 2 / W, rng = RNG(o.seed), s = o.seed * 100, BW = H / 4;            // four 0.25 m boards across v
  const boards = [];
  for (let r = 0; r < 4; r++) {
    const j1 = mod(([0, 2, 1, 3][r] + 0.5 + rng.range(-0.3, 0.3)) * W / 4 + 130, W);        // butt joints staggered from row to row
    const pieces = [0, 1].map(() => ({ val: 1 + rng.range(-0.12, 0.1), warm: rng.range(-1, 1), ring: rng.range(0.008, 0.014), D0: rng.range(0.0, 0.1), slope: rng.range(0.02, 0.06) * rng.sign(), c0: rng.range(-0.06, 0.31),
      ox: rng.int(0, W - 1), oy: rng.int(0, H - 1), knots: Array.from({ length: rng.chance(0.4) ? rng.int(1, 2) : 0 }, () => ({ u: rng.range(0.15, 1.85), v: rng.range(0.05, 0.2), r: rng.range(0.008, 0.022) })) }));
    boards.push({ joint: j1, pieces, gapT: rng.range(0.7, 1.6), gapB: rng.range(0.7, 1.6), tx: rng.range(-1, 1), lift: rng.range(-0.0006, 0.0006) });
  }
  const wand = fbmField(W, H, 3, { cy: 2, oct: 3, seed: s + 1 }), fib = fbmField(W, H, 10, { cy: 200, oct: 3, gain: 0.6, seed: s + 2 }), fibB = fbmField(W, H, 30, { cy: 256, oct: 1, seed: s + 3 });
  const nMid = fbmField(W, H, 30, { cy: 15, oct: 3, seed: s + 4 }), nHi = fbmField(W, H, 256, { cy: 128, oct: 2, seed: s + 5 }), adze = worleyField(W, H, 18, 20, s + 6), wPore = worleyField(W, H, 60, 190, s + 7);
  const wearN = fbmField(W, H, 5, { cy: 3, oct: 3, seed: s + 8 }), chk = fbmField(W, H, 5, { cy: 110, oct: 2, seed: s + 9 });
  const Hh = new F(W, H), alb = new Float32Array(W * H * 3), rough = new F(W, H), metal = new F(W, H);
  const A = hex(o.base), LATE = hex(o.late), WORN = hex(o.worn), GAP = hex('#120d09'), NAIL = hex('#232326');
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, r = Math.floor(y / BW), b = boards[r], lu = mod(x + 0.5 - b.joint, W), pc = b.pieces[lu < W / 2 + 60 ? 0 : 1], lv = y + 0.5 - r * BW;
    // one butt joint per board row; the second piece starts there
    const pieceU = (lu < W / 2 + 60 ? lu : lu - (W / 2 + 60)), um = pieceU * px, vm = lv * px, j = ((y + pc.oy) % H) * W + (x + pc.ox) % W;
    const dJoint = Math.min(lu, Math.abs(lu - (W / 2 + 60)), W - lu), dEdge = Math.min(lv - b.gapT, BW - lv - b.gapB), gap = dEdge < 0 || dJoint < 0.9;
    // plain-sawn figure: growth rings as cylinders about a pith that drifts under the face
    let cv = pc.c0 + wand.d[j] * 0.035, D = Math.abs(pc.D0 + pc.slope * um + wand.d[(j + 7777) % (W * H)] * 0.02) + 0.004, rr = Math.hypot(vm - cv, D);
    let knot = 0;
    for (const kn of pc.knots) { const du = (um - kn.u) * 0.55, dv = vm - kn.v, dd = Math.hypot(du, dv); rr += kn.r * 1.6 * Math.exp(-((dd / (kn.r * 3)) ** 2)); if (dd < kn.r) knot = Math.max(knot, 1 - dd / kn.r); }
    const g = rr / pc.ring + fib.d[j] * 0.5 + nMid.d[j] * 0.25, f = g - Math.floor(g), late = smooth(0.45, 0.9, f) * (1 - smooth(0.95, 1, f));
    const pore = wPore.id.d[j] > 0.72 && f < 0.5 ? smooth(0.42, 0.15, wPore.f1.d[j]) : 0;
    const ad = (1 - Math.min(1, adze.f1.d[j] / 0.75) ** 2), wearv = clamp((1 - ad) * 0.35 * smooth(-0.2, 0.3, wearN.d[j]) + smooth(6, 0, dEdge) * 0.7 + smooth(10, 0, dJoint) * 0.4);
    const check = o.checks * smooth(0.62, 0.7, chk.d[j] + late * 0.08);
    let h = late * o.relief - pore * 0.00012 - ad * o.adze + fibB.d[j] * 0.00006 + nMid.d[j] * 0.0002 + nHi.d[j] * 0.00004 - check * 0.0006 + b.lift + b.tx * 0.0006 * (lv / BW - 0.5)
      - 0.0016 * smooth(3.5, 0, dEdge) - 0.0012 * smooth(3, 0.5, dJoint) - knot * 0.0003;
    if (gap) h = -0.004;
    // iron nails either side of each butt joint
    const nu = Math.min(Math.abs(lu - 14), Math.abs(lu - (W / 2 + 60 - 14)), Math.abs(lu - (W / 2 + 60 + 14)), Math.abs(lu - (W - 14))), nv = Math.min(Math.abs(lv - BW * 0.28), Math.abs(lv - BW * 0.72)), nd = Math.hypot(nu, nv);
    const nail = smooth(4.2, 3.2, nd);
    if (nail > 0) h = Math.max(h, 0.0004 * smooth(4.2, 2, nd)) ;
    Hh.d[i] = h;
    let m = pc.val * (1 + 0.09 * fib.d[j] + 0.05 * fibB.d[j] + 0.03 * nMid.d[j] + 0.015 * nHi.d[j] - 0.14 * pore - 0.06 * ad);
    const col = [0, 0, 0];
    for (let c = 0; c < 3; c++) { let v = mix(A[c], LATE[c], late * 0.8 + knot * 0.9) * (c === 0 ? 1 + 0.03 * pc.warm : c === 2 ? 1 - 0.07 * pc.warm : 1) * m; v = mix(v, WORN[c] * m, wearv * o.wornK * (1 - late * 0.4)); col[c] = v * (1 - 0.5 * check) * (1 - 0.35 * smooth(8, 0, nd) * (1 - nail)); }
    for (let c = 0; c < 3; c++) alb[i * 3 + c] = gap ? GAP[c] : mix(col[c], NAIL[c] * (1 + 0.2 * nHi.d[i]), nail);
    metal.d[i] = nail > 0.5 && !gap ? 1 : 0;
    rough.d[i] = gap ? 0.95 : clamp(o.rough - 0.06 * late - 0.05 * wearv + 0.04 * nHi.d[j] + 0.08 * pore + 0.1 * check - 0.1 * nail, o.rLo, o.rHi);
  }
  return finish(name, { w: W, h: H, tile: [2, 1], alb, height: Hh, rough, metal }, { nScale: 1.5, ao: { r1: 0.004, d1: 0.004, r2: 0.016, d2: 0.008, k1: 0.5, k2: 0.35 }, sheet: true });
}
export const oak = () => wood('oak', { seed: 121, base: '#58412b', late: '#2b1c10', worn: '#7c6245', wornK: 0.4, relief: 0.00022, adze: 0.0007, checks: 0.5, rough: 0.68, rLo: 0.55, rHi: 0.78 });
export const oak_pale = () => wood('oak_pale', { seed: 122, base: '#94846b', late: '#6e6252', worn: '#a8a297', wornK: 0.8, relief: 0.0004, adze: 0.0004, checks: 1, rough: 0.84, rLo: 0.72, rHi: 0.92 });

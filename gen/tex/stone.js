// Masonry and stone: ashlar, rubble, trim, flag, cobble, step, plaster, rock, marbles.
import { RNG } from '../lib/math.js';
import { F, clamp, mix, smooth, hex, mod, ihash, fbmField, worleyField, blur, segDist } from './img.js';
import { finish } from './finish.js';

const shuffle = (rng, a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
/** Scale a list of lengths to integer pixels summing exactly to `total`. */
const toPx = (lens, total) => { const s = lens.reduce((a, b) => a + b, 0); let acc = 0, prev = 0; return lens.map((l) => { acc += l; const p = Math.round(acc / s * total), r = p - prev; prev = p; return r; }); };

/**
 * Coursed layout of rectangular blocks that wraps both ways. Units are pixels.
 * No joint sits within `stagger` of a joint in the course below (including across the wrap).
 */
export function coursed(rng, W, heights, minLen, maxLen, stagger) {
  const n = heights.length, courses = [];
  const clear = (x, js) => { for (const q of js) if (Math.abs(mod(x - q + W / 2, W) - W / 2) < stagger) return false; return true; };
  let y = 0;
  for (let c = 0; c < n; c++) {
    const ok = (x) => (c === 0 || clear(x, courses[c - 1].joints)) && (c !== n - 1 || n === 1 || clear(x, courses[0].joints));
    let best = null;
    for (let attempt = 0; attempt < 4000 && !best; attempt++) {
      const x0 = rng() * W; if (!ok(x0)) continue;
      const lens = [], joints = [x0]; let pos = 0, fail = false;
      for (;;) {
        const rem = W - pos;
        if (rem <= maxLen && rem >= minLen && (rem < 2 * minLen || rng.chance(0.5))) { lens.push(rem); break; }
        const hi = Math.min(maxLen, rem - minLen); if (hi < minLen) { fail = true; break; }
        let l = 0; for (let k = 0; k < 60; k++) { const q = rng.range(minLen, hi); if (ok(mod(x0 + pos + q, W))) { l = q; break; } }
        if (!l) { fail = true; break; }
        lens.push(l); pos += l; joints.push(mod(x0 + pos, W));
      }
      if (!fail) best = { joints, lens };
    }
    if (!best) throw new Error('coursed: could not stagger course ' + c);
    courses.push({ y0: y, h: heights[c], joints: best.joints, blocks: best.lens.map((l, i) => ({ x0: best.joints[i], len: l, c, i })) });
    y += heights[c];
  }
  const H = Math.round(y), rowLUT = new Int16Array(H);
  for (let c = 0; c < n; c++) for (let r = Math.round(courses[c].y0); r < Math.round(courses[c].y0 + courses[c].h); r++) rowLUT[r] = c;
  for (const cs of courses) {
    cs.lut = new Int16Array(W);
    for (let x = 0; x < W; x++) { let bi = 0; for (let b = 0; b < cs.blocks.length; b++) if (mod(x + 0.5 - cs.blocks[b].x0, W) < cs.blocks[b].len) { bi = b; break; } cs.lut[x] = bi; }
  }
  return { courses, rowLUT, W, H, blocks: courses.flatMap((c) => c.blocks) };
}

/** A meandering crack across a block from its top edge to its bottom edge (block-local pixels). */
function crackLine(rng, len, h) {
  const pts = [[len * rng.range(0.25, 0.75), 0]], steps = 28; let drift = rng.range(-0.02, 0.02);
  for (let k = 1; k <= steps; k++) { if (rng.chance(0.2)) drift = rng.range(-0.035, 0.035); pts.push([clamp(pts[k - 1][0] + (drift + rng.range(-0.012, 0.012)) * len, len * 0.1, len * 0.9), h * k / steps]); }
  return pts;
}
function carveCracks(L, Hh, alb, px, depth = 0.0014, dark = 0.14) {
  const W = L.W, H = L.H;
  for (const cs of L.courses) for (const b of cs.blocks) {
    if (!b.crack) continue;
    for (let ly = 0; ly < cs.h; ly++) for (let lx = 0; lx < b.len; lx++) {
      let d = 1e9; for (let k = 0; k + 1 < b.crack.length; k++) d = Math.min(d, segDist(lx, ly, b.crack[k][0], b.crack[k][1], b.crack[k + 1][0], b.crack[k + 1][1]));
      if (d > 2.4) continue;
      const i = mod(Math.round(cs.y0 + ly), H) * W + mod(Math.round(b.x0 + lx), W), m = smooth(2.2, 0.4, d);
      Hh.d[i] -= depth * m; const k = 1 - dark * smooth(1.6, 0.3, d); alb[i * 3] *= k; alb[i * 3 + 1] *= k; alb[i * 3 + 2] *= k;
    }
  }
}

/**
 * Spalls: a few planar cuts knocked out of a block's arrises and corners (the "chiselled away" look).
 * Stored in block-local metres (x right, y down). Each cut is a plane falling away past a line near the edge.
 */
function makeCuts(rng, b, wm, hm, count, o = {}) {
  const cuts = [], insetLo = o.insetLo ?? 0.006, insetHi = o.insetHi ?? 0.028, lenLo = o.lenLo ?? 0.015, lenHi = o.lenHi ?? 0.07;
  for (let k = 0; k < count; k++) {
    let px, py, nx, ny, half, inset;
    if (rng.chance(o.cornerChance ?? 0.3)) {
      const cxr = rng.chance(0.5), cyb = rng.chance(0.5); inset = rng.range(insetLo * 1.4, insetHi * 1.5);
      nx = (cxr ? 1 : -1) * Math.SQRT1_2; ny = (cyb ? 1 : -1) * Math.SQRT1_2; px = cxr ? wm : 0; py = cyb ? hm : 0; half = 1;
    } else {
      const e = rng.int(0, 3), t = rng.range(0.08, 0.92); inset = rng.range(insetLo, insetHi); half = rng.range(lenLo, lenHi);
      if (e === 0) { px = wm * t; py = 0; nx = 0; ny = -1; } else if (e === 1) { px = wm * t; py = hm; nx = 0; ny = 1; }
      else if (e === 2) { px = 0; py = hm * t; nx = -1; ny = 0; } else { px = wm; py = hm * t; nx = 1; ny = 0; }
    }
    const rot = rng.range(-0.38, 0.38), c = Math.cos(rot), sn = Math.sin(rot), rx = nx * c - ny * sn, ry = nx * sn + ny * c;
    cuts.push({ cx: px - nx * inset, cy: py - ny * inset, nx: rx, ny: ry, slope: rng.range(o.slopeLo ?? 0.25, o.slopeHi ?? 0.65), half, end: rng.range(0.7, 1.6) });
  }
  b.cuts = cuts;
}
/** Height limit imposed by a block's cuts at local (x,y) metres: 0 where untouched, negative inside a spall. */
function cutLimit(b, x, y, maxDepth) {
  let lim = 0;
  for (const c of b.cuts) {
    const dx = x - c.cx, dy = y - c.cy, sd = dx * c.nx + dy * c.ny;
    if (sd <= 0) continue;
    const t = Math.abs(dx * -c.ny + dy * c.nx), h = -c.slope * sd + c.end * Math.max(0, t - c.half);
    if (h < lim) lim = h;
  }
  return lim < -maxDepth ? -maxDepth : lim;
}

// ---------------------------------------------------------------- ashlar
export function ashlar(size = 2048, seed = 11) {
  const W = size, H = size, TILE = 4, px = TILE / W, rng = RNG(seed), s = seed * 100;
  const hs = shuffle(rng, [0.30, 0.30, 0.30, 0.30, 0.36, 0.36, 0.36, 0.36, 0.42, 0.42, 0.42]);
  const L = coursed(rng, W, toPx(hs, H), 0.55 / px, 1.2 / px, 0.13 / px);
  const BASE = hex('#cdc1a9'), MORTAR = hex('#a79e8d'), POINT = hex('#bfb7a5'), DIRT = [0.66, 0.62, 0.56];
  let idSeq = 1;
  for (const b of L.blocks) {
    const hm = L.courses[b.c].h * px, wm = b.len * px;
    b.id = idSeq++; b.ox = rng.int(0, W - 1); b.oy = rng.int(0, H - 1);
    b.fresh = rng.chance(0.06);                                   // a replaced stone: paler, crisper, cleaner
    const warm = rng.range(-1, 1); b.col = [BASE[0] * (1 + 0.012 * warm), BASE[1], BASE[2] * (1 - 0.045 * warm)];
    b.val = 1 + rng.range(-0.085, 0.075) + (b.fresh ? 0.045 : 0);
    b.grad = rng.range(-0.035, 0.035);                             // top-to-bottom tone drift inside the block
    b.proud = rng.chance(0.16) ? rng.range(-0.004, 0.0045) : rng.range(-0.0008, 0.0008);
    b.tx = rng.range(-0.0014, 0.0014); b.ty = rng.range(-0.001, 0.001);
    const tt = rng(); b.tool = tt < 0.45 ? 0 : tt < 0.7 ? 1 : 2;
    const ang = rng.pick([45, 135, 60, 120, 90, 52, 128]) * Math.PI / 180 + rng.range(-0.1, 0.1); b.ca = Math.cos(ang); b.sa = Math.sin(ang);
    b.sp = rng.range(0.012, 0.018); b.td = rng.range(0.0006, 0.0011);
    b.wear = (rng.chance(0.3) ? rng.range(0.15, 0.5) : rng.range(-0.55, 0.05)) + (b.fresh ? 0.7 : 0);
    b.bedded = rng.chance(0.22) ? rng.range(0.5, 1) : 0;
    b.scale = b.fresh ? 0 : rng.chance(0.26) ? rng.range(0.35, 1) : 0;                  // how much of the face has scaled off
    b.crisp = rng.chance(0.5) ? 0.012 : 0.07;                                        // scarp sharpness
    b.dress = rng.chance(0.3) ? rng.range(0.0008, 0.0016) : rng.range(0.0001, 0.0005);  // adze scoops left by the dressing
    b.pitty = rng.chance(0.35) ? rng.range(0.5, 1) : rng.range(0, 0.25);
    b.patina = b.fresh ? 0.2 : rng.range(0.5, 1);
    b.cr = [0, 1, 2, 3].map(() => rng.range(0.004, 0.012));
    b.arD = rng.range(0.0028, 0.005) * (b.fresh ? 0.5 : 1); b.arW = rng.range(0.009, 0.019) * (b.fresh ? 0.5 : 1);
    b.inset = rng.range(0, 0.0016);
    const dmg = rng(); makeCuts(rng, b, wm, hm, b.fresh ? 0 : dmg < 0.3 ? rng.int(0, 1) : dmg < 0.82 ? rng.int(1, 3) : rng.int(3, 6));
  }
  for (const b of shuffle(rng, L.blocks.filter((b) => !b.fresh)).slice(0, 3)) b.crack = crackLine(rng, b.len, L.courses[b.c].h);

  const warpX = fbmField(W, H, 9, { oct: 3, seed: s + 1 }), warpY = fbmField(W, H, 9, { oct: 3, seed: s + 2 }), WA = 0.004 / px;
  const nLow = fbmField(W, H, 7, { oct: 3, seed: s + 3 }), nLowB = fbmField(W, H, 5, { oct: 2, seed: s + 4 }), nLowC = fbmField(W, H, 12, { oct: 4, gain: 0.55, seed: s + 5 });
  const nMid = fbmField(W, H, 56, { oct: 3, seed: s + 6 }), nMidB = fbmField(W, H, 30, { oct: 2, seed: s + 7 }), nHi = fbmField(W, H, 320, { oct: 2, seed: s + 8 });
  const bed = fbmField(W, H, 10, { cy: 84, oct: 3, gain: 0.55, seed: s + 9 });
  const sc1 = fbmField(W, H, 13, { oct: 4, gain: 0.55, seed: s + 17 }), sc2 = fbmField(W, H, 34, { oct: 3, gain: 0.55, seed: s + 18 });
  const wDress = worleyField(W, H, 54, 54, s + 22);
  const pat = fbmField(W, H, 16, { oct: 4, gain: 0.6, seed: s + 19 }), nick = fbmField(W, H, 150, { oct: 2, seed: s + 20 }), smear = fbmField(W, H, 8, { oct: 3, seed: s + 21 });
  const wSmall = worleyField(W, H, 430, 430, s + 12), wPit = worleyField(W, H, 240, 240, s + 13), wVug = worleyField(W, H, 62, 62, s + 16);
  const wFleck = worleyField(W, H, 380, 380, s + 14), wLich = worleyField(W, H, 120, 120, s + 15);

  const Hh = new F(W, H), alb = new Float32Array(W * H * 3), rough = new F(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    const wx = mod(x + 0.5 + warpX.d[i] * WA, W), wy = mod(y + 0.5 + warpY.d[i] * WA, H);
    const cs = L.courses[L.rowLUT[Math.floor(wy)]], b = cs.blocks[cs.lut[Math.floor(wx)]];
    const j = ((y + b.oy) % H) * W + (x + b.ox) % W;              // block-private lookup: features stop at the joints
    const lx = mod(wx - b.x0, W), ly = wy - cs.y0, xm = lx * px, ym = ly * px;
    const dxm = Math.min(lx, b.len - lx) * px, dym = Math.min(ly, cs.h - ly) * px;
    const R = b.cr[(lx > b.len / 2 ? 1 : 0) + (ly > cs.h / 2 ? 2 : 0)];
    let d = dxm < R && dym < R ? R - Math.hypot(R - dxm, R - dym) : Math.min(dxm, dym);
    const nm = nMid.d[j], nh = nHi.d[j], nl = nLow.d[j], nb = nMidB.d[i], nlb = nLowB.d[i];
    const near = 1 - smooth(0.004, 0.022, d);
    d -= b.inset + nMid.d[i] * 0.0012 + smooth(0.12, 0.4, nick.d[i]) * near * 0.0045;
    const flush = b.fresh ? 0 : smooth(0.12, 0.42, smear.d[i]);     // stretches that were repointed flush
    const jw = 0.0033 + nLow.d[i] * 0.0007 + flush * 0.003 * clamp(0.5 + nb * 2), e = d - jw;
    // ---- stone surface
    const base = b.proud + b.tx * (lx / b.len * 2 - 1) + b.ty * (ly / cs.h * 2 - 1);
    const arW = b.arW * (0.55 + 0.9 * smooth(-0.35, 0.35, nb)), ar = b.arD * (1 - smooth(0, arW, e)) ** 2;
    let tool;
    if (b.tool === 0) {
      const row = Math.floor((-xm * b.sa + ym * b.ca) / 0.048 + nb * 0.25), sv = (xm * b.ca + ym * b.sa) / b.sp + ihash(row, b.id, 31) + nb * 0.12, k = Math.floor(sv), f = sv - k;
      tool = -b.td * (f < 0.72 ? f / 0.72 : (1 - f) / 0.28) * (0.55 + 0.45 * ihash(k, b.id * 7 + row, 77)) * clamp(1 + 1.2 * nh, 0.4, 1.6);
    } else if (b.tool === 1) tool = -b.td * 1.3 * smooth(0.55, 0.12, wSmall.f1.d[j] + nh * 0.2);
    else tool = b.td * 0.25 * nh;
    const fade = smooth(-0.2, 0.2, nLowB.d[j] + b.wear);
    // scaling: thin sheets of the face lost, leaving shallow terraces with crisp ragged scarps
    let flake1 = 0, flake2 = 0;
    if (b.scale > 0) { const th1 = 0.34 - 0.3 * b.scale; flake1 = smooth(th1, th1 + b.crisp, sc1.d[j] + sc2.d[j] * 0.07); flake2 = flake1 * smooth(0.05, 0.3, sc2.d[j]); }
    const scoop = clamp(1 - (wDress.f1.d[j] / 0.62) ** 2) * b.dress;
    // pits: irregular, clustered, mostly tiny
    const pid = wPit.id.d[j], pth = 0.985 - 0.085 * b.pitty * smooth(-0.15, 0.3, nl);
    let pit = 0;
    if (pid > pth) { const big = ihash(Math.floor(pid * 99991), 3, 9); pit = -(0.0009 + 0.0022 * big * big) * smooth(0.1 + 0.34 * big * big, 0.02, wPit.f1.d[j] + nh * 0.3 + nm * 0.12); }
    const vid = wVug.id.d[j]; if (vid > 0.975) pit += -0.003 * smooth(0.1 + 3 * (vid - 0.975), 0.02, wVug.f1.d[j] + nm * 0.3 + nh * 0.2);
    const ero = b.bedded ? b.bedded * smooth(0.18, 0.5, bed.d[j] + nm * 0.25) : 0;
    let hsf = base + nl * 0.0013 + nm * 0.00045 + nh * 0.00013 - scoop + tool * (0.12 + 0.88 * fade) * (1 - 0.8 * Math.max(ero, flake1)) + pit
      - flake1 * (0.0011 + nh * 0.0005) - flake2 * 0.0006 - ero * (0.0011 + nh * 0.0008) - ar;
    const cut = cutLimit(b, xm, ym, 0.013), hc = base + cut * (1 + 0.5 * nm) + nh * 0.0005;
    let chip = 0; if (cut < 0 && hc < hsf) { chip = smooth(0, 0.002, hsf - hc); hsf = hc; }
    const hdeep = -(0.0058 + nlb * 0.0024) + nh * 0.0006 + (ihash(x, y, 5) - 0.5) * 0.0005 - 0.0009 * smooth(0, jw, -e);
    const hmo = mix(hdeep, base - 0.0009 + nh * 0.0005, flush * 0.85);
    const t = smooth(-0.0011, 0.0011, e);
    Hh.d[i] = hmo + (hsf - hmo) * t;
    // ---- colour
    const film = b.patina * smooth(-0.22, 0.3, pat.d[j]);            // grey weather film, broken where the stone has scaled
    let m = b.val * (1 + 0.05 * nLowC.d[j] + 0.02 * nm + 0.012 * nh + 0.02 * bed.d[j] + b.grad * (ly / cs.h * 2 - 1));
    m *= 1 - 0.08 * film * (1 - 0.8 * flake1) + 0.04 * flake1 - 0.015 * flake2 - 0.03 * ero;
    const fid = wFleck.id.d[j], ff = wFleck.f1.d[j];
    if (fid > 0.955 && ff < 0.3) m += 0.06 * (1 - ff / 0.3); else if (fid < 0.03 && ff < 0.26) m -= 0.055 * (1 - ff / 0.26);
    m *= 1 + 0.06 * chip;
    m *= 1 - 0.085 * smooth(0.04, 0.0, e) ** 1.5 * clamp(0.55 + nb * 2.2);   // darker rim where damp and dirt linger by the joint
    const cool = 0.022 * film;                                        // the film is greyer than the stone
    const mm = 1 + 0.07 * nHi.d[i] + 0.05 * nMid.d[i] + (ihash(x, y, 6) - 0.5) * 0.07;
    for (let c = 0; c < 3; c++) alb[i * 3 + c] = mix(mix(MORTAR[c], POINT[c], flush) * mm, b.col[c] * m * (c === 0 ? 1 - cool : c === 2 ? 1 + cool : 1), t);
    rough.d[i] = mix(0.94, clamp(0.86 + 0.03 * nm + 0.03 * nh - (b.tool === 2 ? 0.03 : 0) + 0.03 * chip + 0.03 * ero + 0.02 * flake1, 0.8, 0.92), t);
  }
  carveCracks(L, Hh, alb, px);
  const set = { w: W, h: H, tile: [TILE, TILE], alb, height: Hh, rough };
  const LICH = [hex('#b9bba3'), hex('#c6b278'), hex('#9da08c')];
  set.post = (ao) => {
    const hb = blur(Hh, 0.012 / px);
    for (let i = 0; i < W * H; i++) {
      const k = (1 - ao.d[i]) * 0.9, hi = 1 + 0.045 * clamp((Hh.d[i] - hb.d[i]) / 0.0012);     // worn-pale high points
      for (let c = 0; c < 3; c++) alb[i * 3 + c] *= (1 - k * (1 - DIRT[c])) * hi;
      const lid = wLich.id.d[i];
      if (lid > 0.993) { const mk = smooth(0.34, 0.2, wLich.f1.d[i] + 0.25 * nHi.d[i]) * 0.5, C = LICH[Math.floor(lid * 1e4) % 3]; if (mk > 0) for (let c = 0; c < 3; c++) alb[i * 3 + c] = mix(alb[i * 3 + c], C[c], mk); }
    }
  };
  return finish('ashlar', set, { x4: true, nScale: 1.5, ao: { r1: 0.006, d1: 0.008, r2: 0.025, d2: 0.02, k1: 0.5, k2: 0.4 }, height: true, sheet: true, lit: { wall: true } });
}

// ---------------------------------------------------------------- trim / step (u runs along the member)
function dressed(name, o) {
  const W = o.size, H = o.size, TILE = 2, px = TILE / W, rng = RNG(o.seed), s = o.seed * 100;
  const joints = o.joints.map((j) => j / px), BASE = hex(o.base);
  // stones between joints (wrapping in u)
  const stones = joints.map((j, k) => ({ x0: j, len: mod(joints[(k + 1) % joints.length] - j, W) || W, val: 1 + rng.range(-o.valVar, o.valVar), warm: rng.range(-1, 1), oy: rng.int(0, H - 1), ox: rng.int(0, W - 1) }));
  const nLow = fbmField(W, H, 5, { oct: 3, seed: s + 1 }), nMid = fbmField(W, H, 34, { oct: 3, seed: s + 2 }), nHi = fbmField(W, H, 200, { oct: 2, seed: s + 3 });
  const drag = fbmField(W, H, 3, { cy: 180, oct: 3, gain: 0.6, seed: s + 4 });        // fine striations along u
  const pat = fbmField(W, H, 9, { oct: 4, gain: 0.58, seed: s + 5 }), wob = fbmField(W, H, 26, { oct: 2, seed: s + 6 });
  const polishN = fbmField(W, H, 3, { cy: 9, oct: 3, seed: s + 7 });                  // worn patches stretched along u
  const wPit = worleyField(W, H, 130, 130, s + 8), wFleck = worleyField(W, H, 210, 210, s + 9);
  const Hh = new F(W, H), alb = new Float32Array(W * H * 3), rough = new F(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, wx = mod(x + 0.5 + wob.d[i] * 1.6, W);
    let st = stones[0]; for (const q of stones) if (mod(wx - q.x0, W) < q.len) { st = q; break; }
    const j = ((y + st.oy) % H) * W + (x + st.ox) % W;
    const lx = mod(wx - st.x0, W), d = Math.min(lx, st.len - lx) * px;                 // distance to the nearest joint
    const nm = nMid.d[j], nh = nHi.d[j], nl = nLow.d[j];
    const jw = o.jointHalf * (1 + 0.5 * nMid.d[i]), e = d - jw - smooth(0.2, 0.42, nMid.d[i]) * smooth(0.012, 0, d) * 0.004;
    const polish = o.polish * smooth(-0.05, 0.3, polishN.d[j]);
    const pid = wPit.id.d[j], pit = pid > o.pitTh ? -(0.0007 + 0.0016 * (pid - o.pitTh) / (1 - o.pitTh)) * smooth(0.3, 0.05, wPit.f1.d[j] + nh * 0.3) : 0;
    const ar = o.arD * (1 - smooth(0, o.arW, e)) ** 2;
    const hsf = nl * o.undul + nm * 0.00022 * (1 - 0.6 * polish) + nh * 0.00009 + drag.d[j] * o.drag * (1 - 0.7 * polish) + pit * (1 - 0.5 * polish) - polish * 0.0006 - ar;
    const hmo = -0.0028 + nh * 0.0004, t = smooth(-0.001, 0.001, e);
    Hh.d[i] = hmo + (hsf - hmo) * t;
    const film = smooth(-0.2, 0.3, pat.d[j]);
    let m = st.val * (1 + 0.035 * nl + 0.016 * nm + 0.01 * nh + 0.012 * drag.d[j] - o.film * film + 0.03 * polish);
    const fid = wFleck.id.d[j], ff = wFleck.f1.d[j];
    if (fid > 0.96 && ff < 0.3) m += 0.045 * (1 - ff / 0.3); else if (fid < 0.03 && ff < 0.26) m -= 0.045 * (1 - ff / 0.26);
    m *= 1 - 0.06 * smooth(0.03, 0, e) ** 1.5;
    const col = [BASE[0] * (1 + 0.01 * st.warm), BASE[1], BASE[2] * (1 - 0.035 * st.warm)], MO = hex('#a59c8b');
    for (let c = 0; c < 3; c++) alb[i * 3 + c] = mix(MO[c] * (1 + 0.08 * nh), col[c] * m, t);
    rough.d[i] = mix(0.92, clamp(o.rough + 0.04 * nm + 0.03 * nh - o.polishR * polish + (pit < 0 ? 0.08 : 0), o.rLo, o.rHi), t);
  }
  const set = { w: W, h: H, tile: [TILE, TILE], alb, height: Hh, rough }, DIRT = [0.7, 0.66, 0.6];
  set.post = (ao) => { for (let i = 0; i < W * H; i++) { const k = (1 - ao.d[i]) * 0.9; for (let c = 0; c < 3; c++) alb[i * 3 + c] *= 1 - k * (1 - DIRT[c]); } };
  return finish(name, set, { nScale: 1.5, ao: { r1: 0.005, d1: 0.006, r2: 0.02, d2: 0.016, k1: 0.5, k2: 0.35 }, sheet: true, lit: { wall: !o.floor } });
}
export const trim = () => dressed('trim', { size: 1024, seed: 21, joints: [0.13, 1.05], base: '#d9cfbb', valVar: 0.03, jointHalf: 0.0017, arD: 0.0012, arW: 0.006,
  undul: 0.00035, drag: 0.00016, pitTh: 0.991, polish: 0.5, polishR: 0.08, film: 0.05, rough: 0.69, rLo: 0.6, rHi: 0.76 });
export const step = () => dressed('step', { size: 1024, seed: 22, joints: [0.25, 1.45], base: '#b8ae99', valVar: 0.045, jointHalf: 0.0022, arD: 0.0025, arW: 0.012,
  undul: 0.0009, drag: 0.00008, pitTh: 0.94, polish: 1, polishR: 0.24, film: 0.06, rough: 0.74, rLo: 0.45, rHi: 0.85, floor: true });

// ---------------------------------------------------------------- flag (worn paving)
export function flag(size = 2048, seed = 31) {
  const W = size, H = size, TILE = 4, px = TILE / W, rng = RNG(seed), s = seed * 100;
  const L = coursed(rng, W, toPx(shuffle(rng, [0.45, 0.6, 0.75, 0.5, 0.9, 0.8]), H), 0.5 / px, 1.3 / px, 0.15 / px);
  const BASE = hex('#a69e8d'), DIRTJ = hex('#4f483d'), DIRT = [0.62, 0.58, 0.52];
  let idSeq = 1;
  for (const b of L.blocks) {
    const hm = L.courses[b.c].h * px, wm = b.len * px;
    b.id = idSeq++; b.ox = rng.int(0, W - 1); b.oy = rng.int(0, H - 1);
    const warm = rng.range(-1, 1) + (rng.chance(0.18) ? -1.2 : 0);           // a few blue-grey slabs among the buff
    b.col = [BASE[0] * (1 + 0.014 * warm), BASE[1], BASE[2] * (1 - 0.05 * warm)]; b.val = 1 + rng.range(-0.09, 0.08);
    b.proud = rng.range(-0.002, 0.002); b.tx = rng.range(-0.002, 0.002); b.ty = rng.range(-0.002, 0.002);
    b.dish = rng.range(0.0008, 0.003); b.wearC = [rng.range(0.3, 0.7), rng.range(0.3, 0.7)];
    b.cr = [0, 1, 2, 3].map(() => rng.range(0.008, 0.025)); b.arD = rng.range(0.004, 0.0075); b.arW = rng.range(0.016, 0.034); b.inset = rng.range(0, 0.002);
    b.scale = rng.chance(0.3) ? rng.range(0.4, 1) : 0; b.crisp = rng.chance(0.6) ? 0.012 : 0.05; b.pitty = rng.range(0, 1);
    b.split = null;
    makeCuts(rng, b, wm, hm, rng.int(0, 3), { insetHi: 0.04, lenHi: 0.1, slopeLo: 0.15, slopeHi: 0.4 });
  }
  // a few slabs cracked through, the two halves settled differently
  for (const b of shuffle(rng, L.blocks.filter((b) => b.len * px > 0.7)).slice(0, 4)) { b.crack = crackLine(rng, b.len, L.courses[b.c].h); b.drop = rng.range(0.0008, 0.0022) * rng.sign(); }
  const warpX = fbmField(W, H, 8, { oct: 3, seed: s + 1 }), warpY = fbmField(W, H, 8, { oct: 3, seed: s + 2 }), WA = 0.005 / px;
  const nLow = fbmField(W, H, 7, { oct: 3, seed: s + 3 }), nLowB = fbmField(W, H, 5, { oct: 2, seed: s + 4 }), nLowC = fbmField(W, H, 12, { oct: 4, gain: 0.55, seed: s + 5 });
  const nMid = fbmField(W, H, 56, { oct: 3, seed: s + 6 }), nMidB = fbmField(W, H, 30, { oct: 2, seed: s + 7 }), nHi = fbmField(W, H, 320, { oct: 2, seed: s + 8 });
  const sc1 = fbmField(W, H, 13, { oct: 4, gain: 0.55, seed: s + 17 }), sc2 = fbmField(W, H, 34, { oct: 3, gain: 0.55, seed: s + 18 });
  const pat = fbmField(W, H, 14, { oct: 4, gain: 0.6, seed: s + 19 }), nick = fbmField(W, H, 150, { oct: 2, seed: s + 20 });
  const scr = fbmField(W, H, 40, { cy: 700, oct: 1, seed: s + 23 });                 // faint scuff scratches
  const wPit = worleyField(W, H, 240, 240, s + 13), wVug = worleyField(W, H, 62, 62, s + 16), wFleck = worleyField(W, H, 380, 380, s + 14), wMoss = worleyField(W, H, 90, 90, s + 15);
  const Hh = new F(W, H), alb = new Float32Array(W * H * 3), rough = new F(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    const wx = mod(x + 0.5 + warpX.d[i] * WA, W), wy = mod(y + 0.5 + warpY.d[i] * WA, H);
    const cs = L.courses[L.rowLUT[Math.floor(wy)]], b = cs.blocks[cs.lut[Math.floor(wx)]];
    const j = ((y + b.oy) % H) * W + (x + b.ox) % W;
    const lx = mod(wx - b.x0, W), ly = wy - cs.y0, xm = lx * px, ym = ly * px, u = lx / b.len, v = ly / cs.h;
    const dxm = Math.min(lx, b.len - lx) * px, dym = Math.min(ly, cs.h - ly) * px;
    const R = b.cr[(lx > b.len / 2 ? 1 : 0) + (ly > cs.h / 2 ? 2 : 0)];
    let d = dxm < R && dym < R ? R - Math.hypot(R - dxm, R - dym) : Math.min(dxm, dym);
    const nm = nMid.d[j], nh = nHi.d[j], nl = nLow.d[j], nb = nMidB.d[i], nlb = nLowB.d[i];
    const near = 1 - smooth(0.004, 0.025, d);
    d -= b.inset + nMid.d[i] * 0.0016 + smooth(0.1, 0.4, nick.d[i]) * near * 0.006;
    const jw = 0.003 + nLow.d[i] * 0.0008, e = d - jw;
    // wear: polished and dished where feet fall
    const wr = Math.hypot((u - b.wearC[0]) * 1.5, (v - b.wearC[1]) * 1.5), polish = smooth(0.75, 0.15, wr + nLowB.d[j] * 0.5) * smooth(0, 0.03, e);
    let side = 0;
    if (b.crack) { const k = clamp(Math.floor(v * 28), 0, 27), a = b.crack[k], c = b.crack[k + 1], cx = a[0] + (c[0] - a[0]) * (ly - a[1]) / ((c[1] - a[1]) || 1); side = lx < cx ? 1 : 0; }
    const base = b.proud + b.tx * (u * 2 - 1) + b.ty * (v * 2 - 1) + (side ? b.drop : 0);
    const arW = b.arW * (0.55 + 0.9 * smooth(-0.35, 0.35, nb)), ar = b.arD * (1 - smooth(0, arW, e)) ** 1.6;
    let flake = 0; if (b.scale > 0) { const th = 0.34 - 0.3 * b.scale; flake = smooth(th, th + b.crisp, sc1.d[j] + sc2.d[j] * 0.07) * (1 - 0.6 * polish); }
    const pid = wPit.id.d[j], pth = 0.975 - 0.07 * b.pitty * smooth(-0.15, 0.3, nl);
    let pit = 0;
    if (pid > pth) { const big = ihash(Math.floor(pid * 99991), 3, 9); pit = -(0.0009 + 0.002 * big * big) * smooth(0.1 + 0.34 * big * big, 0.02, wPit.f1.d[j] + nh * 0.3 + nm * 0.12); }
    const vid = wVug.id.d[j]; if (vid > 0.97) pit += -0.003 * smooth(0.1 + 3 * (vid - 0.97), 0.02, wVug.f1.d[j] + nm * 0.3 + nh * 0.2);
    let hsf = base + nl * 0.0016 + nm * 0.0005 * (1 - 0.7 * polish) + nh * 0.00012 * (1 - 0.6 * polish) + pit * (1 - 0.4 * polish)
      - b.dish * (1 - Math.min(1, wr * 1.1) ** 2) - flake * (0.0013 + nh * 0.0005) - ar;
    const cut = cutLimit(b, xm, ym, 0.016), hc = base + cut * (1 + 0.5 * nm) + nh * 0.0005;
    let chip = 0; if (cut < 0 && hc < hsf) { chip = smooth(0, 0.002, hsf - hc); hsf = hc; }
    const hmo = -(0.0075 + nlb * 0.003) + nh * 0.0009 + (ihash(x, y, 5) - 0.5) * 0.0007;
    const t = smooth(-0.0011, 0.0011, e);
    Hh.d[i] = hmo + (hsf - hmo) * t;
    const film = smooth(-0.22, 0.3, pat.d[j]) * (1 - 0.7 * polish);
    let m = b.val * (1 + 0.06 * nLowC.d[j] + 0.022 * nm + 0.012 * nh - 0.09 * film * (1 - 0.8 * flake) + 0.04 * flake + 0.05 * polish + 0.012 * scr.d[j] * polish);
    const fid = wFleck.id.d[j], ff = wFleck.f1.d[j];
    if (fid > 0.955 && ff < 0.3) m += 0.06 * (1 - ff / 0.3); else if (fid < 0.03 && ff < 0.26) m -= 0.055 * (1 - ff / 0.26);
    m *= (1 + 0.06 * chip) * (1 - 0.11 * smooth(0.05, 0.0, e) ** 1.5 * clamp(0.55 + nb * 2.2));
    // joints: packed dirt, here and there moss
    const moss = smooth(0.25, 0.5, nLowB.d[i] + 0.4 * nMidB.d[i]) * smooth(0.45, 0.25, wMoss.f1.d[i]);
    const mj = 1 + 0.15 * nHi.d[i] + 0.1 * nMid.d[i] + (ihash(x, y, 6) - 0.5) * 0.14, MOSS = [0.085, 0.1, 0.04];
    for (let c = 0; c < 3; c++) alb[i * 3 + c] = mix(mix(DIRTJ[c] * mj, MOSS[c] * mj, moss * 0.8), b.col[c] * m, t);
    rough.d[i] = mix(0.95, clamp(0.72 + 0.04 * nm + 0.03 * nh - 0.27 * polish + 0.05 * scr.d[j] * polish + 0.05 * chip + 0.06 * flake + (pit < -0.0006 ? 0.1 : 0), 0.45, 0.9), t);
  }
  carveCracks(L, Hh, alb, px, 0.002, 0.2);
  const set = { w: W, h: H, tile: [TILE, TILE], alb, height: Hh, rough };
  set.post = (ao) => { for (let i = 0; i < W * H; i++) { const k = (1 - ao.d[i]) * 1.0; for (let c = 0; c < 3; c++) alb[i * 3 + c] *= 1 - k * (1 - DIRT[c]); } };
  return finish('flag', set, { x4: true, nScale: 1.5, ao: { r1: 0.006, d1: 0.008, r2: 0.03, d2: 0.02, k1: 0.5, k2: 0.4 }, height: true, sheet: true });
}

// ---------------------------------------------------------------- cobble (granite setts)
export function cobble(size = 2048, seed = 41) {
  const W = size, H = size, TILE = 3, px = TILE / W, rng = RNG(seed), s = seed * 100;
  const rows = []; for (let k = 0; k < 25; k++) rows.push(rng.range(0.104, 0.136));
  const L = coursed(rng, W, toPx(rows, H), 0.13 / px, 0.25 / px, 0.03 / px);
  const KINDS = [hex('#8f897e'), hex('#7d7972'), hex('#93877c'), hex('#6e6c69'), hex('#9b958a')], DIRTJ = hex('#473f34'), MOSS = [0.07, 0.085, 0.035];
  for (const b of L.blocks) {
    b.ox = rng.int(0, W - 1); b.oy = rng.int(0, H - 1);
    const t = rng(); b.col = KINDS[t < 0.4 ? 0 : t < 0.62 ? 1 : t < 0.76 ? 2 : t < 0.9 ? 3 : 4]; b.val = 1 + rng.range(-0.1, 0.1);
    b.top = rng.range(0.012, 0.017) + rng.range(-0.003, 0.003); b.tx = rng.range(-0.003, 0.003); b.ty = rng.range(-0.0025, 0.0025);
    b.rad = rng.range(0.032, 0.052); b.inset = rng.range(0.0005, 0.005); b.pow = rng.range(2.0, 3.2); b.cr = rng.range(0.016, 0.034);
    b.pol = rng.range(0.4, 1); b.grain = rng.range(0.6, 1.3); b.lump = rng.range(0.0006, 0.0016);
  }
  const warpX = fbmField(W, H, 7, { oct: 2, seed: s + 1 }), warpY = fbmField(W, H, 7, { oct: 2, seed: s + 2 }), WA = 0.012 / px;
  const w2X = fbmField(W, H, 34, { oct: 2, seed: s + 11 }), w2Y = fbmField(W, H, 34, { oct: 2, seed: s + 12 }), WB = 0.007 / px;
  const nLow = fbmField(W, H, 6, { oct: 3, seed: s + 3 }), nMid = fbmField(W, H, 44, { oct: 3, seed: s + 4 }), nMidB = fbmField(W, H, 24, { oct: 2, seed: s + 5 }), nHi = fbmField(W, H, 380, { oct: 2, seed: s + 6 });
  const cleft = fbmField(W, H, 70, { oct: 3, gain: 0.5, ridged: true, seed: s + 13 });
  const wA = worleyField(W, H, 520, 520, s + 7), wB = worleyField(W, H, 300, 300, s + 8), wPeb = worleyField(W, H, 150, 150, s + 9);
  const Hh = new F(W, H), alb = new Float32Array(W * H * 3), rough = new F(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    const wx = mod(x + 0.5 + warpX.d[i] * WA + w2X.d[i] * WB, W), wy = mod(y + 0.5 + warpY.d[i] * WA + w2Y.d[i] * WB, H);
    const cs = L.courses[L.rowLUT[Math.floor(wy)]], b = cs.blocks[cs.lut[Math.floor(wx)]];
    const j = ((y + b.oy) % H) * W + (x + b.ox) % W;
    const lx = mod(wx - b.x0, W), ly = wy - cs.y0, u = lx / b.len, v = ly / cs.h;
    const dxm = Math.min(lx, b.len - lx) * px, dym = Math.min(ly, cs.h - ly) * px, R = b.cr;
    let d = dxm < R && dym < R ? R - Math.hypot(R - dxm, R - dym) : Math.min(dxm, dym);
    const nm = nMid.d[j], nh = nHi.d[j];
    d -= b.inset + nMid.d[i] * 0.002;
    const jw = 0.0045 + nLow.d[i] * 0.0015, e = d - jw;
    const dome = 1 - (1 - clamp(e / b.rad)) ** b.pow;                       // hewn, shouldered top
    const hsf = b.top * dome + b.tx * (u * 2 - 1) + b.ty * (v * 2 - 1) + (nm * b.lump * 2 + (cleft.d[j] - 0.5) * b.lump + nh * 0.00022 * b.grain) * dome;
    const pb = wPeb.id.d[i] > 0.8 ? 0.0035 * smooth(0.42, 0.1, wPeb.f1.d[i]) : 0;
    const hmo = -(0.001 + nLow.d[i] * 0.002) + nHi.d[i] * 0.0012 + (ihash(x, y, 5) - 0.5) * 0.0012 + pb;
    const t = smooth(-0.0012, 0.0012, e);
    Hh.d[i] = hmo + (hsf - hmo) * t;
    // granite: pale feldspar, grey quartz, black mica
    let m = b.val * (1 + 0.05 * nLow.d[j] + 0.03 * nm);
    const a1 = wA.id.d[j], a2 = wB.id.d[j];
    m *= 1 + (a1 - 0.5) * 0.2 * b.grain + (a2 > 0.86 ? -0.22 * smooth(0.5, 0.2, wB.f1.d[j]) : a2 < 0.16 ? 0.14 * smooth(0.55, 0.2, wB.f1.d[j]) : 0);
    const polish = smooth(0.45, 1, dome) * b.pol * smooth(-0.3, 0.3, nMidB.d[j] + 0.2);
    m *= 1 + 0.05 * polish - 0.1 * (1 - smooth(0, 0.012, e));
    const moss = smooth(0.1, 0.42, nLow.d[i] * 1.2 + nMidB.d[i] * 0.7) * (1 - t * smooth(0.25, 0.7, dome));
    const mj = 1 + 0.2 * nHi.d[i] + 0.12 * nMid.d[i] + (ihash(x, y, 6) - 0.5) * 0.2 + (pb > 0 ? 0.5 : 0);
    for (let c = 0; c < 3; c++) { const st = b.col[c] * m, jn = DIRTJ[c] * mj; alb[i * 3 + c] = mix(mix(jn, st, t), MOSS[c] * (0.8 + 0.4 * mj), moss * (t > 0.5 ? 0.45 : 0.75)); }
    rough.d[i] = mix(0.95, clamp(0.78 - 0.17 * polish + 0.04 * nh + 0.1 * moss, 0.6, 0.86), t);
  }
  const set = { w: W, h: H, tile: [TILE, TILE], alb, height: Hh, rough }, DIRT = [0.6, 0.56, 0.5];
  set.post = (ao) => { for (let i = 0; i < W * H; i++) { const k = (1 - ao.d[i]) * 0.8; for (let c = 0; c < 3; c++) alb[i * 3 + c] *= 1 - k * (1 - DIRT[c]); } };
  return finish('cobble', set, { x4: true, nScale: 1.25, ao: { r1: 0.006, d1: 0.008, r2: 0.03, d2: 0.022, k1: 0.5, k2: 0.5 }, height: true, sheet: true });
}

// ---------------------------------------------------------------- rubble (rock-faced, coursed)
export function rubble(size = 2048, seed = 51) {
  const W = size, H = size, TILE = 4, px = TILE / W, rng = RNG(seed), s = seed * 100;
  const L = coursed(rng, W, toPx(shuffle(rng, [0.5, 0.35, 0.45, 0.3, 0.55, 0.4, 0.5, 0.35, 0.6]), H), 0.35 / px, 1.25 / px, 0.1 / px);
  const BASE = hex('#b3a791'), MORTAR = hex('#958b78'), DIRT = [0.58, 0.54, 0.47];
  const stone = (rng2) => {
    const t = rng2(), warm = rng2.range(-1, 1), c = t < 0.1 ? hex('#a79b84') : t < 0.2 ? hex('#aaa393') : BASE;
    return { col: [c[0] * (1 + 0.015 * warm), c[1], c[2] * (1 - 0.05 * warm)], val: 1 + rng2.range(-0.12, 0.1), bulge: rng2.range(0.008, 0.026), ox: rng2.int(0, W - 1), oy: rng2.int(0, H - 1),
      planes: Array.from({ length: rng2.int(4, 8) }, () => ({ ax: rng2.range(-4.5, 4.5), ay: rng2.range(-5.5, 5.5), c: rng2.range(0.8, 1.35), px: rng2.range(0.15, 0.85), py: rng2.range(0.15, 0.85) })) };
  };
  for (const b of L.blocks) {
    const hm = L.courses[b.c].h * px, wm = b.len * px;
    b.s = [stone(rng), stone(rng)];
    b.rad = rng.range(0.014, 0.034); b.cr = [0, 1, 2, 3].map(() => rng.range(0.012, 0.05)); b.inset = rng.range(0, 0.006);
    makeCuts(rng, b, wm, hm, rng.int(0, 2), { insetHi: 0.035, lenHi: 0.09, slopeLo: 0.2, slopeHi: 0.5, cornerChance: 0.15 });
    b.splitY = hm >= 0.44 && rng.chance(0.2) ? rng.range(0.42, 0.58) : 0;               // two thinner stones in one course
    b.splitX = !b.splitY && wm > 0.9 && rng.chance(0.3) ? rng.range(0.35, 0.65) : 0;     // or a short sneck beside a long stone
  }
  const warpX = fbmField(W, H, 8, { oct: 2, seed: s + 1 }), warpY = fbmField(W, H, 8, { oct: 2, seed: s + 2 }), WA = 0.013 / px;
  const w2X = fbmField(W, H, 30, { oct: 2, seed: s + 3 }), w2Y = fbmField(W, H, 30, { oct: 2, seed: s + 4 }), WB = 0.007 / px;
  const nLow = fbmField(W, H, 7, { oct: 3, seed: s + 5 }), nLowC = fbmField(W, H, 12, { oct: 4, gain: 0.55, seed: s + 6 }), nMid = fbmField(W, H, 56, { oct: 3, seed: s + 7 }), nHi = fbmField(W, H, 320, { oct: 2, seed: s + 8 });
  const rid = fbmField(W, H, 40, { oct: 4, gain: 0.55, ridged: true, seed: s + 9 }), pat = fbmField(W, H, 14, { oct: 4, gain: 0.6, seed: s + 10 });
  const wPit = worleyField(W, H, 200, 200, s + 11), wPeb = worleyField(W, H, 230, 230, s + 12), wFleck = worleyField(W, H, 380, 380, s + 13);
  const Hh = new F(W, H), alb = new Float32Array(W * H * 3), rough = new F(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    const wx = mod(x + 0.5 + warpX.d[i] * WA + w2X.d[i] * WB, W), wy = mod(y + 0.5 + warpY.d[i] * WA + w2Y.d[i] * WB, H);
    const cs = L.courses[L.rowLUT[Math.floor(wy)]], b = cs.blocks[cs.lut[Math.floor(wx)]];
    const lx = mod(wx - b.x0, W), ly = wy - cs.y0;
    // sub-stone rectangle (a block may be split in two)
    let x0 = 0, x1 = b.len, y0 = 0, y1 = cs.h, si = 0;
    if (b.splitY) { const sy = b.splitY * cs.h; if (ly < sy) y1 = sy; else { y0 = sy; si = 1; } }
    else if (b.splitX) { const sx = b.splitX * b.len; if (lx < sx) x1 = sx; else { x0 = sx; si = 1; } }
    const st = b.s[si], j = ((y + st.oy) % H) * W + (x + st.ox) % W;
    const sw = (x1 - x0) * px, sh = (y1 - y0) * px, xm = (lx - x0) * px, ym = (ly - y0) * px, u = xm / sw, v = ym / sh;
    const dxm = Math.min(xm, sw - xm), dym = Math.min(ym, sh - ym), R = Math.min(b.cr[(u > 0.5 ? 1 : 0) + (v > 0.5 ? 2 : 0)], sw * 0.4, sh * 0.4);
    let d = dxm < R && dym < R ? R - Math.hypot(R - dxm, R - dym) : Math.min(dxm, dym);
    const nm = nMid.d[j], nh = nHi.d[j], nl = nLow.d[j];
    d -= b.inset + nMid.d[i] * 0.004 + Math.max(0, rid.d[i] - 0.6) * 0.012;
    const jw = 0.0085 + nLow.d[i] * 0.004, e = d - jw;
    // rock face: a rolled margin, then fracture facets (the lower envelope of a few planes)
    const roll = 1 - (1 - clamp(e / b.rad)) ** 2;
    let fac = 1e9; for (const p of st.planes) { const hpl = p.c + p.ax * (u - p.px) * sw + p.ay * (v - p.py) * sh; if (hpl < fac) fac = hpl; }
    const cut = cutLimit(b, lx * px, ly * px, 0.02);
    const pid = wPit.id.d[j], pit = pid > 0.975 ? -0.003 * smooth(0.3, 0.05, wPit.f1.d[j] + nh * 0.3) : 0;
    const hsf = Math.min(st.bulge * clamp(fac, 0.1, 1.4), st.bulge + cut * 1.6) * roll + (nl * 0.003 + (rid.d[j] - 0.55) * 0.007 + nm * 0.0016 + nh * 0.0004 + pit) * (0.3 + 0.7 * roll);
    const pb = wPeb.id.d[i] > 0.86 ? 0.003 * smooth(0.4, 0.1, wPeb.f1.d[i]) : 0;
    const hmo = -(0.007 + nLow.d[i] * 0.004) + nHi.d[i] * 0.0012 + nMid.d[i] * 0.0015 + (ihash(x, y, 5) - 0.5) * 0.0012 + pb;
    const t = smooth(-0.0015, 0.0015, e);
    Hh.d[i] = hmo + (hsf - hmo) * t;
    const film = smooth(-0.2, 0.3, pat.d[j]);
    let m = st.val * (1 + 0.07 * nLowC.d[j] + 0.03 * nm + 0.015 * nh - 0.1 * film + 0.05 * (rid.d[j] - 0.5));
    const fid = wFleck.id.d[j], ff = wFleck.f1.d[j];
    if (fid > 0.955 && ff < 0.3) m += 0.06 * (1 - ff / 0.3); else if (fid < 0.03 && ff < 0.26) m -= 0.06 * (1 - ff / 0.26);
    m *= 1 - 0.1 * smooth(0.04, 0.0, e) ** 1.5;
    const mm = 1 + 0.1 * nHi.d[i] + 0.07 * nMid.d[i] + (ihash(x, y, 6) - 0.5) * 0.12 + (pb > 0 ? 0.25 : 0);
    for (let c = 0; c < 3; c++) alb[i * 3 + c] = mix(MORTAR[c] * mm, st.col[c] * m, t);
    rough.d[i] = mix(0.95, clamp(0.89 + 0.03 * nm + 0.03 * nh, 0.84, 0.94), t);
  }
  const set = { w: W, h: H, tile: [TILE, TILE], alb, height: Hh, rough };
  set.post = (ao) => {
    const hb = blur(Hh, 0.02 / px);
    for (let i = 0; i < W * H; i++) { const k = (1 - ao.d[i]) * 1.0, hi = 1 + 0.06 * clamp((Hh.d[i] - hb.d[i]) / 0.004); for (let c = 0; c < 3; c++) alb[i * 3 + c] *= (1 - k * (1 - DIRT[c])) * hi; }
  };
  return finish('rubble', set, { x4: true, nScale: 1.3, ao: { r1: 0.008, d1: 0.012, r2: 0.04, d2: 0.03, k1: 0.5, k2: 0.45 }, height: true, sheet: true, lit: { wall: true } });
}

// ---------------------------------------------------------------- plaster
export function plaster(size = 1024, seed = 61) {
  const W = size, H = size, TILE = 4, px = TILE / W, rng = RNG(seed), s = seed * 100, BASE = hex('#d3c7b0');
  const nLow = fbmField(W, H, 5, { oct: 3, seed: s + 3 }), nMid = fbmField(W, H, 40, { oct: 3, seed: s + 4 }), nHi = fbmField(W, H, 256, { oct: 2, seed: s + 5 }), pat = fbmField(W, H, 7, { oct: 4, gain: 0.6, seed: s + 6 }), crz = fbmField(W, H, 6, { oct: 2, seed: s + 7 });
  const crk = fbmField(W, H, 7, { oct: 3, gain: 0.5, seed: s + 10 }), wGr = worleyField(W, H, 300, 300, s + 9);
  // the float left its sweep: long arcs, each a faint lap where one pass overlies the last
  const lap = new F(W, H), stepF = new F(W, H);
  for (let k = 0; k < 70; k++) {
    const cx = rng() * W, cy = rng() * H, R = rng.range(0.3, 0.85) / px, a0 = rng() * 6.283, span = rng.range(0.6, 1.7), wd = rng.range(1.2, 2.4), amp = rng.range(0.4, 1), n = Math.ceil(R * span);
    for (let q = 0; q <= n; q++) {
      const a = a0 + span * q / n, fade = Math.sin(Math.PI * q / n), ca = Math.cos(a), sa = Math.sin(a);
      for (let d = -22; d <= 4; d++) {
        const x = Math.round(cx + ca * (R + d)), y = Math.round(cy + sa * (R + d)), i = mod(y, H) * W + mod(x, W);
        const ridge = Math.exp(-((d / wd) ** 2)) * amp * fade, st = d < 0 ? amp * fade * (1 + d / 22) * 0.5 : 0;         // a ridge at the lap, a slight build-up behind it
        if (ridge > lap.d[i]) lap.d[i] = ridge; if (st > stepF.d[i]) stepF.d[i] = st;
      }
    }
  }
  const lapS = blur(lap, 0.8), stepS = blur(stepF, 1.5);
  const Hh = new F(W, H), alb = new Float32Array(W * H * 3), rough = new F(W, H);
  for (let i = 0; i < W * H; i++) {
    const x = i % W, y = (i / W) | 0;
    const craze = (1 - smooth(0, 0.01, Math.abs(crk.d[i]))) * smooth(0.08, 0.3, crz.d[i]);        // a few hairline cracks, only where the wall has moved
    const grit = wGr.id.d[i] > 0.9 ? smooth(0.4, 0.15, wGr.f1.d[i]) : 0;
    Hh.d[i] = nLow.d[i] * 0.0022 + nMid.d[i] * 0.00035 + nHi.d[i] * 0.00016 + lapS.d[i] * 0.00045 + stepS.d[i] * 0.00035 + grit * 0.00022 - craze * 0.0005;
    const m = 1 + 0.035 * pat.d[i] + 0.02 * nLow.d[i] + 0.012 * nMid.d[i] + 0.01 * nHi.d[i] + 0.012 * lapS.d[i] - 0.07 * craze - 0.02 * grit + (ihash(x, y, 3) - 0.5) * 0.012;
    const warm = pat.d[i] * 0.02;
    alb[i * 3] = BASE[0] * m * (1 + warm); alb[i * 3 + 1] = BASE[1] * m; alb[i * 3 + 2] = BASE[2] * m * (1 - warm * 2);
    rough.d[i] = clamp(0.88 + 0.03 * nMid.d[i] + 0.03 * nHi.d[i] - 0.03 * lapS.d[i], 0.82, 0.93);
  }
  return finish('plaster', { w: W, h: H, tile: [TILE, TILE], alb, height: Hh, rough }, { nScale: 1.6, ao: { r1: 0.008, d1: 0.004, r2: 0.04, d2: 0.01, k1: 0.3, k2: 0.2 }, lit: { wall: true } });
}

// ---------------------------------------------------------------- rock (triplanar cliff rock)
// Built from volumes, not lines: hundreds of flat-faceted blocks at three scales, each the lower envelope of a few
// planes, unioned. Faces are longer across u than v (bedding), ledge fronts are steep. Creases fall out for free.
export function rock(size = 1024, seed = 71) {
  const W = size, H = size, TILE = 8, px = TILE / W, rng = RNG(seed), s = seed * 100, BASE = hex('#7d776b');
  const nLow = fbmField(W, H, 3, { oct: 3, seed: s + 7 }), nMid = fbmField(W, H, 34, { oct: 4, gain: 0.55, seed: s + 8 }), nHi = fbmField(W, H, 200, { oct: 2, seed: s + 9 });
  const rid = fbmField(W, H, 22, { oct: 4, gain: 0.55, ridged: true, seed: s + 10 }), pat = fbmField(W, H, 9, { oct: 4, gain: 0.6, seed: s + 11 }), bandN = fbmField(W, H, 1, { cy: 11, oct: 3, gain: 0.6, seed: s + 12 });
  const wLich = worleyField(W, H, 70, 70, s + 13);
  const Hh = new F(W, H), own = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) Hh.d[i] = nLow.d[i] * 0.06;
  const stamp = (cx, cy, R, rel, id) => {
    const peak = Hh.at(Math.round(cx), Math.round(cy)) + rel, top = peak - rel * rng.range(0.08, 0.5), n = rng.int(4, 6), a0 = rng() * 6.283, planes = [];
    for (let k = 0; k < n; k++) {
      const a = a0 + (k + rng.range(-0.3, 0.3)) * 6.283 / n, dx = Math.cos(a), dy = Math.sin(a), steep = Math.abs(dy);      // ledge fronts face up/down the image
      const ext = R * Math.min(1, 0.26 + 0.7 * (1 - steep) * rng.range(0.7, 1.2) + 0.2 * rng());
      planes.push({ dx, dy, ext, s: rel * rng.range(1.2, 2.6) / ext });
    }
    const r = Math.ceil(R * 1.5);
    for (let oy = -r; oy <= r; oy++) for (let ox = -r; ox <= r; ox++) {
      let m = 0;      // past its extent each face breaks into a steep scarp, so a block always closes inside its own polygon
      for (const p of planes) { const t = ox * p.dx + oy * p.dy, v = t * p.s + Math.max(0, t - p.ext) * p.s * 12; if (v > m) m = v; }
      const h = Math.min(top, peak - m), i = mod(Math.round(cy) + oy, H) * W + mod(Math.round(cx) + ox, W);
      if (h > Hh.d[i]) { Hh.d[i] = h; own[i] = id; }
    }
  };
  let id = 1;
  for (let k = 0; k < 46; k++) stamp(rng() * W, rng() * H, rng.range(1.0, 2.1) / px, rng.range(0.08, 0.2), id++);
  for (let k = 0; k < 230; k++) stamp(rng() * W, rng() * H, rng.range(0.3, 0.85) / px, rng.range(0.035, 0.09), id++);
  for (let k = 0; k < 900; k++) stamp(rng() * W, rng() * H, rng.range(0.09, 0.28) / px, rng.range(0.01, 0.03), id++);
  const alb = new Float32Array(W * H * 3), rough = new F(W, H);
  for (let i = 0; i < W * H; i++) {
    Hh.d[i] += (rid.d[i] - 0.5) * 0.016 + nMid.d[i] * 0.005 + nHi.d[i] * 0.0022;
    const tone = ihash(own[i], 5, s) - 0.5, film = smooth(-0.2, 0.3, pat.d[i]);
    const m = 1 + 0.09 * tone + 0.07 * bandN.d[i] + 0.04 * nLow.d[i] + 0.035 * nMid.d[i] + 0.02 * nHi.d[i] - 0.09 * film + 0.05 * (rid.d[i] - 0.5);
    const warm = tone * 0.05 + bandN.d[i] * 0.06 + pat.d[i] * 0.03;
    const lid = wLich.id.d[i], lich = lid > 0.9 ? smooth(0.42, 0.2, wLich.f1.d[i] + nHi.d[i] * 0.3) * 0.3 * smooth(0.9, 1, lid) : 0, LC = [0.5, 0.51, 0.4];
    const c = [BASE[0] * m * (1 + warm), BASE[1] * m, BASE[2] * m * (1 - warm * 1.6)];
    for (let q = 0; q < 3; q++) alb[i * 3 + q] = mix(c[q], LC[q], lich);
    rough.d[i] = clamp(0.9 + 0.03 * nMid.d[i] + 0.03 * nHi.d[i], 0.84, 0.95);
  }
  const set = { w: W, h: H, tile: [TILE, TILE], alb, height: Hh, rough }, DIRT = [0.6, 0.57, 0.52];
  set.post = (ao) => { const hb = blur(Hh, 0.05 / px); for (let i = 0; i < W * H; i++) { const k = (1 - ao.d[i]) * 0.9, hi = 1 + 0.08 * clamp((Hh.d[i] - hb.d[i]) / 0.012); for (let c = 0; c < 3; c++) alb[i * 3 + c] *= (1 - k * (1 - DIRT[c])) * hi; } };
  return finish('rock', set, { nScale: 0.8, ao: { r1: 0.03, d1: 0.03, r2: 0.12, d2: 0.08, k1: 0.5, k2: 0.45 }, lit: { wall: true } });
}

// ---------------------------------------------------------------- marbles
/** Returns {alb, rough, Hh} for a polished marble. kind: 'w' (white, grey + gold veins) or 'd' (green-black, pale veins). */
function marbleFields(W, H, kind, seed) {
  const s = seed * 100, white = kind === 'w';
  const wx = fbmField(W, H, 3, { oct: 4, gain: 0.55, seed: s + 1 }), wy = fbmField(W, H, 3, { oct: 4, gain: 0.55, seed: s + 2 });
  const v1 = fbmField(W, H, 4, { oct: 5, gain: 0.55, seed: s + 3 }), v2 = fbmField(W, H, 7, { oct: 4, gain: 0.5, seed: s + 4 }), v3 = fbmField(W, H, 11, { oct: 4, gain: 0.5, seed: s + 5 });
  const cloud = fbmField(W, H, 3, { oct: 5, gain: 0.6, seed: s + 6 }), cloudB = fbmField(W, H, 9, { oct: 4, gain: 0.55, seed: s + 7 }), nHi = fbmField(W, H, 220, { oct: 2, seed: s + 8 });
  const scA = fbmField(W, H, 30, { cy: 420, oct: 1, seed: s + 9 }), scB = fbmField(W, H, 420, { cy: 30, oct: 1, seed: s + 10 }), dull = fbmField(W, H, 5, { oct: 3, seed: s + 11 });
  const alb = new Float32Array(W * H * 3), rough = new F(W, H), Hh = new F(W, H);
  const A = white ? hex('#ece7dd') : hex('#252c28'), V = white ? hex('#8f9193') : hex('#c9d2c2'), G = white ? hex('#c2a467') : hex('#3e5646');
  for (let i = 0; i < W * H; i++) {
    const x = i % W, y = (i / W) | 0, ox = wx.d[i] * W * 0.09, oy = wy.d[i] * H * 0.09;
    // veins: zero-crossings of warped noise, a few bold, many faint
    const a = v1.sample(x + ox, y + oy), b = v2.sample(x - oy * 0.7, y + ox * 0.7), c = v3.sample(x + ox * 0.4, y - oy * 0.4);
    const bold = (1 - smooth(0, white ? 0.035 : 0.014, Math.abs(a))) * smooth(-0.15, 0.2, cloud.d[i]);
    const fine = (1 - smooth(0, 0.022, Math.abs(b))) * 0.55 + (1 - smooth(0, 0.016, Math.abs(c))) * 0.3;
    const halo = (1 - smooth(0, 0.16, Math.abs(a))) * 0.5;
    const vein = white ? clamp(bold + fine * 0.6) : clamp(bold * 0.5 * smooth(0.05, 0.35, cloudB.d[i] + 0.2) + fine * 0.22), gold = white ? (1 - smooth(0, 0.03, Math.abs(c + 0.18))) * smooth(0.05, 0.3, cloud.d[i]) : smooth(0, 0.35, cloudB.d[i] + cloud.d[i] * 0.5);
    const cl = white ? 1 - 0.06 * smooth(-0.3, 0.4, cloud.d[i]) - 0.025 * cloudB.d[i] - 0.07 * halo : 1 + 0.22 * cloudB.d[i] + 0.1 * cloud.d[i];
    for (let q = 0; q < 3; q++) {
      let col = A[q] * cl;
      if (white) { col = mix(col, V[q], vein * 0.6); col = mix(col, G[q], gold * 0.45); }
      else { col = mix(col, G[q], gold * 0.5); col = mix(col, V[q], vein * 0.5); }
      alb[i * 3 + q] = col * (1 + 0.012 * nHi.d[i]);
    }
    const scr = Math.max(smooth(0.45, 0.62, scA.d[i]), smooth(0.45, 0.62, scB.d[i]));
    rough.d[i] = clamp((white ? 0.17 : 0.15) + 0.045 * smooth(-0.2, 0.4, dull.d[i]) + 0.06 * scr + 0.03 * vein + 0.01 * nHi.d[i], 0.12, 0.25);
    Hh.d[i] = -vein * 0.00004 - scr * 0.000012 + dull.d[i] * 0.00003;
  }
  return { alb, rough, Hh };
}
function marble(name, kind, seed) {
  const W = 1024, H = 1024, m = marbleFields(W, H, kind, seed);
  return finish(name, { w: W, h: H, tile: [3, 3], alb: m.alb, height: m.Hh, rough: m.rough }, { nScale: 1, ao: false });
}
export const marble_w = () => marble('marble_w', 'w', 81);
export const marble_d = () => marble('marble_d', 'd', 82);

export function marble_chk(size = 1024, seed = 83) {
  const W = size, H = size, TILE = 3, px = TILE / W, rng = RNG(seed), s = seed * 100, N = 4, cell = W / N;
  const mw = marbleFields(W, H, 'w', 84), md = marbleFields(W, H, 'd', 85);
  const BRASS = hex('#b08f4d'), strip = 0.006 / px;                                    // half width of the 12 mm inlay
  const slabs = []; for (let k = 0; k < N * N; k++) slabs.push({ ox: rng.int(0, W - 1), oy: rng.int(0, H - 1), rot: rng.int(0, 3), flip: rng.chance(0.5), tx: rng.range(-1, 1), ty: rng.range(-1, 1), val: 1 + rng.range(-0.03, 0.03), dr: rng.range(-0.012, 0.012) });
  const scr = fbmField(W, H, 300, { cy: 24, oct: 1, seed: s + 1 }), nHi = fbmField(W, H, 256, { oct: 2, seed: s + 2 }), wearN = fbmField(W, H, 3, { oct: 3, seed: s + 3 });
  const alb = new Float32Array(W * H * 3), rough = new F(W, H), metal = new F(W, H), Hh = new F(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, cx = Math.floor(x / cell), cy = Math.floor(y / cell), sl = slabs[cy * N + cx], dark = (cx + cy) & 1;
    const lx = x + 0.5 - cx * cell, ly = y + 0.5 - cy * cell, dEdge = Math.min(lx, cell - lx, ly, cell - ly);
    // each slab is its own piece of stone: private offset, rotation and mirror, so no vein runs on into its neighbour
    let u = lx, v = ly; if (sl.flip) u = cell - u; for (let r = 0; r < sl.rot; r++) { const t = u; u = v; v = cell - t; }
    const src = dark ? md : mw, j = mod(Math.floor(v) + sl.oy, H) * W + mod(Math.floor(u) + sl.ox, W);
    const wear = smooth(-0.1, 0.35, wearN.d[i]);
    if (dEdge < strip) {       // brass inlay, with a hairline shadow where it meets the marble
      const edge = smooth(strip, strip - 1.2, dEdge), k = 1 + 0.06 * scr.d[i] + 0.05 * nHi.d[i];
      for (let c = 0; c < 3; c++) alb[i * 3 + c] = BRASS[c] * k * (0.55 + 0.45 * edge);
      metal.d[i] = edge > 0.5 ? 1 : 0; rough.d[i] = clamp(0.3 + 0.08 * scr.d[i] + 0.08 * wear + 0.25 * (1 - edge), 0.22, 0.6); Hh.d[i] = 0.00012 * edge - 0.0002 * (1 - edge);
    } else {
      for (let c = 0; c < 3; c++) alb[i * 3 + c] = src.alb[j * 3 + c] * sl.val;
      rough.d[i] = clamp(src.rough.d[j] + sl.dr + 0.05 * wear, 0.1, 0.3);
      Hh.d[i] = src.Hh.d[j] + (sl.tx * (lx / cell - 0.5) + sl.ty * (ly / cell - 0.5)) * 0.00035;          // each slab sits a hair out of true
    }
  }
  return finish('marble_chk', { w: W, h: H, tile: [TILE, TILE], alb, height: Hh, rough, metal }, { nScale: 1, ao: false });
}

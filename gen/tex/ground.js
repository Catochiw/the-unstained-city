// Landscape and small things: grass, dirt, bark, rope, hay, wax, ember, plus two shader helper textures.
import { RNG } from '../lib/math.js';
import { F, clamp, mix, smooth, hex, mod, ihash, fbmField, worleyField, blur, normalFromHeight, writeNormal, writePNGRaw } from './img.js';
import { finish, TEX } from './finish.js';

/** Paint short strokes (blades, straws) into colour + height buffers, later ones on top. All wrap. */
function strokes(W, H, n, rng, o, alb, Hh, cover) {
  for (let k = 0; k < n; k++) {
    const t = k / n, x0 = rng() * W, y0 = rng() * H, ang = o.dir(rng, x0, y0), len = o.len(rng), wd = o.width(rng), col = o.col(rng, x0, y0), bend = rng.range(-o.bend, o.bend), lift = o.lift(rng, t);
    const steps = Math.max(2, Math.ceil(len));
    for (let q = 0; q <= steps; q++) {
      const f = q / steps, a = ang + bend * f, px = x0 + Math.cos(a) * len * f, py = y0 + Math.sin(a) * len * f, w = wd * (o.taper ? 1 - f * 0.85 : 1), sh = 0.72 + 0.28 * f, hh = lift * (0.35 + 0.65 * f);
      const r = Math.ceil(w);
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        const dd = Math.hypot(dx, dy); if (dd > w + 0.5) continue;
        const i = mod(Math.round(py) + dy, H) * W + mod(Math.round(px) + dx, W), a2 = clamp(w + 0.5 - dd) * 0.9, hv = hh * (1 - (dd / (w + 0.5)) ** 2 * 0.6);
        if (hv < Hh.d[i] - 0.0004) continue;                       // stays under what already lies on top
        for (let c = 0; c < 3; c++) alb[i * 3 + c] = mix(alb[i * 3 + c], col[c] * sh, a2);
        Hh.d[i] = Math.max(Hh.d[i], hv); if (cover) cover[i] = Math.max(cover[i], a2);
      }
    }
  }
}

// ---------------------------------------------------------------- grass (short rough turf from above)
export function grass(size = 1024, seed = 401) {
  const W = size, H = size, TILE = 4, rng = RNG(seed), s = seed * 100;
  const nLow = fbmField(W, H, 5, { oct: 4, gain: 0.55, seed: s + 1 }), nMid = fbmField(W, H, 30, { oct: 3, seed: s + 2 }), nHi = fbmField(W, H, 256, { oct: 2, seed: s + 3 }), flow = fbmField(W, H, 3, { oct: 2, seed: s + 4 }), dry = fbmField(W, H, 8, { oct: 4, gain: 0.6, seed: s + 5 });
  const SOIL = hex('#4a3d2c'), alb = new Float32Array(W * H * 3), Hh = new F(W, H), cover = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) { const k = 1 + 0.2 * nMid.d[i] + 0.15 * nHi.d[i]; for (let c = 0; c < 3; c++) alb[i * 3 + c] = SOIL[c] * k; Hh.d[i] = nMid.d[i] * 0.002; }
  const G = [hex('#4f5e2a'), hex('#5c6a2f'), hex('#45552a'), hex('#6a7436'), hex('#566031')], D = [hex('#8b8048'), hex('#9c8d55'), hex('#7a7340')], DARK = hex('#33401f');
  strokes(W, H, 230000, rng, {
    dir: (r, x, y) => flow.at(Math.round(x), Math.round(y)) * 2.2 + r.range(-1.3, 1.3) + 0.6, len: (r) => r.range(5, 15), width: (r) => r.range(0.55, 1.15), bend: 0.7, taper: true,
    lift: (r, t) => 0.004 + 0.02 * t + r.range(0, 0.006),
    col: (r, x, y) => { const i = mod(Math.round(y), H) * W + mod(Math.round(x), W), dq = dry.d[i] * 0.6 + r.range(-0.3, 0.3), c = dq > 0.24 ? r.pick(D) : nLow.d[i] + r.range(-0.3, 0.3) < -0.2 ? DARK : r.pick(G), v = 1 + r.range(-0.16, 0.16) + 0.12 * nLow.d[i]; return [c[0] * v, c[1] * v, c[2] * v]; },
  }, alb, Hh, cover);
  const rough = F.gen(W, H, (x, y) => clamp(0.86 + 0.06 * nHi.d[y * W + x] - 0.05 * cover[y * W + x], 0.78, 0.95));
  return finish('grass', { w: W, h: H, tile: [TILE, TILE], alb, height: Hh, rough }, { nScale: 0.55, ao: { r1: 0.008, d1: 0.008, r2: 0.03, d2: 0.02, k1: 0.5, k2: 0.4 } });
}

// ---------------------------------------------------------------- dirt (packed earth, small stones)
export function dirt(size = 1024, seed = 402) {
  const W = size, H = size, TILE = 3, px = TILE / W, s = seed * 100, BASE = hex('#6f5d46');
  const nLow = fbmField(W, H, 4, { oct: 4, gain: 0.55, seed: s + 1 }), nMid = fbmField(W, H, 26, { oct: 4, gain: 0.55, seed: s + 2 }), nHi = fbmField(W, H, 256, { oct: 2, seed: s + 3 }), damp = fbmField(W, H, 6, { oct: 4, gain: 0.6, seed: s + 4 });
  const rut = fbmField(W, H, 3, { cy: 14, oct: 3, seed: s + 5 }), crk = fbmField(W, H, 9, { oct: 3, gain: 0.5, seed: s + 6 });
  const wS = worleyField(W, H, 34, 34, s + 7, 1, { offset: true }), wS2 = worleyField(W, H, 80, 80, s + 8), wG = worleyField(W, H, 260, 260, s + 9);
  const Hh = new F(W, H), alb = new Float32Array(W * H * 3), rough = new F(W, H);
  const STONE = [hex('#857b68'), hex('#787062'), hex('#8c806a'), hex('#6d665a')];
  for (let i = 0; i < W * H; i++) {
    const x = i % W, y = (i / W) | 0;
    // stones: few, clustered, mostly small, pressed into the earth and dusted with it
    const clus = smooth(-0.05, 0.3, nLow.d[i] + damp.d[i] * 0.4);
    const a = wS.id.d[i], has = a > 0.93 - 0.2 * clus, rad = 0.14 + 0.3 * ihash(Math.floor(a * 9999), 1, 4) ** 2, sq = 1 + 0.5 * (ihash(Math.floor(a * 9999), 2, 4) - 0.5);
    const dS = Math.hypot(wS.dx.d[i] * sq, wS.dy.d[i] / sq) + nMid.d[i] * 0.05, st = has ? smooth(rad, rad - 0.045, dS) : 0, dome = has ? Math.sqrt(Math.max(0, 1 - (dS / rad) ** 2)) : 0;
    const b = wS2.id.d[i], st2 = b > 0.9 - 0.2 * clus ? smooth(0.26, 0.16, wS2.f1.d[i] + nHi.d[i] * 0.1) : 0, grit = wG.id.d[i] > 0.8 ? smooth(0.4, 0.2, wG.f1.d[i]) : 0;
    const crack = (1 - smooth(0, 0.012, Math.abs(crk.d[i]))) * smooth(0.0, 0.3, damp.d[i]) * (1 - st);
    Hh.d[i] = nLow.d[i] * 0.012 + rut.d[i] * 0.006 + nMid.d[i] * 0.004 + nHi.d[i] * 0.0009 + st * (0.002 + dome * 0.009 * (0.4 + ihash(Math.floor(a * 9999), 3, 4))) + st2 * 0.002 + grit * 0.0008 - crack * 0.003;
    const dm = smooth(-0.1, 0.35, damp.d[i]), k = 1 + 0.07 * nLow.d[i] + 0.06 * nMid.d[i] + 0.05 * nHi.d[i] - 0.14 * dm - 0.2 * crack;
    const SC = STONE[Math.floor(a * 9973) % 4], sv = 1 + 0.15 * (ihash(Math.floor(a * 9999), 5, 4) - 0.5) + 0.06 * nHi.d[i], S2 = STONE[Math.floor(b * 9973) % 4];
    for (let c = 0; c < 3; c++) { let v = BASE[c] * k * (c === 0 ? 1 + 0.03 * nLow.d[i] : 1); v = mix(v, S2[c], st2 * 0.7); v = mix(v, SC[c] * sv, st * (0.55 + 0.35 * dome)); v = mix(v, v * 1.18 + 0.006, grit * 0.5); alb[i * 3 + c] = v; }
    rough.d[i] = clamp(0.92 - 0.12 * st - 0.06 * st2 + 0.03 * nHi.d[i] - 0.05 * dm, 0.72, 0.96);
  }
  const set = { w: W, h: H, tile: [TILE, TILE], alb, height: Hh, rough }, DK = [0.62, 0.57, 0.5];
  set.post = (ao) => { for (let i = 0; i < W * H; i++) { const k = (1 - ao.d[i]) * 0.9; for (let c = 0; c < 3; c++) alb[i * 3 + c] *= 1 - k * (1 - DK[c]); } };
  return finish('dirt', set, { nScale: 1.1, ao: { r1: 0.008, d1: 0.006, r2: 0.03, d2: 0.016, k1: 0.5, k2: 0.4 } });
}

// ---------------------------------------------------------------- bark (old oak; furrows run along v)
export function bark(seed = 403) {
  const W = 512, H = 1024, s = seed * 100, RIDGE = hex('#675c4f'), FUR = hex('#29221b'), LICH = hex('#7d8468');
  // furrows are the zero-lines of tall, sideways-wandering noise: long seams that part and rejoin around flat-topped ridges
  const big = fbmField(W, H, 15, { cy: 5, oct: 2, gain: 0.45, seed: s + 1 }), small = fbmField(W, H, 34, { cy: 12, oct: 2, gain: 0.5, seed: s + 2 });
  // distance (px) to a field's zero-line: |n| / |grad n| — gives furrows of even width instead of blobs
  const zdist = (f, x, y) => { const n = f.sample(x, y), gx = (f.sample(x + 1, y) - f.sample(x - 1, y)) * 0.5, gy = (f.sample(x, y + 1) - f.sample(x, y - 1)) * 0.5; return Math.abs(n) / (Math.hypot(gx, gy) + 1e-5); };
  const wx = fbmField(W, H, 3, { cy: 7, oct: 3, seed: s + 3 }), crossN = fbmField(W, H, 5, { cy: 46, oct: 2, gain: 0.5, seed: s + 4 }), crossM = fbmField(W, H, 7, { cy: 12, oct: 2, seed: s + 5 });
  const plate = fbmField(W, H, 18, { cy: 12, oct: 3, gain: 0.55, seed: s + 6 }), fib = fbmField(W, H, 110, { cy: 10, oct: 2, seed: s + 7 }), nMid = fbmField(W, H, 30, { cy: 60, oct: 3, seed: s + 8 }), nHi = fbmField(W, H, 200, { cy: 400, oct: 2, seed: s + 9 }), moss = fbmField(W, H, 5, { cy: 10, oct: 4, gain: 0.6, seed: s + 10 });
  const Hh = new F(W, H), alb = new Float32Array(W * H * 3), rough = new F(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, sx = x + wx.d[i] * 46;
    const a = zdist(big, sx, y), b = zdist(small, sx + 17, y), wv = 1 + 0.5 * plate.d[i];
    const deep = smooth(1.2 * wv, 9 * wv, a), fine = smooth(0.6, 4.5, b), ridge = Math.min(deep, 0.4 + 0.6 * fine);
    const cross = (1 - smooth(0.8, 3.2, zdist(crossN, sx, y))) * smooth(0.02, 0.2, crossM.d[i]) * deep;                 // short breaks across a ridge
    const top = Math.pow(ridge, 0.55) * (1 - 0.5 * cross);
    Hh.d[i] = top * 0.012 + plate.d[i] * 0.0022 * ridge + fib.d[i] * 0.0007 * ridge + nMid.d[i] * 0.001 + nHi.d[i] * 0.0003;
    const k = 1 + 0.11 * plate.d[i] + 0.07 * nMid.d[i] + 0.05 * nHi.d[i] + 0.08 * fib.d[i], li = smooth(0.2, 0.5, moss.d[i]) * smooth(0.6, 1, top) * 0.35;
    for (let c = 0; c < 3; c++) alb[i * 3 + c] = mix(mix(FUR[c], RIDGE[c], smooth(0.1, 0.85, top)) * k, LICH[c], li);
    rough.d[i] = clamp(0.9 + 0.04 * nHi.d[i] - 0.05 * top, 0.82, 0.96);
  }
  return finish('bark', { w: W, h: H, tile: [1, 2], alb, height: Hh, rough }, { nScale: 0.9, ao: { r1: 0.006, d1: 0.008, r2: 0.02, d2: 0.014, k1: 0.5, k2: 0.5 }, lit: { wall: true } });
}

// ---------------------------------------------------------------- rope (twisted strands; either axis may run along the rope)
export function rope(seed = 404) {
  const W = 512, H = 512, s = seed * 100, A = hex('#93805a'), DK = hex('#4d4028');
  const nMid = fbmField(W, H, 20, { oct: 3, seed: s + 1 }), nHi = fbmField(W, H, 200, { oct: 2, seed: s + 2 }), wob = fbmField(W, H, 6, { oct: 2, seed: s + 3 });
  const Hh = new F(W, H), alb = new Float32Array(W * H * 3), rough = new F(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, u = (x + 0.5) / W, v = (y + 0.5) / H, st = u * 7 + v * 9 + wob.d[i] * 0.08, k = Math.floor(st), f = st - k;
    const round = Math.sqrt(Math.max(0, 1 - (f * 2 - 1) ** 2)), yarn = u * 9 * 5 - v * 7 * 5 + f * 3, fy = yarn - Math.floor(yarn), fibre = Math.sin((u * 63 - v * 49 + f * 2.5) * Math.PI * 2 * 3);
    Hh.d[i] = round * 0.004 + Math.sqrt(Math.max(0, 1 - (fy * 2 - 1) ** 2)) * 0.0008 * round + fibre * 0.00012 + nHi.d[i] * 0.00015;
    const tone = 1 + 0.1 * (ihash(mod(k, 16), 3, 1) - 0.5) + 0.06 * nMid.d[i] + 0.05 * fibre + 0.05 * nHi.d[i];
    for (let c = 0; c < 3; c++) alb[i * 3 + c] = mix(DK[c], A[c] * tone, smooth(0.0, 0.5, round));
    rough.d[i] = clamp(0.9 + 0.03 * nHi.d[i], 0.85, 0.95);
  }
  return finish('rope', { w: W, h: H, tile: [0.3, 0.3], alb, height: Hh, rough }, { nScale: 1.0, ao: { r1: 0.002, d1: 0.002, r2: 0.006, d2: 0.004, k1: 0.5, k2: 0.4 } });
}

// ---------------------------------------------------------------- hay
export function hay(seed = 405) {
  const W = 512, H = 512, rng = RNG(seed), s = seed * 100, nMid = fbmField(W, H, 20, { oct: 3, seed: s + 1 }), nHi = fbmField(W, H, 200, { oct: 2, seed: s + 2 });
  const SH = hex('#4f3f1f'), alb = new Float32Array(W * H * 3), Hh = new F(W, H);
  for (let i = 0; i < W * H; i++) { const k = 1 + 0.2 * nMid.d[i] + 0.15 * nHi.d[i]; for (let c = 0; c < 3; c++) alb[i * 3 + c] = SH[c] * k; }
  const S = [hex('#c2a55a'), hex('#b3954c'), hex('#cdb46c'), hex('#a3853f'), hex('#d2bd7e')];
  strokes(W, H, 14000, rng, { dir: (r) => r.gauss() * 0.42 + (r.chance(0.12) ? r.range(-1.5, 1.5) : 0), len: (r) => r.range(40, 150), width: (r) => r.range(0.7, 1.5), bend: 0.25, taper: false, lift: (r, t) => 0.003 + 0.022 * t + r.range(0, 0.004),
    col: (r) => { const c = r.pick(S), v = 1 + r.range(-0.18, 0.14); return [c[0] * v, c[1] * v, c[2] * v]; } }, alb, Hh, null);
  return finish('hay', { w: W, h: H, tile: [1, 1], alb, height: Hh, rough: F.gen(W, H, (x, y) => clamp(0.8 + 0.06 * nHi.d[y * W + x], 0.72, 0.9)) }, { nScale: 0.5, ao: { r1: 0.006, d1: 0.008, r2: 0.02, d2: 0.02, k1: 0.5, k2: 0.4 } });
}

// ---------------------------------------------------------------- wax
export function wax(seed = 406) {
  const W = 512, H = 512, s = seed * 100, A = hex('#eadfc4'), B = hex('#d9c49a');
  const drip = fbmField(W, H, 8, { cy: 2, oct: 2, gain: 0.5, seed: s + 1 }), dripB = fbmField(W, H, 16, { cy: 3, oct: 2, seed: s + 2 }), nLow = fbmField(W, H, 4, { oct: 3, seed: s + 3 }), nHi = fbmField(W, H, 200, { oct: 2, seed: s + 4 });
  const Hh = new F(W, H), alb = new Float32Array(W * H * 3), rough = new F(W, H);
  for (let i = 0; i < W * H; i++) {
    const d = smooth(0.05, 0.4, drip.d[i]) + 0.4 * smooth(0.1, 0.4, dripB.d[i]);
    Hh.d[i] = d * 0.0005 + nLow.d[i] * 0.0003 + nHi.d[i] * 0.00002;
    const k = 1 + 0.03 * nLow.d[i] + 0.015 * nHi.d[i];
    for (let c = 0; c < 3; c++) alb[i * 3 + c] = mix(A[c], B[c], clamp(0.3 + 0.35 * nLow.d[i] - 0.12 * d)) * k;     // thicker runs are paler, thin wax warmer
    rough.d[i] = clamp(0.42 + 0.08 * nLow.d[i] + 0.04 * nHi.d[i] - 0.05 * d, 0.32, 0.55);
  }
  return finish('wax', { w: W, h: H, tile: [0.3, 0.3], alb, height: Hh, rough }, { nScale: 1, ao: false });
}

// ---------------------------------------------------------------- ember (glowing coals) + emissive
export function ember(seed = 407) {
  const W = 512, H = 512, s = seed * 100, COAL = hex('#191513'), ASH = hex('#8a8580');
  const wC = worleyField(W, H, 9, 9, s + 1, 1, { f2: true, offset: true }), wF = worleyField(W, H, 30, 30, s + 2, 1, { f2: true });
  const nLow = fbmField(W, H, 3, { oct: 3, seed: s + 3 }), nMid = fbmField(W, H, 24, { oct: 3, seed: s + 4 }), nHi = fbmField(W, H, 200, { oct: 2, seed: s + 5 }), heat = fbmField(W, H, 4, { oct: 4, gain: 0.6, seed: s + 6 });
  const Hh = new F(W, H), alb = new Float32Array(W * H * 3), rough = new F(W, H), emis = new Float32Array(W * H * 3);
  const hsh = (id, k) => ihash(Math.floor(id * 65521), k, 9);
  for (let i = 0; i < W * H; i++) {
    const id = wC.id.d[i], edge = wC.f2.d[i] - wC.f1.d[i], gapW = 0.05 + 0.08 * hsh(id, 1), lump = smooth(gapW, gapW + 0.14, edge + nMid.d[i] * 0.06);
    const fr = wF.f2.d[i] - wF.f1.d[i], fract = smooth(0.05, 0.015, fr) * lump;                         // charcoal checks into little blocks
    Hh.d[i] = lump * (0.012 + 0.01 * hsh(id, 2)) + (wC.dx.d[i] * (hsh(id, 3) - 0.5) + wC.dy.d[i] * (hsh(id, 4) - 0.5)) * 0.012 * lump + nMid.d[i] * 0.001 - fract * 0.002 + nHi.d[i] * 0.0003;
    const hot = clamp(0.55 + 0.9 * heat.d[i] + 0.5 * (hsh(id, 5) - 0.5));                              // how hot this part of the bed is
    const ash = smooth(0.5, 0.9, lump) * smooth(0.25, 0.6, nMid.d[i] + 0.4 - hot * 0.5) * 0.6;
    const k = 1 + 0.2 * nMid.d[i] + 0.15 * nHi.d[i];
    for (let c = 0; c < 3; c++) alb[i * 3 + c] = mix(COAL[c] * k, ASH[c] * k, ash);
    // glow: brightest down in the gaps and in the checks, fading across the faces
    const g = clamp((1 - lump) * 1.0 + fract * 0.75 + smooth(0.45, 0.0, edge) * lump * 0.25) * hot * (1 - ash * 0.8), t = clamp(g * hot * 1.2);
    emis[i * 3] = clamp(g * 1.0); emis[i * 3 + 1] = clamp(g * (0.16 + 0.5 * t * t)); emis[i * 3 + 2] = clamp(g * 0.02 + 0.12 * t ** 4);
    rough.d[i] = clamp(0.92 - 0.1 * ash + 0.03 * nHi.d[i], 0.8, 0.97);
  }
  return finish('ember', { w: W, h: H, tile: [0.5, 0.5], alb, height: Hh, rough, emis }, { nScale: 0.9, ao: { r1: 0.006, d1: 0.008, r2: 0.02, d2: 0.016, k1: 0.5, k2: 0.5 } });
}

// ---------------------------------------------------------------- shader helpers
/** detail_n.png: fine stone-grain normal for close-up micro detail. noise_rgba.png: R low fbm, G mid fbm, B worley F1, A white-ish. */
export function helpers(seed = 408) {
  const W = 512, H = 512, s = seed * 100;
  const g1 = fbmField(W, H, 48, { oct: 4, gain: 0.6, seed: s + 1 }), g2 = fbmField(W, H, 128, { oct: 2, seed: s + 2 }), wP = worleyField(W, H, 70, 70, s + 3), wQ = worleyField(W, H, 150, 150, s + 4);
  const Hh = F.gen(W, H, (x, y) => { const i = y * W + x; return g1.d[i] * 0.00035 + g2.d[i] * 0.00018 - (wP.id.d[i] > 0.8 ? smooth(0.3, 0.08, wP.f1.d[i]) * 0.0005 : 0) - (wQ.id.d[i] > 0.85 ? smooth(0.35, 0.1, wQ.f1.d[i]) * 0.00022 : 0); });
  writeNormal(`${TEX}/detail_n.png`, W, H, normalFromHeight(Hh, 0.5 / W, 0.5 / W, 1.6));          // meant to repeat every ~0.5 m
  const lo = fbmField(W, H, 4, { oct: 4, gain: 0.55, seed: s + 5 }).norm01(), mid = fbmField(W, H, 16, { oct: 4, gain: 0.55, seed: s + 6 }).norm01(), wl = worleyField(W, H, 12, 12, s + 7), f1 = wl.f1.clone().norm01();
  const hi = blur(F.gen(W, H, (x, y) => ihash(x, y, s + 8)), 0.7), hb = blur(hi, 3); const blue = F.gen(W, H, (x, y) => hi.d[y * W + x] - hb.d[y * W + x]).norm01();
  const out = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H; i++) { out[i * 4] = Math.round(lo.d[i] * 255); out[i * 4 + 1] = Math.round(mid.d[i] * 255); out[i * 4 + 2] = Math.round(f1.d[i] * 255); out[i * 4 + 3] = Math.round(blue.d[i] * 255); }
  writePNGRaw(`${TEX}/noise_rgba.png`, W, H, out, 4);
  return { w: W, h: H, tile: [0.5, 0.5], maps: ['detail_n', 'noise_rgba'], mean: '-', roughMean: 0, helper: true };
}

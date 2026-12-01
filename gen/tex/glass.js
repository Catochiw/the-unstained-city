// Leaded glass: clear quarries, a 13th-century style grisaille-and-medallion lancet, and a rose.
// Albedo is the TRANSMITTED colour (what the light becomes passing through); cames are black lead with metalness 1.
import { F, clamp, mix, smooth, mod, ihash, fbmField, normalFromHeight } from './img.js';
import { finish } from './finish.js';

const COL = {
  ruby: [0.48, 0.028, 0.04], blue: [0.03, 0.09, 0.4], gold: [0.7, 0.47, 0.08], green: [0.05, 0.26, 0.1], murrey: [0.26, 0.06, 0.16],
  white: [0.57, 0.62, 0.51], amber: [0.63, 0.5, 0.24], pale: [0.48, 0.6, 0.62], clear: [0.63, 0.7, 0.66], clearA: [0.7, 0.68, 0.52], clearB: [0.55, 0.69, 0.71], void: [0, 0, 0],
};
const TAU = Math.PI * 2;
const hid = (...a) => { let h = 17; for (const v of a) h = (Math.imul(h, 31) + (v | 0)) | 0; return h; };

/**
 * fn(x, y, o): fills o.key (colour name), o.id (piece id), o.d (metres to the nearest came centre-line), o.paint (0..1 painted line).
 * x,y are in the design's own units; `unit` converts them to metres for relief and came width; cameHalf in design units.
 */
function leaded(name, W, H, tile, ext, fn, opt) {
  const s = opt.seed * 100, cameHalf = opt.cameHalf;
  const streak = fbmField(W, H, 4, { cy: 40, oct: 3, gain: 0.6, seed: s + 1 }), streakB = fbmField(W, H, 40, { cy: 4, oct: 3, gain: 0.6, seed: s + 2 }), cloud = fbmField(W, H, 6, { oct: 4, gain: 0.55, seed: s + 3 });
  const rip = fbmField(W, H, 24, { oct: 3, seed: s + 4 }), nHi = fbmField(W, H, 200, { oct: 2, seed: s + 5 }), dirt = fbmField(W, H, 9, { oct: 4, gain: 0.6, seed: s + 6 });
  const alb = new Float32Array(W * H * 3), rough = new F(W, H), metal = new F(W, H), Hh = new F(W, H), o = { key: 'white', id: 0, d: 1, paint: 0 };
  const TX = new Float32Array(W * H), TY = new Float32Array(W * H);
  const aa = (ext[2] - ext[0]) / W * 0.7;                          // anti-alias width in design units
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, xd = ext[0] + (x + 0.5) / W * (ext[2] - ext[0]), yd = ext[1] + (y + 0.5) / H * (ext[3] - ext[1]);
    o.key = 'white'; o.id = 0; o.d = 1; o.paint = 0; fn(xd, yd, o);
    if (o.key === 'void') { rough.d[i] = 1; Hh.d[i] = 0; continue; }
    const base = COL[o.key], h1 = ihash(o.id, 1, 5), h2 = ihash(o.id, 2, 5), h3 = ihash(o.id, 3, 5), ang = h3 * TAU;
    const came = smooth(cameHalf + aa, cameHalf - aa, o.d);
    // pot-metal glass: every piece its own depth of colour, streaked along the way it was blown
    const st = (h2 < 0.5 ? streak.d[i] : streakB.d[i]), tone = (0.78 + 0.44 * h1) * (1 + 0.22 * st + 0.1 * cloud.d[i]);
    const matt = 0.62 + 0.38 * smooth(cameHalf, cameHalf + opt.matt, o.d);          // paint and grime shade the edges of each piece
    const grime = smooth(0.0, 0.5, dirt.d[i] + (1 - matt) * 0.4) * opt.grime;
    const pit = ihash(x, y, 77) > 0.9985 ? 0.5 : 1, k = tone * matt * (1 - 0.82 * clamp(o.paint)) * (1 - 0.45 * grime) * pit;
    TX[i] = Math.cos(ang) * (0.3 + 0.7 * h1) * opt.tilt * (1 - came); TY[i] = Math.sin(ang) * (0.3 + 0.7 * h1) * opt.tilt * (1 - came);
    for (let c = 0; c < 3; c++) alb[i * 3 + c] = mix(clamp(base[c] * k + (o.key === 'ruby' || o.key === 'blue' ? 0 : 0.012 * nHi.d[i])), 0.012, came);
    metal.d[i] = came > 0.5 ? 1 : 0;
    rough.d[i] = mix(clamp(opt.rough + 0.07 * grime + 0.05 * clamp(o.paint) + 0.03 * nHi.d[i] + 0.04 * (h3 - 0.5), 0.08, 0.4), 0.62, came);
    Hh.d[i] = mix(rip.d[i] * opt.ripple + cloud.d[i] * opt.ripple * 2, 0.0013, came);
  }
  // every piece sits at its own slight angle in the leads: add that straight to the normal
  const nrm = normalFromHeight(Hh, opt.phys, opt.phys, 1);
  for (let i = 0; i < W * H; i++) { const nx = nrm[i * 3] + TX[i], ny = nrm[i * 3 + 1] + TY[i], nz = nrm[i * 3 + 2], l = 1 / Math.hypot(nx, ny, nz); nrm[i * 3] = nx * l; nrm[i * 3 + 1] = ny * l; nrm[i * 3 + 2] = nz * l; }
  return finish(name, { w: W, h: H, tile, alb, height: Hh, nrm, rough, metal }, { nScale: 1, ao: { r1: 0.004, d1: 0.004, r2: 0.012, d2: 0.006, k1: 0.3, k2: 0.2 }, lit: opt.lit });
}

// ---------------------------------------------------------------- clear leaded quarries
export function glass() {
  const SX = 0.125, SY = 0.2, G = Math.hypot(1 / SX, 1 / SY);
  return leaded('glass', 512, 512, [1, 1], [0, 0, 1, 1], (x, y, o) => {
    const s = x / SX + y / SY, t = x / SX - y / SY, is = Math.floor(s), it = Math.floor(t), fs = s - is, ft = t - it;
    o.d = Math.min(fs, 1 - fs, ft, 1 - ft) / G;
    const id = hid(mod(is + it, 16), mod(is - it, 10)), h = ihash(id, 9, 3);
    o.id = id; o.key = h < 0.68 ? 'clear' : h < 0.84 ? 'clearA' : 'clearB';
  }, { seed: 301, cameHalf: 0.004, phys: 1 / 512, matt: 0.01, grime: 0.5, rough: 0.13, tilt: 0.03, ripple: 0.00025, lit: {} });
}

// ---------------------------------------------------------------- stained lancet (1 m × 2 m, tiles vertically)
const line = (d, w) => smooth(w, w * 0.45, Math.abs(d));
function stainedFn(x, y, o) {
  let dc = 1e9; const B = (d) => { d = Math.abs(d); if (d < dc) dc = d; };
  const xs = Math.min(x, 1 - x), right = x > 0.5 ? 1 : 0;
  B(xs + 0.002);
  if (xs < 0.022) {                                                   // white edge fillet
    const t = mod(y + right * 0.07, 0.25); B(xs - 0.022); B(Math.min(t, 0.25 - t)); o.key = 'white'; o.id = hid(1, right, Math.floor((y + right * 0.07) / 0.25));
  } else if (xs < 0.115) {                                            // border: ruby and blue blocks with gold squares between
    B(xs - 0.022); B(xs - 0.115);
    const yy = y + right * 0.125, t = mod(yy, 0.25), seg = t < 0.095 ? 0 : t < 0.125 ? 1 : t < 0.22 ? 2 : 3, n = Math.floor(yy / 0.25);
    B(t); B(t - 0.095); B(t - 0.125); B(t - 0.22); B(t - 0.25);
    o.key = seg === 0 ? 'ruby' : seg === 2 ? 'blue' : 'gold'; o.id = hid(2, right, mod(n, 8), seg);
    const lx = xs - 0.0685;
    if (seg === 0 || seg === 2) {                                     // painted quatrefoil with a dot
      const ly = t - (seg === 0 ? 0.0475 : 0.1725), q = Math.min(Math.hypot(Math.abs(lx) - 0.013, ly), Math.hypot(lx, Math.abs(ly) - 0.013)) - 0.0125;
      o.paint = Math.max(line(q, 0.0016), smooth(0.0045, 0.003, Math.hypot(lx, ly)), line(Math.max(Math.abs(lx) - 0.036, Math.abs(ly) - 0.038), 0.0014));
    } else { const ly = t - (seg === 1 ? 0.11 : 0.235); o.paint = Math.max(line(Math.abs(lx) - Math.abs(ly), 0.0014) * smooth(0.012, 0.01, Math.max(Math.abs(lx), Math.abs(ly))), line(Math.hypot(lx, ly) - 0.009, 0.0013)); }
  } else {
    B(xs - 0.115);
    const yw = mod(y, 2), which = yw < 1 ? 0 : 1, dx = x - 0.5, dy = yw - (which ? 1.5 : 0.5), r = Math.hypot(dx, dy), th = Math.atan2(dy, dx) + Math.PI;
    const sd = which === 0 ? Math.min(r - 0.15, Math.hypot(Math.abs(dx) - 0.135, dy) - 0.135, Math.hypot(dx, Math.abs(dy) - 0.135) - 0.135) : r - 0.27;
    if (sd < 0) {
      B(sd);
      if (sd > -0.03) {                                               // pearled band
        const n = which ? 36 : 40, a = th / TAU * n, k = Math.round(a), fa = a - k, arc = TAU * Math.max(r, 0.05) / n, dP = Math.hypot(sd + 0.015, fa * arc) - 0.0088;
        B(sd + 0.03);
        if (dP < 0) { o.key = 'white'; o.id = hid(3, which, mod(k, n)); B(dP); } else { o.key = which ? 'blue' : 'ruby'; o.id = hid(4, which, Math.floor(a) % n); B(dP); B((0.5 - Math.abs(fa)) * arc); }
      } else if (which === 0) {                                       // quatrefoil: rosette within four lobes
        B(sd + 0.03);
        if (r < 0.04) { o.key = 'gold'; o.id = hid(5, 0); B(r - 0.04); o.paint = Math.max(line(r - 0.026, 0.0014), smooth(0.008, 0.006, r)); }
        else if (r < 0.115) { const a = th / TAU * 8, k = Math.floor(a), f = a - k; B(r - 0.04); B(r - 0.115); B(Math.min(f, 1 - f) * TAU * r / 8); o.key = k % 2 ? 'ruby' : 'blue'; o.id = hid(6, k); o.paint = line((f - 0.5) * TAU * r / 8, 0.0012) * smooth(0.05, 0.06, r) * smooth(0.105, 0.095, r); }
        else {
          B(r - 0.115);
          const dl = Math.min(Math.hypot(Math.abs(dx) - 0.165, dy), Math.hypot(dx, Math.abs(dy) - 0.165));
          if (dl < 0.042) { B(dl - 0.042); if (dl < 0.017) { o.key = 'ruby'; B(dl - 0.017); } else { o.key = 'gold'; B(dl - 0.017); o.paint = line(dl - 0.03, 0.0013); } o.id = hid(7, dx > Math.abs(dy) ? 0 : dx < -Math.abs(dy) ? 1 : dy > 0 ? 2 : 3, dl < 0.017 ? 1 : 0); }
          else { const a = th / TAU * 8 + 0.5, k = Math.floor(a), f = a - k; B(Math.min(f, 1 - f) * TAU * r / 8); o.key = k % 2 ? 'green' : 'murrey'; o.id = hid(8, k % 8); }
        }
      } else {                                                        // roundel: a ring of twelve, then a gold lozenge on blue
        B(sd + 0.03);
        if (r > 0.165) { const a = th / TAU * 12, k = Math.floor(a), f = a - k; B(r - 0.165); B(Math.min(f, 1 - f) * TAU * r / 12); o.key = k % 2 ? 'ruby' : 'gold'; o.id = hid(9, k); o.paint = k % 2 ? 0 : line(Math.hypot((f - 0.5) * TAU * r / 12, r - 0.2025) - 0.012, 0.0013); }
        else {
          B(r - 0.165);
          const L = (Math.abs(dx) + Math.abs(dy) - 0.135) * Math.SQRT1_2;
          if (L < 0) { B(L); if (r < 0.045) { B(r - 0.045); if (r < 0.017) { o.key = 'white'; B(r - 0.017); o.id = hid(10, 2); } else { o.key = 'ruby'; B(r - 0.017); o.id = hid(10, 1); } } else { o.key = 'gold'; B(r - 0.045); o.id = hid(10, 0); o.paint = line(L + 0.016, 0.0013); } }
          else { B(L); B(dx); B(dy); o.key = 'blue'; o.id = hid(11, dx > 0 ? 1 : 0, dy > 0 ? 1 : 0); o.paint = line(r - 0.14, 0.0013); }
        }
      }
    } else {                                                          // grisaille quarries, a column of coloured lozenges down the middle
      B(sd);
      const SX = 0.77 / 6, SY = 0.2, G = Math.hypot(1 / SX, 1 / SY), s = dx / SX + y / SY, t = dx / SX - y / SY, is = Math.floor(s), it = Math.floor(t), fs = s - is, ft = t - it;
      const dl = Math.min(fs, 1 - fs, ft, 1 - ft) / G; B(dl);
      const id = hid(12, is + it, mod(is - it, 20)), h = ihash(id, 4, 8);
      if (is + it === -1) o.key = (mod(is - it - 1, 4) < 2) ? 'ruby' : 'blue'; else o.key = h < 0.7 ? 'white' : h < 0.86 ? 'amber' : 'pale';
      o.id = id;
      const ls = fs - 0.5, lt = ft - 0.5, mx = SX * (ls + lt) / 2, my = SY * (ls - lt) / 2;
      const petalY = Math.hypot(mx / 0.0085, (Math.abs(my) - 0.03) / 0.017) - 1, petalX = Math.hypot((Math.abs(mx) - 0.021) / 0.012, my / 0.0065) - 1;
      o.paint = Math.max(line(dl - 0.0105, 0.0011), line(Math.hypot(mx, my) - 0.0085, 0.0012), line(petalY * 0.011, 0.0012), line(petalX * 0.008, 0.0012));
    }
  }
  o.d = dc;
}
export const stained = () => leaded('stained', 1024, 2048, [1, 2], [0, 0, 1, 2], stainedFn, { seed: 302, cameHalf: 0.0036, phys: 1 / 1024, matt: 0.014, grime: 0.55, rough: 0.2, tilt: 0.03, ripple: 0.0002, lit: { transmit: true } });

// ---------------------------------------------------------------- rose (radial, 12-fold)
function roseFn(x, y, o) {
  const r = Math.hypot(x, y);
  if (r > 1.004) { o.key = 'void'; return; }
  let dc = 1e9; const B = (d) => { d = Math.abs(d); if (d < dc) dc = d; };
  const th = Math.atan2(y, x) + Math.PI;
  B(r - 1.004);
  /** sector frame: returns [xs (along the axis), ys (across), index]; n sectors, axis through the middle of each */
  const sector = (n) => { const a = th / TAU * n, k = Math.floor(a), ph = (a - k - 0.5) * TAU / n; return [r * Math.cos(ph), r * Math.sin(ph), k, (TAU / n / 2 - Math.abs(ph))]; };
  /** quatrefoil medallion at (cx, 0) in a sector frame */
  const medallion = (xs, ys, cx, R, code, k) => {
    const ux = xs - cx, sd = Math.min(Math.hypot(ux, ys) - R, Math.hypot(Math.abs(ux) - R * 0.9, ys) - R * 0.9, Math.hypot(ux, Math.abs(ys) - R * 0.9) - R * 0.9);
    if (sd >= 0) return sd;
    B(sd); const rr = Math.hypot(ux, ys), band = R * 0.28;
    if (sd > -band) { B(sd + band); o.key = 'white'; const q = Math.floor((Math.atan2(ys, ux) + Math.PI) / TAU * 8); B((Math.abs(Math.abs(ux) - Math.abs(ys))) * Math.SQRT1_2); o.id = hid(code, k, 20 + q); o.paint = line(sd + band * 0.5, 0.0011) * 0.8; }
    else if (rr < R * 0.42) { B(sd + band); B(rr - R * 0.42); o.key = 'gold'; o.id = hid(code, k, 30); o.paint = line(rr - R * 0.25, 0.0011); }
    else { B(sd + band); B(rr - R * 0.42); B(ux); B(ys); const q = (ux > 0 ? 1 : 0) + (ys > 0 ? 2 : 0); o.key = (q === 0 || q === 3) ? (code % 2 ? 'blue' : 'ruby') : 'green'; o.id = hid(code, k, 40 + q); }
    return sd;
  };
  /** mosaic diaper: ground cells crossed by strips with a small square at each crossing */
  const diaper = (xs, ys, c, ground, strip, knot, code, k) => {
    const a = (xs + ys) / c, b = (xs - ys) / c, ia = Math.round(a), ib = Math.round(b), fa = Math.abs(a - ia), fb = Math.abs(b - ib), w = 0.17, m = c * Math.SQRT1_2;
    B((fa - w) * m); B((fb - w) * m);
    if (fa < w && fb < w) { o.key = knot; o.id = hid(code, k, ia, ib, 1); }
    else if (fa < w || fb < w) { o.key = strip; o.id = hid(code, k, fa < w ? ia : Math.floor(a), fa < w ? Math.floor(b) : ib, 2); B((fa < w ? 0.5 - fb : 0.5 - fa) * m); }
    else { o.key = ground; o.id = hid(code, k, Math.floor(a), Math.floor(b), 3); }
  };
  if (r > 0.965) { const a = th / TAU * 48; B(r - 0.965); B((0.5 - Math.abs(a - Math.floor(a) - 0.5)) * TAU * r / 48); o.key = 'white'; o.id = hid(1, Math.floor(a)); }
  else if (r > 0.885) {                                              // border: ruby and blue blocks, a pearl at every joint
    const a = th / TAU * 48, k = Math.floor(a), f = a - k, arc = TAU * r / 48, dP = Math.hypot(r - 0.925, (0.5 - Math.abs(f - 0.5)) * arc) - 0.0155;
    B(r - 0.965); B(r - 0.885);
    if (dP < 0) { o.key = 'white'; o.id = hid(2, Math.round(a) % 48); B(dP); o.paint = line(dP + 0.006, 0.001); }
    else { B(dP); B((0.5 - Math.abs(f - 0.5)) * arc); o.key = k % 2 ? 'ruby' : 'blue'; o.id = hid(3, k); o.paint = line(Math.hypot((f - 0.5) * arc, r - 0.925) - 0.012, 0.0011); }
  } else if (r > 0.535) {                                            // 24 outer lights: blue mosaic, a medallion in each
    const [xs, ys, k, ed] = sector(24), de = Math.min(r * Math.sin(Math.max(ed, 0)), r - 0.535, 0.885 - r);
    B(r - 0.885); B(r - 0.535); B(r * Math.sin(Math.max(ed, 0)));
    if (de < 0.011) { B(de - 0.011); const q = Math.floor(r / 0.05); B((mod(r, 0.05) < 0.025 ? mod(r, 0.05) : 0.05 - mod(r, 0.05))); o.key = 'white'; o.id = hid(4, k, q, ys > 0 ? 1 : 0, r - 0.535 < 0.011 ? 2 : 0.885 - r < 0.011 ? 3 : 0); }
    else { B(de - 0.011); const ms = medallion(xs, ys, 0.71, 0.043, 5, k); if (ms >= 0) { B(ms); diaper(xs, ys, 0.031, 'blue', 'ruby', 'gold', 6, k); } }
  } else if (r > 0.47) {                                             // ring of roundels
    const a = th / TAU * 24 - 0.5, k = Math.round(a), f = a - k, dR = Math.hypot(r - 0.5025, f * TAU * r / 24) - 0.023;       // roundels on the axes of the outer lights
    B(r - 0.535); B(r - 0.47);
    if (dR < 0) { B(dR); if (dR < -0.011) { o.key = 'ruby'; B(dR + 0.011); o.id = hid(7, mod(k, 24), 1); } else { o.key = mod(k, 2) ? 'gold' : 'white'; B(dR + 0.011); o.id = hid(7, mod(k, 24), 0); } }
    else { B(dR); B((0.5 - Math.abs(f)) * TAU * r / 24); o.key = 'green'; o.id = hid(8, mod(k, 24), f > 0 ? 1 : 0); B(f * TAU * r / 24); }
  } else if (r > 0.11) {                                             // 12 inner lights: ruby mosaic
    const [xs, ys, k, ed] = sector(12), de = Math.min(r * Math.sin(Math.max(ed, 0)), r - 0.11, 0.47 - r);
    B(r - 0.47); B(r - 0.11); B(r * Math.sin(Math.max(ed, 0)));
    if (de < 0.011) { B(de - 0.011); const q = Math.floor(r / 0.05); B((mod(r, 0.05) < 0.025 ? mod(r, 0.05) : 0.05 - mod(r, 0.05))); o.key = 'white'; o.id = hid(9, k, q, ys > 0 ? 1 : 0, r - 0.11 < 0.011 ? 2 : 0.47 - r < 0.011 ? 3 : 0); }
    else { B(de - 0.011); const ms = medallion(xs, ys, 0.33, 0.052, 10, k); if (ms >= 0) { B(ms); diaper(xs, ys, 0.031, 'ruby', 'blue', 'gold', 11, k); } }
  } else if (r > 0.085) {                                            // pearled collar
    const a = th / TAU * 16, k = Math.round(a), f = a - k, dP = Math.hypot(r - 0.0975, f * TAU * r / 16) - 0.0085;
    B(r - 0.11); B(r - 0.085);
    if (dP < 0) { o.key = 'white'; B(dP); o.id = hid(12, k % 16); } else { B(dP); B((0.5 - Math.abs(f)) * TAU * r / 16); o.key = 'ruby'; o.id = hid(13, Math.floor(a) % 16); }
  } else if (r > 0.03) { const a = th / TAU * 8, k = Math.floor(a), f = a - k; B(r - 0.085); B(r - 0.03); B(Math.min(f, 1 - f) * TAU * r / 8); o.key = k % 2 ? 'blue' : 'gold'; o.id = hid(14, k); o.paint = line((f - 0.5) * TAU * r / 8, 0.001) * smooth(0.036, 0.042, r) * smooth(0.08, 0.074, r); }
  else { B(r - 0.03); if (r < 0.012) { o.key = 'white'; B(r - 0.012); o.id = hid(15, 1); } else { o.key = 'ruby'; B(r - 0.012); o.id = hid(15, 0); } }
  o.d = dc;
}
export const stained_rose = () => leaded('stained_rose', 2048, 2048, [1, 1], [-1.03, -1.03, 1.03, 1.03], roseFn, { seed: 303, cameHalf: 0.0015, phys: 0.0045, matt: 0.005, grime: 0.5, rough: 0.2, tilt: 0.03, ripple: 0.0004, lit: { transmit: true, tiles: 1 } });

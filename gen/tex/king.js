// What the unstained king is made of that no other thing in the city shares: its enamel, its gilding, its mantle and its tabard.
//   node gen/tex/king.js [kingenamel] [kinggilt] [kingmantle] [kingtabard]      (no names = all four)
// Writes public/assets/tex/<name>_a/_n/_orm.png and merges its own entries into the manifest in one step
// (read – add – write to a temporary file – rename), so that other generators running at the same time lose nothing.
//
// The enamel is a tile: white glass fired on steel — nothing drawn on it, only the slow unevenness of a glaze (a little
// more gloss here than there, the faintest swell of the surface) so that a highlight travelling over a plate is alive.
// The mantle and the tabard are whole pieces of cloth, not tiles: u runs across, v = 1 is the pinned top (the first row
// of the image) and v = 0 the hem. Both are white, worked in clean gold thread, and neither is torn, stained or faded.
import fs from 'node:fs';
import path from 'node:path';
import { F, clamp, mix, smooth, hex, fbmField } from './img.js';
import { finish, TEX } from './finish.js';

const TAU = Math.PI * 2;

/** The king's plate: pale enamel over steel. 0.5 m tile. */
export function kingenamel() {
  const W = 512, H = 512, s = 4100;
  const cloud = fbmField(W, H, 3, { oct: 4, gain: 0.55, seed: s + 1 }), pool = fbmField(W, H, 7, { oct: 3, gain: 0.5, seed: s + 2 });
  const swell = fbmField(W, H, 9, { oct: 3, gain: 0.5, seed: s + 3 });
  const alb = new Float32Array(W * H * 3), rough = new F(W, H), metal = new F(W, H), Hh = new F(W, H), BASE = hex('#dde4ee'), COOL = hex('#c6d2e4');
  for (let i = 0; i < W * H; i++) {
    const thin = smooth(-0.25, 0.75, cloud.d[i] * 0.8 + pool.d[i] * 0.4);                 // where the glaze lies thinner the steel under it cools the white and shows a little more
    for (let c = 0; c < 3; c++) alb[i * 3 + c] = mix(BASE[c], COOL[c], thin * 0.5) * (1 + 0.012 * pool.d[i]);
    rough.d[i] = clamp(0.15 + 0.035 * pool.d[i] + 0.02 * cloud.d[i], 0.08, 0.3);
    metal.d[i] = 0.28 + 0.07 * thin;
    Hh.d[i] = swell.d[i] * 0.00005;
  }
  return finish('kingenamel', { w: W, h: H, tile: [0.5, 0.5], alb, height: Hh, rough, metal }, { ao: false, lit: { tiles: 2, persp: false } });
}

/** The king's gilding: fire-gilt and burnished, with none of the flaking the city's old gilding shows. 0.25 m tile. */
export function kinggilt() {
  const W = 256, H = 256, s = 4200;
  const cloud = fbmField(W, H, 3, { oct: 4, gain: 0.55, seed: s + 1 }), burn = fbmField(W, H, 5, { cy: 40, oct: 2, gain: 0.5, seed: s + 2 }), fine = fbmField(W, H, 24, { oct: 3, seed: s + 3 });
  const alb = new Float32Array(W * H * 3), rough = new F(W, H), metal = new F(W, H), Hh = new F(W, H), G0 = hex('#f3d083'), G1 = hex('#e6ba63');
  for (let i = 0; i < W * H; i++) {
    const t = smooth(-0.6, 0.6, cloud.d[i]);
    for (let c = 0; c < 3; c++) alb[i * 3 + c] = mix(G0[c], G1[c], t * 0.5) * (1 + 0.02 * fine.d[i]);
    rough.d[i] = clamp(0.2 + 0.05 * cloud.d[i] + 0.035 * burn.d[i] + 0.015 * fine.d[i], 0.1, 0.4);    // the burnisher's strokes show only as a change of gloss
    metal.d[i] = 1;
    Hh.d[i] = burn.d[i] * 0.00002 + fine.d[i] * 0.000006;
  }
  return finish('kinggilt', { w: W, h: H, tile: [0.25, 0.25], alb, height: Hh, rough, metal }, { ao: false, lit: { tiles: 2, persp: false } });
}

/** The city's badge as signed distances about its centre, unit = the ring's radius, dy growing downward: [the whole charge, the wires cut into the bell, the bell without its ring]. */
function bellInRing(dx, dy) {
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
  const bell = Math.min(body, crown, neck, clap);
  return [Math.min(ring, bell), body < 0 ? Math.min(wire(0.16), wire(0.23), wire(0.84), wire(0.905)) : 1, bell];
}

const WHITE = hex('#ecebe7'), SHADE = hex('#c9ced6'), GOLD = [0.86, 0.62, 0.22], GOLD_D = hex('#a17a2a');

/**
 * One piece of unworn white cloth worked in gold. o: { w, h, seed, top, hem (its widths in metres where it is pinned and at
 * its foot), len (metres), thread(xm, ym, e, wd) → [gold 0..1, a darker couching line round it 0..1] } with xm measured from
 * the middle of the cloth, ym down from the top, e the distance to the nearer side edge and wd the width there.
 */
function cloth(name, o) {
  const W = o.w, H = o.h, s = o.seed * 100, wm = (o.top + o.hem) / 2, hm = o.len, pxm = wm / W;
  const cells = (m) => Math.max(2, Math.round(wm / m)), cellsV = (m) => Math.max(2, Math.round(hm / m));
  const nLow = fbmField(W, H, cells(0.5), { cy: cellsV(0.6), oct: 4, gain: 0.55, seed: s + 1 }), nMid = fbmField(W, H, cells(0.06), { cy: cellsV(0.06), oct: 3, seed: s + 2 });
  const fold = fbmField(W, H, cells(0.1), { cy: cellsV(1.3), oct: 3, gain: 0.6, seed: s + 3 });         // the long falls of a heavy cloth
  const weave = fbmField(W, H, cells(0.004), { cy: cellsV(0.004), oct: 2, seed: s + 5 });
  const alb = new Float32Array(W * H * 3), rough = new F(W, H), metal = new F(W, H), Hh = new F(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, u = (x + 0.5) / W, v = 1 - (y + 0.5) / H, wd = mix(o.hem, o.top, v), xm = (u - 0.5) * wd, ym = (1 - v) * hm, e = Math.min(u, 1 - u) * wd;
    const [th0, outl] = o.thread(xm, ym, e, wd), thread = clamp(th0) * (0.86 + 0.14 * weave.d[i]);
    const lay = Math.sin((xm + ym * 0.6) * TAU / 0.0042 + nMid.d[i] * 2), twill = Math.sin((x + y) * Math.PI * 0.5);
    const k = 1 + 0.03 * nLow.d[i] + 0.025 * nMid.d[i] + 0.035 * weave.d[i] + 0.02 * twill, sh = clamp(0.5 - fold.d[i] * 1.1) * 0.55;
    for (let c = 0; c < 3; c++) {
      const f = mix(WHITE[c], SHADE[c], sh) * k;
      const q = mix(f, GOLD[c] * (0.8 + 0.2 * lay) * (1 + 0.06 * nMid.d[i]), thread);
      alb[i * 3 + c] = mix(q, GOLD_D[c], clamp(outl) * 0.8 * (1 - thread));
    }
    metal.d[i] = thread * 0.8;
    rough.d[i] = mix(clamp(0.8 + 0.05 * weave.d[i], 0.7, 0.9), 0.38 + 0.12 * (lay * 0.5 + 0.5), thread);
    Hh.d[i] = twill * 0.00005 + weave.d[i] * 0.00007 + fold.d[i] * 0.0007 + thread * (0.0006 + lay * 0.00007) + clamp(outl) * 0.00015 + nMid.d[i] * 0.00006;
  }
  return finish(name, { w: W, h: H, tile: [1, 1], alb, height: Hh, rough, metal }, { nScale: 1.2 * (1 / W) / pxm, ao: { r1: 0.003, d1: 0.0015, r2: 0.01, d2: 0.003, k1: 0.25, k2: 0.15 }, lit: { tiles: 1, persp: false, wall: true } });
}
const line = (d, at, hw, px) => smooth(hw + px, hw - px, Math.abs(d - at));

/**
 * The mantle: 0.8 m where it hangs from the shoulders, 1.75 m at its foot, 1.52 m long (the king's own measure is larger: the
 * rig scales it). A broad border of bells in rings between guard lines along the foot, a narrower one of lozenges down each
 * open edge, and the field powdered with small bells — a king's mantle is strewn with his device.
 */
export const kingmantle = () => cloth('kingmantle', {
  w: 1024, h: 1024, seed: 411, top: 0.8, hem: 1.75, len: 1.52,
  thread: (xm, ym, e, wd) => {
    const px = wd / 1024, L = 1.52, f = L - ym;                                            // f: height above the foot
    let g = 0, o = 0;
    // the foot: a selvage line, then the band of medallions between two guards
    g = Math.max(g, line(f, 0.012, 0.004, px), line(f, 0.034, 0.0055, px), line(f, 0.132, 0.0055, px), line(f, 0.148, 0.0022, px));
    if (f > 0.04 && f < 0.127) {
      const P = 0.094, k = Math.round(xm / P), R = 0.031, [ce, cut] = bellInRing((xm - k * P) / R, -(f - 0.083) / R), q = px / R;
      const m = smooth(q, -q, ce) * smooth(-q, q, cut); g = Math.max(g, m); o = Math.max(o, smooth(4 * q, 2 * q, Math.abs(ce)) * (1 - m));
      const hx = Math.abs(xm - (k + (xm > k * P ? 0.5 : -0.5)) * P), dia = hx / 0.008 + Math.abs(f - 0.083) / 0.014;   // a small lozenge between each pair
      g = Math.max(g, smooth(1.08, 0.9, dia));
    }
    // the open edges: two guards and a run of lozenges, turning into the foot border
    const up = smooth(0.132, 0.15, f);
    g = Math.max(g, up * Math.max(line(e, 0.01, 0.0035, px), line(e, 0.03, 0.0045, px), line(e, 0.072, 0.0045, px), line(e, 0.084, 0.002, px)));
    if (e > 0.036 && e < 0.066 && f > 0.15) { const P = 0.05, fy = f - Math.round(f / P) * P, dia = Math.abs(e - 0.051) / 0.0105 + Math.abs(fy) / 0.018; g = Math.max(g, smooth(1.08, 0.9, dia) * (1 - smooth(0.42, 0.3, dia))); }
    // the field: small bells, row over row in a brick bond
    if (e > 0.115 && f > 0.2 && ym > 0.1) {
      const PX = 0.17, PY = 0.165, r = Math.round((f - 0.26) / PY), cx = (Math.round(xm / PX - (r & 1) * 0.5) + (r & 1) * 0.5) * PX, cy = 0.26 + r * PY, R = 0.036;
      if (r >= 0 && cy < L - 0.14 && Math.abs(cx) < wd / 2 - 0.13) { const [, cut, bell] = bellInRing((xm - cx) / R, -(f - cy) / R), q = px / R, m = smooth(q, -q, bell) * smooth(-q, q, cut); g = Math.max(g, m); o = Math.max(o, smooth(4 * q, 2 * q, Math.abs(bell)) * (1 - m)); }
    }
    return [g, o];
  },
});

/** The tabard: a narrow panel from the belt to below the knee, 0.17 m where it is pinned, 0.21 m at its foot, 0.64 m long: the bell in its ring, guard lines, a fringed foot. */
export const kingtabard = () => cloth('kingtabard', {
  w: 512, h: 1024, seed: 412, top: 0.17, hem: 0.21, len: 0.64,
  thread: (xm, ym, e, wd) => {
    const px = wd / 512, L = 0.64, f = L - ym;
    let g = Math.max(line(e, 0.006, 0.0026, px), line(e, 0.0165, 0.0034, px), line(e, 0.0245, 0.0012, px)) * smooth(0.058, 0.064, f), o = 0;
    // the foot: a fringe of gold cords under two guards, a row of small lozenges between them
    g = Math.max(g, line(f, 0.062, 0.0034, px), line(f, 0.03, 0.0026, px));
    if (f < 0.027) g = Math.max(g, (0.55 + 0.45 * Math.sin(xm * TAU / 0.0052)) * smooth(0, 0.004, f));
    if (f > 0.034 && f < 0.058) { const P = 0.021, dx = xm - Math.round(xm / P) * P, dia = Math.abs(dx) / 0.0062 + Math.abs(f - 0.046) / 0.0095; g = Math.max(g, smooth(1.08, 0.88, dia)); }
    // the charge
    { const R = 0.056, [ce, cut] = bellInRing(xm / R, (ym - 0.255) / R), q = px / R, m = smooth(q, -q, ce) * smooth(-q, q, cut); g = Math.max(g, m); o = Math.max(o, smooth(4.5 * q, 2.5 * q, Math.abs(ce)) * (1 - m)); }
    // three small bells under it
    for (const [bx, by] of [[-0.045, 0.415], [0, 0.44], [0.045, 0.415]]) { const R = 0.019, [, cut, bell] = bellInRing((xm - bx) / R, (ym - by) / R), q = px / R, m = smooth(q, -q, bell) * smooth(-q, q, cut); g = Math.max(g, m); o = Math.max(o, smooth(4 * q, 2 * q, Math.abs(bell)) * (1 - m)); }
    return [g, o];
  },
});

const ALL = { kingenamel, kinggilt, kingmantle, kingtabard };
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  const want = process.argv.slice(2).filter((a) => !a.startsWith('-')), names = want.length ? want : Object.keys(ALL), mine = {};
  for (const n of names) { if (!ALL[n]) { console.error('unknown texture:', n); process.exit(1); } const t0 = Date.now(); mine[n] = ALL[n](); console.log(`${n.padEnd(12)} ${mine[n].w}×${mine[n].h} mean ${mine[n].mean} rough ${mine[n].roughMean}  ${((Date.now() - t0) / 1000).toFixed(1)}s`); }
  const mf = path.join(TEX, 'manifest.json'), tmp = `${mf}.king.${process.pid}.tmp`;
  const all = JSON.parse(fs.readFileSync(mf, 'utf8')); Object.assign(all, mine);
  fs.writeFileSync(tmp, JSON.stringify(Object.fromEntries(Object.entries(all).sort()), null, 1)); fs.renameSync(tmp, mf);
  console.log('manifest:', Object.keys(mine).join(', '));
}

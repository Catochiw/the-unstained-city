// Heraldic banners (complete, non-tiling, RGBA) and the runner carpet.
import { F, clamp, mix, smooth, hex, mod, ihash, fbmField, polySDF, segDist } from './img.js';
import { finish } from './finish.js';

/** Monotone-ish smooth interpolation through (t, w) knots. */
function curve(knots) {
  return (t) => {
    if (t <= knots[0][0]) return knots[0][1];
    for (let k = 1; k < knots.length; k++) if (t <= knots[k][0]) { const a = knots[k - 1], b = knots[k], f = (t - a[0]) / (b[0] - a[0]); return a[1] + (b[1] - a[1]) * (f * f * (3 - 2 * f) * 0.6 + f * 0.4); }
    return knots[knots.length - 1][1];
  };
}

/**
 * A banner 1 m wide, 3 m long (512×1536), swallow-tailed. `charge(x, y)` returns the signed distance (m, negative inside)
 * of the emblem and optionally a second SDF for lines cut back into it (drawn in the field colour).
 */
function banner(name, o) {
  const W = 512, H = 1536, px = 1 / W, s = o.seed * 100;
  const OUT = [[0, 0], [1, 0], [1, 3], [0.5, 2.52], [0, 3]];
  // border lozenges along the centreline of the border band
  const inset = (d) => { // polygon shrunk by d (good enough for this convex-ish outline: offset each edge and intersect neighbours)
    const n = OUT.length, lines = [];
    for (let i = 0; i < n; i++) { const a = OUT[i], b = OUT[(i + 1) % n], ex = b[0] - a[0], ey = b[1] - a[1], l = Math.hypot(ex, ey), nx = -ey / l, ny = ex / l; lines.push({ px: a[0] + nx * d, py: a[1] + ny * d, ex: ex / l, ey: ey / l }); }
    return lines.map((L, i) => { const M = lines[(i + n - 1) % n], den = M.ex * L.ey - M.ey * L.ex, t = ((L.px - M.px) * L.ey - (L.py - M.py) * L.ex) / den; return [M.px + M.ex * t, M.py + M.ey * t]; });
  };
  const useMid = inset(0.064);
  const beads = [];
  for (let i = 0; i < useMid.length; i++) { const a = useMid[i], b = useMid[(i + 1) % useMid.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / 0.075)); for (let k = 0; k < n; k++) { const t = (k + 0.5) / n; beads.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, Math.atan2(b[1] - a[1], b[0] - a[0])]); } }
  const weave = fbmField(W, H, 160, { cy: 480, oct: 2, seed: s + 1 }), nLow = fbmField(W, H, 3, { cy: 9, oct: 4, gain: 0.55, seed: s + 2 }), nMid = fbmField(W, H, 20, { cy: 60, oct: 3, seed: s + 3 });
  const stain = fbmField(W, H, 4, { cy: 12, oct: 4, gain: 0.6, seed: s + 4 }), fray = fbmField(W, H, 70, { cy: 210, oct: 2, seed: s + 5 }), slub = fbmField(W, H, 6, { cy: 400, oct: 2, seed: s + 6 });
  const FIELD = hex(o.field), FIELD2 = hex(o.field2), METAL = o.metalCol, OUTL = hex(o.outline), DIRT = hex('#3b3226');
  const alb = new Float32Array(W * H * 3), alpha = new F(W, H), rough = new F(W, H), metal = new F(W, H), Hh = new F(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, xm = (x + 0.5) * px, ym = (y + 0.5) * px;
    const din = -polySDF(xm, ym, OUT);                                             // > 0 inside the cloth: distance to its edge
    const inside = din + fray.d[i] * 0.004 * smooth(2.3, 3, ym);                  // the tails have frayed a little
    alpha.d[i] = smooth(-0.0012, 0.0012, inside);
    // ---- layout
    const band = smooth(0.038, 0.041, din) * (1 - smooth(0.087, 0.09, din));       // the border band
    const guard = Math.max(smooth(0.0035, 0.002, Math.abs(din - 0.031)), smooth(0.0035, 0.002, Math.abs(din - 0.097)));   // fine guard lines
    let loz = 0, pel = 0;
    if (band > 0) for (const b of beads) { const dx = xm - b[0], dy = ym - b[1]; if (Math.abs(dx) > 0.04 || Math.abs(dy) > 0.04) continue; const c = Math.cos(b[2]), sn = Math.sin(b[2]), u = dx * c + dy * sn, v = -dx * sn + dy * c, q = Math.abs(u) / 0.022 + Math.abs(v) / 0.015; loz = Math.max(loz, smooth(1.05, 0.95, q)); pel = Math.max(pel, smooth(0.0055, 0.004, Math.hypot(u, v))); }
    const [ce, cut] = o.charge(xm, ym), charge = smooth(0.001, -0.001, ce) * (cut === undefined ? 1 : smooth(-0.001, 0.001, cut)), outline = smooth(0.0045, 0.003, Math.abs(ce)) * (1 - charge) + (cut !== undefined ? smooth(0.003, 0.0015, Math.abs(cut)) * smooth(0.001, -0.001, ce) * 0.6 : 0);
    const hem = smooth(0.03, 0.026, ym);                                           // the sleeve at the top
    const thread = clamp(Math.max(charge, band * (1 - loz) + band * pel, guard * smooth(0.02, 0.025, din)));   // where metal thread lies
    // ---- cloth
    const diaper = (() => { const a = (xm + ym) / 0.085, b = (xm - ym) / 0.085, fa = Math.abs(a - Math.round(a)), fb = Math.abs(b - Math.round(b)); return smooth(0.06, 0.03, Math.min(fa, fb)) * 0.6 + smooth(0.11, 0.08, Math.hypot(fa, fb)); })();   // tone-on-tone damask
    const fade = smooth(0.35, 1, ym / 3), k = 1 + 0.05 * nLow.d[i] + 0.035 * nMid.d[i] + 0.05 * weave.d[i] + 0.04 * slub.d[i];
    const st = smooth(0.14, 0.5, stain.d[i] + fade * 0.3) * (0.2 + 0.6 * fade);
    const wx = Math.sin((x + 0.5) * Math.PI * 0.5), wy = Math.sin((y + 0.5) * Math.PI * 0.5);     // 4-px plain weave
    // satin-stitch direction for the metal thread: a fine diagonal lay
    const lay = Math.sin((xm + ym * 0.6) * 2 * Math.PI / 0.0065 + nMid.d[i] * 2);
    for (let c = 0; c < 3; c++) {
      let f = mix(FIELD[c], FIELD2[c], diaper * 0.22) * k * (1 - 0.1 * hem);
      const grey = (FIELD[0] + FIELD[1] + FIELD[2]) / 3 * 1.6;
      f = mix(f, grey, fade * 0.1);                                                // sun-faded toward the tails
      let v = mix(f, METAL[c] * (0.86 + 0.14 * lay) * (1 + 0.06 * nMid.d[i]), thread);
      v = mix(v, OUTL[c], clamp(outline) * 0.85);
      alb[i * 3 + c] = mix(v, DIRT[c], st * 0.42);
    }
    metal.d[i] = thread * 0.75 * (1 - st * 0.6);
    rough.d[i] = mix(clamp(0.86 + 0.04 * weave.d[i], 0.8, 0.92), 0.46 + 0.1 * (lay * 0.5 + 0.5) + 0.2 * st, thread);
    Hh.d[i] = (wx * wy) * 0.00009 * (1 - thread) + weave.d[i] * 0.00006 + thread * (0.00055 + lay * 0.00007) + clamp(outline) * 0.0003 + hem * 0.0006 + nMid.d[i] * 0.00008;
  }
  return finish(name, { w: W, h: H, tile: [1, 3], alb, alpha, height: Hh, rough, metal }, { nScale: 1.3, ao: { r1: 0.003, d1: 0.0015, r2: 0.01, d2: 0.003, k1: 0.35, k2: 0.2 }, lit: { tiles: 1, persp: false, wall: true } });
}

// ---- charges (all in metres on the 1 × 3 m cloth) ----
const bellW = curve([[0, 0.048], [0.07, 0.074], [0.28, 0.094], [0.58, 0.113], [0.8, 0.146], [0.93, 0.186], [1, 0.2]]);
function bellCharge(x, y) {
  const cx = 0.5, cy = 1.2, dx = x - cx, dy = y - cy, r = Math.hypot(dx, dy);
  const ring = Math.abs(r - 0.335) - 0.019;                                        // the annulet
  // bell body: top at by0, lip at by1
  const by0 = -0.19, by1 = 0.165, hB = by1 - by0, t = (dy - by0) / hB;
  let body = 1e9;
  if (t > -0.2 && t < 1.25) {
    const w = bellW(clamp(t)), lip = by1 + 0.014 * (1 - Math.min(1, (dx / 0.2) ** 2));      // the mouth bows a little
    const side = (Math.abs(dx) - w) * 0.82, top = by0 - dy, bot = dy - lip;                  // 0.82 ≈ cosine of the wall slope, so the edge distance is fair
    body = Math.max(side, top, bot);
  }
  const crown = Math.max(Math.abs(Math.hypot(dx, dy - (by0 - 0.03)) - 0.027) - 0.011, -(dy - (by0 - 0.075)));    // the hanging loop
  const neck = Math.max(Math.abs(dx) - 0.03, Math.abs(dy - (by0 - 0.004)) - 0.012);
  const clap = Math.min(Math.hypot(dx, dy - (by1 + 0.052)) - 0.03, Math.max(Math.abs(dx) - 0.008, Math.abs(dy - (by1 + 0.022)) - 0.022));
  const charge = Math.min(ring, body, crown, neck, clap);
  // moulding wires cut across the bell, following the bow of the mouth
  const wire = (tt) => Math.abs(dy - (by0 + hB * tt) - 0.012 * (1 - Math.min(1, (dx / bellW(tt)) ** 2)) * tt) - 0.0038;
  const cut = body < 0 ? Math.min(wire(0.16), wire(0.23), wire(0.84), wire(0.905)) : 1;
  return [charge, cut];
}
function towerCharge(x, y) {
  const cx = 0.5, dx = x - cx, base = 1.44, top = 0.98;                             // tower stands from y = top (battlements) to y = base
  const t = clamp((y - top) / (base - top)), w = 0.105 + 0.03 * t * t;              // a slight batter
  const shaft = Math.max(Math.abs(dx) - w, top + 0.075 - y, y - base);
  const parapet = Math.max(Math.abs(dx) - 0.15, top + 0.04 - y, y - (top + 0.085));
  let merl = 1e9; for (const m of [-0.12, -0.04, 0.04, 0.12]) merl = Math.min(merl, Math.max(Math.abs(dx - m) - 0.026, top - y, y - (top + 0.045)));
  const foot = Math.max(Math.abs(dx) - 0.165, base - 0.03 - y, y - base);
  let tower = Math.min(shaft, parapet, merl, foot);
  // door, two loops, and three string lines are cut back to the field
  const doorR = 0.042, doorY = base - 0.085, door = Math.min(Math.max(Math.abs(dx) - doorR, doorY - y, y - (base + 0.01)), Math.hypot(dx, (y - doorY) * 0.72) - doorR);
  const loop = (ox, oy) => Math.max(Math.abs(dx - ox) - 0.0085, Math.abs(y - oy) - 0.034);
  const course = (yy) => Math.abs(y - yy) - 0.0028;
  const cut = Math.min(door, loop(-0.045, 1.2), loop(0.045, 1.2), loop(0, 1.1), course(top + 0.092), course(1.29));
  // three wavy bars: the sea
  let waves = 1e9;
  for (let k = 0; k < 3; k++) { const wy = 1.535 + k * 0.066, half = 0.33 - k * 0.035, wv = Math.abs(y - wy - 0.017 * Math.sin((dx + k * 0.04) * 2 * Math.PI / 0.165)) - 0.0135; waves = Math.min(waves, Math.max(wv, Math.abs(dx) - half)); }
  return [Math.min(tower, waves), tower < 0 ? cut : 1];
}
export const cloth_red = () => banner('cloth_red', { seed: 201, field: '#7c1519', field2: '#5e0d12', metalCol: [0.78, 0.55, 0.2], outline: '#4a3414', charge: bellCharge });
export const cloth_blue = () => banner('cloth_blue', { seed: 202, field: '#1f3047', field2: '#142235', metalCol: [0.74, 0.76, 0.79], outline: '#0f1622', charge: towerCharge });

// ---------------------------------------------------------------- carpet (u across the runner, tiles along v)
export function carpet(size = 1024, seed = 211) {
  const W = size, H = size, s = seed * 100, RED = hex('#6d1317'), DARK = hex('#2c0b0d'), OCH = hex('#b08a3c'), CRM = hex('#cdbb92'), RED2 = hex('#54090d');
  const abr = fbmField(W, H, 1, { cy: 26, oct: 3, gain: 0.6, seed: s + 1 }), nLow = fbmField(W, H, 5, { oct: 3, seed: s + 2 }), nHi = fbmField(W, H, 256, { oct: 2, seed: s + 3 }), nap = fbmField(W, H, 30, { cy: 120, oct: 2, seed: s + 4 });
  const alb = new Float32Array(W * H * 3), rough = new F(W, H), Hh = new F(W, H);
  const P = H / 16;                                                                 // border motif period (16 repeats down the tile)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, u = (x + 0.5) / W, e = Math.min(u, 1 - u);              // 0 at the selvedge
    let c;                                                                         // colour index: 0 red, 1 dark, 2 ochre, 3 cream, 4 deep red
    if (e < 0.012) c = 1;
    else if (e < 0.022) c = 2;
    else if (e < 0.034) c = 1;
    else if (e < 0.142) {                                                          // main border: a run of linked lozenges with stepped hooks
      const bu = (e - 0.034) / 0.108 * 2 - 1, bv = (mod(y + 0.5, P) / P) * 2 - 1, q = Math.abs(bu) * 0.92 + Math.abs(bv);
      if (q < 0.2) c = 3; else if (q < 0.46) c = 4; else if (q < 0.62) c = 2; else if (q < 0.74) c = 1;
      else { const hk = Math.abs(Math.abs(bu) - 0.72) < 0.1 && Math.abs(Math.abs(bv) - 0.72) < 0.2 || Math.abs(Math.abs(bu) - 0.56) < 0.26 && Math.abs(Math.abs(bv) - 0.86) < 0.08; c = hk ? 2 : 1; }
    } else if (e < 0.154) c = 1;
    else if (e < 0.164) c = 2;
    else if (e < 0.172) c = 3;
    else if (e < 0.18) c = 1;
    else {                                                                         // field: a quiet diaper
      const cell = W / 16, a = (x + y) / cell, b = (x - y) / cell, fa = Math.abs(a - Math.round(a)), fb = Math.abs(b - Math.round(b));
      c = Math.hypot(fa, fb) < 0.085 ? 2 : Math.min(fa, fb) < 0.035 ? 4 : Math.abs(fa - 0.5) + Math.abs(fb - 0.5) < 0.1 ? 4 : 0;
    }
    const col = [RED, DARK, OCH, CRM, RED2][c];
    const wear = smooth(0.42, 0.1, Math.abs(u - 0.5) + nLow.d[i] * 0.12) * 0.5;    // the pile is thin where everyone walks
    const knot = (ihash(x >> 1, y >> 1, 3) - 0.5), k = 1 + 0.05 * abr.d[i] + 0.035 * nLow.d[i] + 0.07 * knot + 0.03 * nHi.d[i] + 0.04 * nap.d[i];
    const grey = (col[0] + col[1] + col[2]) / 3 * 1.25 + 0.012;
    for (let q = 0; q < 3; q++) alb[i * 3 + q] = mix(col[q] * k, grey, wear * 0.3) * (1 + 0.08 * wear);
    rough.d[i] = clamp(0.9 + 0.03 * knot - 0.05 * wear, 0.82, 0.95);
    Hh.d[i] = knot * 0.00025 * (1 - wear * 0.7) + nap.d[i] * 0.0003 + nHi.d[i] * 0.0001 + (c === 1 ? -0.00015 : 0) - wear * 0.0005;
  }
  return finish('carpet', { w: W, h: H, tile: [2, 2], alb, height: Hh, rough }, { nScale: 1.4, ao: { r1: 0.004, d1: 0.002, r2: 0.012, d2: 0.004, k1: 0.3, k2: 0.2 } });
}

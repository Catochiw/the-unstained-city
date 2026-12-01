// Moulding profiles. All are [x,y] lists in metres drawn with the SOLID ON THE LEFT:
//   · wall mouldings (string course, cornice, plinth): x = projection from the wall face, y = up, drawn bottom → top.
//   · surrounds swept round an opening (archFrames): x = distance from the opening edge into the wall, y = out of the wall face,
//     drawn from the wall face (large x) toward the opening (x = 0) and then back through the wall.
//   · closed bars (rib, mullion, coping): counter-clockwise.
import { DEG } from '../lib/math.js';

export class Prof {
  constructor() { this.p = []; }
  to(x, y) { const l = this.p[this.p.length - 1]; if (!l || Math.hypot(l[0] - x, l[1] - y) > 1e-6) this.p.push([x, y]); return this; }
  rel(dx, dy) { const l = this.p[this.p.length - 1]; return this.to(l[0] + dx, l[1] + dy); }
  /** Arc about (cx,cy), angles in degrees (a1 < a0 runs clockwise). */
  arc(cx, cy, r, a0, a1, n = 5) { for (let i = 0; i <= n; i++) { const a = (a0 + (a1 - a0) * i / n) * DEG; this.to(cx + r * Math.cos(a), cy + r * Math.sin(a)); } return this; }
  get(s = 1, sy = s) { return this.p.map((q) => [q[0] * s, q[1] * sy]); }
}
export const scaleP = (p, sx, sy = sx) => p.map((q) => [q[0] * sx, q[1] * sy]);
export const mirrorX = (p) => p.map((q) => [-q[0], q[1]]).reverse();

/** String course: hollow below, roll nose, weathered (sloped) top. ≈ 0.20 high, 0.11 out at s = 1. y spans −0.11 … +0.09. */
export const stringCourse = (s = 1) => new Prof().to(0, -0.11).arc(0.05, -0.11, 0.05, 180, 90, 4).to(0.07, -0.06).to(0.07, -0.045)
  .arc(0.07, -0.005, 0.04, -90, 90, 7).to(0, 0.09).get(s);

/** Drip mould / label: smaller, sharper. y spans −0.06 … +0.05, projects 0.07. */
export const dripMould = (s = 1) => new Prof().to(0, -0.06).arc(0.035, -0.06, 0.035, 180, 90, 3).to(0.05, -0.025).arc(0.05, -0.002, 0.023, -90, 80, 5).to(0, 0.05).get(s);

/** Cornice: fillet, deep hollow, fillet, roll, flat top. ≈ 0.36 high, 0.27 out. y from 0. */
export const cornice = (s = 1) => new Prof().to(0, 0).to(0.03, 0).to(0.03, 0.03).arc(0.19, 0.03, 0.16, 180, 90, 6).to(0.22, 0.19).to(0.22, 0.22)
  .arc(0.22, 0.27, 0.05, -90, 90, 7).to(0.2, 0.32).to(0.2, 0.36).to(0, 0.36).get(s);

/** Plinth cap: the wall base projects p and returns to the wall face with a roll and a long chamfer. Height h. y from 0. */
export const plinthCap = (p = 0.16, h = 0.3) => new Prof().to(p, 0).to(p, h * 0.12).arc(p - 0.035, h * 0.12, 0.035, 0, 90, 4).to(p - 0.05, h * 0.12 + 0.035)
  .to(0.025, h - 0.03).to(0.025, h).to(0, h).get();

/** Simple chamfered offset (for buttress set-offs, sills). Projects p, height h. */
export const weathering = (p = 0.12, h = 0.2) => [[0, -0.04], [p, -0.04], [p, 0], [0, h]];

/** Saddle-back coping, closed. Width w (should overhang the wall it sits on by a few cm), height h. y from 0. */
export const coping = (w = 0.6, h = 0.22) => new Prof().to(-w / 2, 0).to(w / 2, 0).to(w / 2, 0.05).to(w / 2 - 0.025, 0.065).to(0.045, h - 0.045)
  .arc(0, h - 0.045, 0.045, 0, 180, 6).to(-w / 2 + 0.025, 0.065).to(-w / 2, 0.05).get();

/** Flat capping slab with rounded arrises, closed. */
export const slabCap = (w = 0.6, h = 0.12) => new Prof().to(-w / 2, 0).to(w / 2, 0).arc(w / 2 - 0.03, h - 0.03, 0.03, 0, 90, 3).arc(-w / 2 + 0.03, h - 0.03, 0.03, 90, 180, 3).get();

/** Vault rib, closed, symmetric. x across (width w), y from 0 (vault surface) to d (into the room): fillets, hollow chamfers, a nose roll. */
export function rib(w = 0.26, d = 0.32) {
  const a = w / 2, r = Math.min(0.065, w * 0.27), p = new Prof();
  p.to(-a, -0.04).to(a, -0.04).to(a, 0.045);
  // hollow chamfer from the side fillet in to the roll
  const x1 = r * 0.82, y1 = d - r * 1.55;
  for (let i = 1; i <= 4; i++) { const t = i / 4; p.to(a + (x1 - a) * t - Math.sin(t * Math.PI) * 0.018, 0.045 + (y1 - 0.045) * t); }
  p.arc(0, d - r, r, -35, 215, 9);
  for (let i = 3; i >= 0; i--) { const t = i / 4; p.to(-(a + (x1 - a) * t - Math.sin(t * Math.PI) * 0.018), 0.045 + (y1 - 0.045) * t); }
  return p.get();
}

/** Tracery bar / mullion, closed, symmetric about both axes. x across the bar (w), y through the wall (d). */
export function mullion(w = 0.13, d = 0.24) {
  const a = w / 2, b = d / 2, n = 0.022, q = [];
  const side = (sx, sy) => { const pts = []; for (let i = 0; i <= 3; i++) { const t = i / 3; pts.push([sx * (a + (n - a) * t - Math.sin(t * Math.PI) * 0.012), sy * (0.02 + (b - 0.02) * t)]); } return pts; };
  q.push([a, -0.02], ...side(1, 1), ...side(-1, 1).reverse(), [-a, 0.02], ...side(-1, -1), ...side(1, -1).reverse());
  return q;
}
/** Thin cusp bar for foils, closed. */
/** Lighter tracery bar (8 points): a lozenge with flat noses and slightly hollow sides. */
export const mullionLite = (w = 0.13, d = 0.24) => { const a = w / 2, b = d / 2, n = Math.min(0.022, a * 0.4); return [[a, 0], [(a + n) * 0.42, b * 0.56], [n, b], [-n, b], [-(a + n) * 0.42, b * 0.56], [-a, 0], [-(a + n) * 0.42, -b * 0.56], [-n, -b], [n, -b], [(a + n) * 0.42, -b * 0.56]]; };
export const cuspBar = (w = 0.07, d = 0.13) => [[w / 2, 0], [0.012, d / 2], [-0.012, d / 2], [-w / 2, 0], [-0.012, -d / 2], [0.012, -d / 2]];

/**
 * Surround for an opening, swept with archFrames: a splayed reveal with `orders` stepped orders, each arris worked into a roll
 * between two hollows. x = into the wall from the opening edge, y = out of the wall (0 = wall face).
 * step: width/depth of each order · back: total wall thickness to run the innermost reveal through · face: flat margin on the wall face.
 */
export function surround(orders = 2, step = 0.16, back = 0.6, face = 0.05, splay = 0) {
  const p = new Prof(), r = step * 0.3;
  const X = orders * step;
  p.to(X + face, 0).to(X + face, 0.025).to(X + 0.012, 0.025);   // raised margin on the wall face
  for (let k = orders; k >= 1; k--) {
    const x = k * step, y = -(orders - k) * step;                  // arris of this order
    p.to(x, y + (k === orders ? 0.025 : 0)).to(x, y - (step - 2.2 * r));
    p.arc(x - r * 0.25, y - step + r * 0.9, r, 20, -110, 6);       // the roll sits in the re-entrant angle
    p.to(x - step + 0.012, y - step);
  }
  p.to(0, -orders * step).to(splay, -back);
  return p.get();
}

/** One-order chamfered surround for small windows and slits. */
export const chamferSurround = (c = 0.1, back = 0.5, face = 0.04, splay = 0) => [[c + face, 0], [c + face, 0.02], [c, 0.02], [0, -c], [splay, -back]];

/** Lathe profile: attic base on a shaft of radius r. Returns [r,y] bottom → top ending at the shaft radius at height h. */
export function baseProfile(r = 0.15, h = r * 1.5) {
  const p = new Prof(), R = r * 1.55;
  p.to(0, 0).to(R, 0).arc(R - h * 0.14, h * 0.17, h * 0.17, -80, 80, 6);   // lower torus
  p.to(r * 1.22, h * 0.4).arc(r * 1.36, h * 0.56, h * 0.16, 215, 140, 4);       // scotia
  p.arc(r * 1.1, h * 0.8, h * 0.1, -75, 85, 5).to(r, h);
  return p.get();
}
/** Lathe profile: moulded bell capital on a shaft of radius r. Returns [r,y] from the shaft (y = 0) up to the abacus top (y = h). */
export function capitalProfile(r = 0.15, h = r * 2.2, spread = 1.75) {
  const p = new Prof(), R = r * spread;
  p.to(r, 0).arc(r, h * 0.06, h * 0.06, -90, 90, 5);                              // astragal
  p.to(r * 1.02, h * 0.16);
  for (let i = 1; i <= 6; i++) { const t = i / 6; p.to(r * 1.02 + (R * 0.86 - r * 1.02) * t * t, h * 0.16 + h * 0.5 * t); } // bell
  p.to(R * 0.9, h * 0.7).arc(R * 0.9, h * 0.78, h * 0.08, -90, 90, 5);         // roll under the abacus
  p.to(R, h * 0.88).to(R, h).to(0, h);
  return p.get();
}

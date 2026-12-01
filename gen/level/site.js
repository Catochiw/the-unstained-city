// The site: coordinates, levels and frames for the whole citadel.
//
// World: +X east, +Z south, +Y up, metres. The visitor arrives from the south and walks north (−Z).
//   y =   0   bridge deck and the lower ward
//   y =  12   the upper ward (cloister, great hall, chapel, parvis)
//   y =  18   floor of the throne hall
//   y = −70   the sea
// The lower ward follows the compass. The upper ward is turned 29.36° so that its long axes point straight at the
// evening sun: in the "U frame" the sun stands due west, so west windows throw their light down the length of each hall.
import { T, RY, X, xf } from '../lib/math.js';
import { ATMOS } from '../bake/atmos.js';

export const SEA = -70, UP = 12, KEEP_FLOOR = 6;          // KEEP_FLOOR is in the U frame (world 18)
export const PHI = Math.atan2(ATMOS.sunDir[2], -ATMOS.sunDir[0]);   // 29.36°
export const UO = [-4, UP, -18];
/** U frame → world. */
export const MU = X(T(UO[0], UO[1], UO[2]), RY(PHI));
/** A point given in the U frame (x_u, z_u) at height y above the upper ward, in world coordinates. */
export const U = (xu, zu, y = 0) => xf(MU, [xu, y, zu]);
/** Local matrix for something built in the U frame at (xu, y, zu), optionally turned by `a` radians about Y. */
export const atU = (xu, y, zu, a = 0) => X(MU, T(xu, y, zu), RY(a));
/** World placement with a turn about Y. */
export const at = (x, y, z, a = 0) => X(T(x, y, z), RY(a));

// Footprints (world XZ), used for the rock, the floors and the perimeter walls.
export const LOWER_POLY = [[-44.5, 6.4], [-44.5, 60.5], [-15, 60.5], [-15, 70.5], [15, 70.5], [15, 60.5], [23, 60.5], [23, 6.4]];
export const UPPER_POLY = [[-44.5, 8.6], [23, 8.6], [31, -6], [40, -26], [32, -50], [-22, -77], [-77.5, -46.5], [-53, -2.5], [-47, 5]];
export const BRIDGE = { x0: -4.5, x1: 4.5, z0: 72, z1: 148.8, piers: [129.6, 110.4, 91.2] };
// The door at the back of the recess under the great stair's upper flight, and the stair down from it to the undercroft.
export const DESCENT = { x: -13.36, z: 12.205 };
// The two stairs from the lower court up to the wall-walks (0.1667 m risers, as on the great stair): two flights and a
// landing each, against the inner face of a curtain. E: on the east curtain (inner face x = 15.8), climbing south to the
// SE tower. S: on the south curtain (inner face z = 53.8), climbing west from beside the gate.
export const WALKSTAIR = {
  E: { face: 15.8, w: 1.7, foot: 31.5, n: 33, tread: 0.27, land: 0.9 },     // (its foot clear of the lean-to's corner, z ≤ 30.5)
  S: { face: 53.8, w: 1.7, foot: -6.8, n: 33, tread: 0.28, land: 1.2, solidTo: -21.8, topLand: 1.62 },     // (foot 1.2 m west of where it was: clear of the gate's brazier)
};
// Where the sea tower (harbour.js) stands across the parvis's balustrade: [z_u from, z_u to] of the tower's walls.
export const SEA_TOWER_GAPS = [[-53.9, -37.6]];

export function inPoly(poly, x, z) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}
/** Signed distance to a polygon in XZ (negative inside). */
export function sdPoly(poly, x, z) {
  let d = 1e18;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j], ex = b[0] - a[0], ez = b[1] - a[1], wx = x - a[0], wz = z - a[1];
    const t = Math.max(0, Math.min(1, (wx * ex + wz * ez) / (ex * ex + ez * ez))), dx = wx - ex * t, dz = wz - ez * t;
    d = Math.min(d, dx * dx + dz * dz);
  }
  return (inPoly(poly, x, z) ? -1 : 1) * Math.sqrt(d);
}

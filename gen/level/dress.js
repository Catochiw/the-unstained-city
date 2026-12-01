// Dressing: everything that stands in, hangs on or grows over the architecture.
// Architecture leaves typed anchors behind (statue, door, brazier…); this turns them into props, then adds the set pieces.
import { Mesh, F_NOCOL } from '../lib/mesh.js';
import { T, RY, RX, S, X, RNG } from '../lib/math.js';
import { polyFrames } from '../lib/paths.js';
import { wall } from '../kit/arch.js';
import { balustrade, along } from '../kit/build.js';
import * as PR from '../kit/profiles.js';
import * as P from '../kit/props.js';
import { knight, mourner, effigy, shieldRelief } from '../kit/statue.js';
import { oak, deadTree, ivy, grassPatch, hedge, fallenLeaves } from '../kit/flora.js';
import { MU, atU, BRIDGE, UP, WALKSTAIR } from './site.js';
import { landHeight } from './terrain.js';
import { floorPoly } from './lower.js';
import { HALL } from './upper.js';

const PI = Math.PI;
const face = (d) => (d ? Math.atan2(d[0], d[2]) : 0);
const at = (p, a = 0, s = 1) => (s === 1 ? X(T(p[0], p[1], p[2]), RY(a)) : X(T(p[0], p[1], p[2]), RY(a), S(s)));

/** Moulded pedestal, origin at the centre of its base. */
export function plinth(w, h, d = w, mat = 'trim') {
  const m = new Mesh(), a = w / 2, b = d / 2, loop = (e, y) => polyFrames([[a + e, y, b + e], [-a - e, y, b + e], [-a - e, y, -b - e], [a + e, y, -b - e]], { closed: true });
  m.box(mat, [-a, 0, -b], [a, h, b], { skip: 'yY', ch: 0.03 });
  m.quad(mat, [-a, h, b], [a, h, b], [a, h, -b], [-a, h, -b]);   // full top, so the chamfered corners leave no hole under the cap
  m.sweep(mat, PR.plinthCap(0.12, Math.min(0.3, h * 0.3)), loop(0, 0), { loop: true });
  m.sweep(mat, PR.cornice(Math.min(0.6, h * 0.45)), loop(0, h - 0.36 * Math.min(0.6, h * 0.45)), { loop: true });
  return m;
}

const STILL = { cloth_red: 'velvet', cloth_blue: 'velvet_blue' }, HANG = { cloth_red: 'hanging_red', cloth_blue: 'hanging_blue' };
/** Collide-only box (so heavy props need no collision triangles of their own). */
const proxy = (m, M, w, h, d, y0 = 0) => m.add(new Mesh().box('dark', [-w / 2, y0, -d / 2], [w / 2, y0 + h, d / 2], { colOnly: true, grid: false }), M);

export function dress(anchors) {
  const m = new Mesh(), rng = RNG(4242);
  /** Add a prop. Its triangles do not collide unless o.collide; cloth is windless unless o.banner. */
  const put = (mesh, M, o = {}) => { if (!o.banner) mesh.remat(o.hang ? HANG : STILL); if (!o.collide) mesh.flag(F_NOCOL); m.add(mesh, M); };
  let si = 0, bi = 0, di = 0;
  for (const a of anchors) {
    const p = a.p, ang = face(a.dir), M = at(p, ang);
    switch (a.type) {
      case 'statue': {
        si++;
        if (a.kind === 'bridge') {
          if (Math.abs(p[2] - BRIDGE.piers[1]) < 1) { put(P.brazier({ type: 'basket' }), M); proxy(m, M, 0.7, 1.3, 0.7); break; }
          put(plinth(1.5, 1.0, 1.4), M); proxy(m, M, 1.5, 2.6, 1.4);
          put(knight({ mat: 'statue', h: 3.3, lite: true, seed: si, pose: si % 2 ? 'sword' : 'shield', helm: si % 3 === 0 ? 'bascinet' : 'great' }), at([p[0], p[1] + 1.0, p[2]], ang));
        } else if (a.kind === 'niche') put(mourner({ mat: 'statue', h: 1.72, seed: si * 7, holds: ['book', 'none', 'lamp', 'bell'][si % 4] }), M);
        else if (a.kind === 'guard') { put(plinth(1.3, 0.7, 1.25, 'marble_w'), M); proxy(m, M, 1.3, 2.4, 1.25); put(knight({ mat: 'statue', h: 3.0, lite: true, seed: si * 3, helm: si % 2 ? 'great' : 'crown' }), at([p[0], p[1] + 0.7, p[2]], ang)); }
        else { put(knight({ mat: 'statue', h: 4.5, seed: si * 5, pose: 'sword' }), M); proxy(m, M, 1.6, 2.4, 1.6); }
        break;
      }
      case 'shield': put(shieldRelief({ mat: 'statue', h: 1.7 }), M); break;
      case 'portcullis': put(P.portcullis({ w: a.w + 0.5, h: 6.2 }), at([p[0], p[1] + 5.2, p[2]], 0)); break;
      case 'door': {
        const k = a.kind;
        if (k === 'small') put(P.door({ w: a.w, hs: a.hs, r: a.r, open: a.open ?? 0 }), M, { collide: true });
        else if (k !== 'oak') put(P.door({ w: a.w - 0.03, hs: a.hs, r: a.r, open: k === 'great' ? [1.25, 1.05] : [1.4, 1.4] }), M);
        break;
      }
      case 'sconce': put(P.torchSconce(), M); break;
      case 'brazier': put(P.brazier({ type: a.kind === 'basket' ? 'basket' : 'bowl' }), at(p, 0, a.kind === 'bowl-small' ? 0.5 : 1)); if (a.kind !== 'bowl-small') proxy(m, at(p), 0.8, 1.3, 0.8); break;
      case 'hedge': { const Mh = at(p, ang), w = a.w || 4.4, d = a.d || 0.95; put(hedge({ w, h: 0.72, d, seed: ++bi }), Mh); proxy(m, Mh, w, 0.8, d); break; }
      case 'hearth': {
        const h = new Mesh();
        for (const [x, r, a2] of [[-0.35, 0.11, 0.2], [0.3, 0.13, -0.3], [0, 0.1, 1.2]]) h.add(new Mesh().lathe('oak', [[0, -0.6], [r, -0.6], [r, 0.6], [0, 0.6]], { seg: 7 }), X(T(x, r + 0.02, 0.1), RY(a2), RX(PI / 2)));
        h.box('ember', [-0.7, 0, -0.3], [0.7, 0.07, 0.5], {});
        h.anchor('fire', [0, 0.2, 0.1], { s: a.s || 0.9 });
        put(h, M);
        break;
      }
      case 'dais': {
        const d = new Mesh();
        d.add(P.longTable({ len: 5.4, w: 1.05, h: 0.8 })); d.add(P.tableSetting({ len: 5.4, w: 1.05, rich: true }), T(0, 0.8, 0));
        for (const x of [-1.5, 0, 1.5]) d.add(P.highChair(), T(x, 0, -0.95));
        put(d, M); proxy(m, M, 5.4, 0.8, 1.05);
        break;
      }
      case 'longtable': {
        const d = new Mesh();
        d.add(P.longTable({ len: a.len, w: 0.95, h: 0.78 })); d.add(P.tableSetting({ len: a.len, w: 0.95 }), T(0, 0.78, 0));
        for (const s of [-1, 1]) d.add(P.bench({ len: a.len - 0.4 }), T(0, 0, s * 0.82));
        put(d, M); proxy(m, M, a.len, 0.78, 2.2);
        break;
      }
      case 'chandelier': put(P.chandelier({ d: a.d, n: 12, drop: a.drop }), at(p)); break;
      case 'banner': put(P.banner({ w: a.w, h: a.h, mount: a.mount, mat: ++di % 3 === 0 ? 'cloth_blue' : 'cloth_red' }), M, { banner: true }); break;
      case 'screen': {
        // timber screen across the low end of the hall, with a gallery over
        const s = new Mesh(), L = a.w;
        s.add(wall({ L, H: 3.3, t: 0.22, ext: 'oak', int: 'oak', trim: 'oak', sill: 'oak', ends: true, openings: [{ x: L * 0.28, w: 1.6, y0: 0, ys: 2.0, r: 1.5, orders: 1, step: 0.07 }, { x: L * 0.72, w: 1.6, y0: 0, ys: 2.0, r: 1.5, orders: 1, step: 0.07 }] }), T(-L / 2, 0, 0));
        s.box('oak', [-L / 2, 3.1, -0.22], [L / 2, 3.3, 3.0], {});
        s.add(balustrade(L, { h: 1.05, t: 0.14, mat: 'oak' }), T(-L / 2, 3.3, 0));
        put(s, M, { collide: true });
        break;
      }
      case 'carpet': put(P.carpetRunner({ w: a.w, len: a.len }), M); break;
      case 'altar': put(P.altar(), M); proxy(m, M, 2.5, 1.05, 1.0); break;
      case 'tomb': put(P.tombChest(), M); proxy(m, M, 2.32, 1.3, 0.92); if (++si % 2) put(effigy({ mat: 'statue', seed: si }), at([p[0], p[1] + 0.95, p[2]], ang + PI / 2)); break;
      case 'candlestand': put(P.candleStand({ n: a.n || 3 }), at(p)); proxy(m, at(p), 0.3, 1.5, 0.3); break;
      case 'lamp': put(P.lantern({ chain: a.drop || 2 }), at(p)); break;
      case 'throne': put(P.throne(), M); proxy(m, M, 2.06, 2.0, 1.9); break;
      default: break;
    }
  }
  setPieces(m, put, rng);
  return m;
}

/** Wrought-iron lamp standard: a post, a scrolled arm, a lantern. Origin at the foot; the lantern hangs toward +Z. */
function lampPost(h = 2.7) {
  const m = new Mesh(), sq = [[-0.03, -0.03], [0.03, -0.03], [0.03, 0.03], [-0.03, 0.03]];
  m.lathe('iron', [[0, 0], [0.16, 0], [0.16, 0.05], [0.07, 0.12], [0.045, 0.3], [0.035, 0.34], [0, 0.34]], { seg: 8 });
  m.sweep('iron', sq, polyFrames([[0, 0.3, 0], [0, h, 0]], { up: [0, 0, 1] }), { closed: true, caps: true });
  const arm = []; for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI * 0.5; arm.push([0, h - 0.5 + Math.sin(a) * 0.5, 0.55 * (1 - Math.cos(a))]); }
  m.sweep('iron', [[-0.018, -0.018], [0.018, -0.018], [0.018, 0.018], [-0.018, 0.018]], polyFrames(arm, { up: [1, 0, 0] }), { closed: true, caps: true });
  m.add(P.lantern({ chain: 0.12 }), T(0, h - 0.14, 0.55));
  return m;
}

function setPieces(m, put, rng) {
  const Z1 = BRIDGE.z1;
  // lamps along the bridge, one on each refuge, and round the courts
  for (const zp of BRIDGE.piers) for (const sx of [-1, 1]) put(lampPost(2.9), at([sx * 6.05, 0, zp + 1.0], sx > 0 ? -PI / 2 : PI / 2));
  put(lampPost(2.6), at([9.9, 0, 39.2], -0.6)); put(lampPost(2.6), at([11.5, 0, 21.5], -PI / 2));
  for (const zu of [-48, -27.5, -3]) put(lampPost(2.8), atU(-47.1, 0, zu, PI / 2));
  // ── the bridgehead: two colossi keep the road
  for (const sx of [-1, 1]) {
    put(plinth(4.2, 3.2, 4.0, 'ashlar'), T(sx * 9.2, -0.2, Z1 + 5.5), { collide: true });
    put(knight({ mat: 'statue', h: 11.5, seed: sx > 0 ? 3 : 8, helm: sx > 0 ? 'great' : 'crown', pose: 'sword' }), at([sx * 9.2, 3.0, Z1 + 5.5], 0));
    put(P.brazier({ type: 'bowl' }), at([sx * 5.4, 0.02, Z1 + 2.2])); proxy(m, at([sx * 5.4, 0, Z1 + 2.2]), 0.9, 1.3, 0.9);
    put(P.banner({ mount: 'pole', pole: 7.5, w: 1.3, h: 4.2, mat: 'cloth_red' }), at([sx * 5.6, 0.02, Z1 + 9.5], PI), { banner: true });
  }
  { const x = 15.5, z = Z1 + 21, y = landHeight(x, z) - 0.2; put(deadTree({ seed: 5, height: 7.5, wind: [0.9, 0, -0.45] }), T(x, y, z)); proxy(m, T(x, y, z), 0.7, 3, 0.7); }
  put(grassPatch({ w: 30, d: 16, count: 240, seed: 3 }), T(-22, landHeight(-22, Z1 + 16) + 0.05, Z1 + 16));
  put(grassPatch({ w: 30, d: 16, count: 240, seed: 4 }), T(24, landHeight(24, Z1 + 16) + 0.05, Z1 + 16));

  // ── lower court: the old oak in its kerbed bed
  const ox = -21, oz = 33;
  const bed = new Mesh();
  bed.lathe('trim', [[5.2, 0], [5.2, 0.34], [5.08, 0.46], [4.75, 0.46], [4.75, 0.3]], { seg: 28 });
  bed.lathe('dirt', [[4.76, 0.34], [0, 0.4]], { seg: 28, uv: 'box' });
  put(bed, T(ox, 0, oz), { collide: true });
  put(oak({ seed: 2, height: 14, spread: 17 }), T(ox, 0.36, oz), { collide: true });
  put(fallenLeaves({ w: 20, d: 18, count: 520, seed: 9, drift: 0.2 }), T(ox + 1.5, 0.0, oz + 1));
  put(fallenLeaves({ w: 8, d: 3, count: 160, seed: 10, drift: 0.9 }), X(T(ox - 12, 0.0, oz + 6), RY(PI / 2)));
  put(grassPatch({ w: 8.6, d: 8.6, count: 70, seed: 6, hMax: 0.5 }), T(ox, 0.38, oz));
  // well, cart, working corner under a lean-to on the east wall
  put(P.well({ frame: 'iron' }), T(8.2, 0, 41)); proxy(m, T(8.2, 0, 41), 2.3, 1.0, 2.3);
  put(P.cart({ hay: true }), at([8.5, 0, 25.5], 2.4)); proxy(m, at([8.5, 0, 26.2], 2.4), 2.0, 1.5, 4.2);
  const lean = new Mesh(), lx0 = 11.3, lx1 = 15.75, lz0 = 13.6, lz1 = 31.4, beam = (w, d) => [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
  for (let i = 0; i < 5; i++) { const z = lz0 + 0.2 + i * (lz1 - lz0 - 0.4) / 4; lean.box('oak', [lx0 + 0.1, 0, z - 0.12], [lx0 + 0.34, 3.05, z + 0.12], { ch: 0.02, tint: 'rand' }); lean.sweep('oak', beam(0.16, 0.2), polyFrames([[lx0 + 0.22, 3.2, z], [lx1, 4.55, z]], { up: [0, 0, 1] }), { closed: true, caps: true }); lean.sweep('oak', beam(0.12, 0.14), polyFrames([[lx0 + 0.22, 2.2, z], [lx0 + 1.2, 3.25, z]], { up: [0, 0, 1] }), { closed: true, caps: true }); }
  lean.sweep('oak', beam(0.22, 0.24), polyFrames([[lx0 + 0.22, 3.12, lz0], [lx0 + 0.22, 3.12, lz1]]), { closed: true, caps: true });
  lean.quad('slate', [lx0 - 0.35, 3.18, lz1 + 0.3], [lx1, 4.72, lz1 + 0.3], [lx1, 4.72, lz0 - 0.3], [lx0 - 0.35, 3.18, lz0 - 0.3], { uv: [[0, 0], [0, 4.7], [18, 4.7], [18, 0]] });
  lean.quad('oak', [lx0 - 0.35, 3.1, lz0 - 0.3], [lx1, 4.64, lz0 - 0.3], [lx1, 4.64, lz1 + 0.3], [lx0 - 0.35, 3.1, lz1 + 0.3], { uv: [[0, 0], [4.7, 0], [4.7, 18], [0, 18]] });
  put(lean, null);
  put(P.anvil(), at([13.2, 0, 16.4], 0.5));
  for (const [x, z, k] of [[14.9, 14.6, 0], [15.1, 15.6, 1], [14.3, 14.9, 0], [14.8, 19.2, 2], [15.0, 20.4, 2], [14.2, 21.6, 3], [15, 22.9, 0], [14.9, 24, 0], [14.1, 28.6, 4], [14.8, 29.6, 4], [13.4, 30.2, 5]]) {
    const q = k === 0 ? P.barrel({ hoops: rng() < 0.5 ? 'iron' : 'withy' }) : k === 1 ? P.barrel({ lie: true }) : k === 2 ? P.crate() : k === 3 ? P.sack({ lie: rng() < 0.5 }) : k === 4 ? P.hayBale() : P.bucket();
    put(q, at([x, 0, z], rng() * 6.28));
  }
  proxy(m, T(14.7, 0, 22), 1.9, 1.1, 17);
  put(P.weaponRack({ n: 6 }), at([15.4, 0, 26.3], -PI / 2));
  // drill yard by the west wall, with scaffolding where the wall is under repair
  for (const [x, z, a] of [[-31, 19, 0.4], [-34, 24.5, -0.3]]) { put(P.trainingDummy(), at([x, 0, z], a)); proxy(m, at([x, 0, z]), 0.5, 1.8, 0.5); }
  put(P.swordStand({ n: 5 }), at([-36.3, 0, 17.5], PI / 2));
  put(P.scaffold({ w: 6.5, h: 7.6, levels: 3, dress: true }), at([-37.75, 0, 44], PI / 2));
  // fire and colour
  for (const sx of [-1, 1]) { put(P.brazier({ type: 'basket' }), at([sx * 4.4, 0, 52.4])); proxy(m, at([sx * 4.4, 0, 52.4]), 0.7, 1.3, 0.7); put(P.banner({ mount: 'hang', w: 1.5, h: 5.2, mat: 'cloth_red' }), at([sx * 3.4, 9.6, 54.28], PI), { banner: true }); }
  put(P.banner({ mount: 'hang', w: 1.6, h: 5.6, mat: 'cloth_red' }), at([11.6, 10.4, 8.86], 0), { banner: true });
  put(P.banner({ mount: 'hang', w: 1.6, h: 5.6, mat: 'cloth_blue' }), at([-12.6, 10.6, 14.85], 0), { banner: true });
  // ivy and weeds
  put(ivy({ w: 9, h: 9.5, seed: 11, density: 1.2 }), T(11.2, 0, 8.64));
  put(ivy({ w: 10, h: 7, seed: 12 }), X(T(-27, 0, 53.76), RY(PI)));
  put(ivy({ w: 7, h: 6, seed: 13 }), X(T(-37.76, 0, 30), RY(PI / 2)));
  put(ivy({ w: 6, h: 3, seed: 14, hang: true }), T(3.5, UP - 0.2, 8.66));
  // (the weeds at the foot of the south and east curtains stop where the wall stairs now stand, and grow along their feet)
  const WE = WALKSTAIR.E, WS = WALKSTAIR.S, under = {
    22: (x, z) => x - 10 > WS.solidTo - 0.1 && x - 10 < WS.foot + 0.15 && z + 53.2 > WS.face - WS.w - 0.1,
    23: (x, z) => z + 44 < 51.75 && x + 14.9 > WE.face - WE.w - 0.1,
  };
  for (const [x, z, w, d, n, s] of [[-37, 36, 1.6, 30, 70, 21], [-10, 53.2, 40, 1.4, 80, 22], [14.9, 44, 1.6, 18, 40, 23], [2, 9.4, 12, 1.2, 30, 24]]) put(grassPatch({ w, d, count: n, seed: s, hMax: 0.42, skip: under[s] }), T(x, 0.0, z));
  put(grassPatch({ w: 0.7, d: 20.6, count: 46, seed: 25, hMax: 0.4 }), T(WE.face - WE.w - 0.32, 0, WE.foot + 10.6));
  put(grassPatch({ w: WS.foot - WS.solidTo - 0.6, d: 0.6, count: 34, seed: 26, hMax: 0.4 }), T((WS.foot + WS.solidTo) / 2 - 0.2, 0, WS.face - WS.w - 0.3));

  // ── upper ward
  // a bell-cote on the edge of the parvis, looking out to sea: the bell that has never rung
  const bc = new Mesh();
  bc.add(wall({ L: 5.6, H: 7.4, t: 1.1, gable: 2.0, ends: true, plinth: { h: 0.9, p: 0.15 }, strings: [4.4], openings: [{ x: 2.8, w: 3.1, y0: 0, ys: 3.9, r: 2.7, orders: 2, step: 0.14, kind: 'door' }] }), T(-2.8, 0, 0.55));
  put(bc, atU(-43.2, 0, -9.5, PI / 2), { collide: true });
  const bell = new Mesh().add(P.bell({ d: 1.55 }), T(0, 5.75, 0));
  bell.sweep('oak', [[-0.14, -0.16], [0.14, -0.16], [0.14, 0.16], [-0.14, 0.16]], polyFrames([[-1.9, 5.9, 0], [1.9, 5.9, 0]]), { closed: true, caps: true });
  put(bell, atU(-43.2, 0, -9.5, PI / 2));
  for (const zu of [-33.5, -22, 1]) put(P.banner({ mount: 'pole', pole: 7, w: 1.2, h: 3.8, mat: zu === -22 ? 'cloth_blue' : 'cloth_red' }), atU(-46.6, 0, zu, -PI / 2), { banner: true });
  for (const zu of [-19.2, -13.6]) { put(P.brazier({ type: 'bowl' }), atU(-27.6, 0, zu)); proxy(m, atU(-27.6, 0, zu), 0.9, 1.3, 0.9); }
  // forecourt before the cloister door: mourners against the wall either side of it, braziers standing out along the approach
  for (const sx of [-1, 1]) {
    put(P.brazier({ type: 'basket' }), atU(sx * 2.5, 0, 17.4)); proxy(m, atU(sx * 2.5, 0, 17.4), 0.7, 1.3, 0.7);
    put(plinth(1.3, 0.8, 1.25), atU(sx * 3.3, 0, 14.52)); proxy(m, atU(sx * 3.3, 0, 14.52), 1.3, 2.4, 1.25);
    put(mourner({ mat: 'statue', h: 1.9, seed: 50 + sx, holds: sx > 0 ? 'lamp' : 'book' }), atU(sx * 3.3, 0.8, 14.52, 0));
  }
  put(ivy({ w: 3.2, h: 6.6, seed: 31, density: 1.15 }), atU(-10.5, 0, 13.64));
  put(ivy({ w: 2.6, h: 4.2, seed: 32, density: 0.8 }), atU(10.6, 0, 13.64));
  put(ivy({ w: 8, h: 9, seed: 33 }), atU(-25.2, 0, -12.66));
  // hangings in the great hall: tapestries in the middle of alternate bays, shields on the piers beside the hearth
  { const hsp = (HALL.x1 - HALL.x0) / HALL.nT;
    for (const k of [1, 3, 5]) put(P.tapestry({ w: 3.4, h: 3.6, mat: k === 3 ? 'cloth_red' : 'cloth_blue' }), atU(HALL.x0 + hsp * (k + 0.5), 6.4, HALL.z1 - 0.1, PI), { hang: true });
    for (const k of [3, 6]) put(P.shield({ w: 0.8, h: 1.0 }), atU(HALL.x0 + hsp * k, 3.25, HALL.z0 + 0.1, 0)); }
  put(P.lectern({ book: true }), atU(-17, 0.34, -16.4, PI * 0.7));
  put(P.chest(), atU(-23.2, 0.34, -26.6, PI / 2));
  for (const [x, z] of [[-18.8, -25.2], [-18.8, -17.2]]) put(P.candleStand({ n: 7 }), atU(x, 0.02, z));
  // chapel: more light
  for (const zu of [-3.6, 3.6]) put(P.candleStand({ n: 3 }), atU(17.2, 0.02, zu));
}

/** The bridgehead plaza and the road down to it from the mainland. */
export function headland() {
  const m = new Mesh(), Z1 = BRIDGE.z1;
  // paved platform at the end of the bridge, with a low wall toward the drop
  floorPoly(m, 'flag', [[-12.5, Z1 - 1.5], [-12.5, Z1 + 12.5], [12.5, Z1 + 12.5], [12.5, Z1 - 1.5]], 0.02);
  m.box('ashlar', [-13, -6, Z1 - 2], [13, 0.02, Z1 + 13], { skip: 'Y' });
  for (const sx of [-1, 1]) {
    const w = new Mesh().add(wall({ L: 8.2, H: 1.15, t: 0.55, ends: true }), T(0, 0, 0));
    w.sweep('trim', PR.coping(0.72, 0.2), polyFrames([[-0.05, 1.14, -0.275], [8.25, 1.14, -0.275]]), { closed: true, caps: true });
    m.add(w, sx > 0 ? X(T(12.5, 0, Z1 - 1.6), RY(PI)) : X(T(-4.3, 0, Z1 - 1.6), RY(PI)));
    m.add(new Mesh().add(w), X(T(sx * 12.7, 0, Z1 + (sx > 0 ? 6.8 : -1.4)), RY(sx > 0 ? PI / 2 : -PI / 2)));
  }
  // the road: a ribbon of setts following the ground
  const n = 26, pts = [];
  for (let i = 0; i <= n; i++) { const z = Z1 + 12.3 + i * 1.6, x = Math.sin(i * 0.11) * 1.6; pts.push([x, landHeight(x, z) + 0.07, z]); }
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[i + 1], w = 3.2 + Math.min(1.2, i * 0.08);
    m.quad('cobble', [b[0] - w, b[1], b[2]], [b[0] + w, b[1], b[2]], [a[0] + w, a[1], a[2]], [a[0] - w, a[1], a[2]], { uv: [[b[0] - w, b[2]], [b[0] + w, b[2]], [a[0] + w, a[2]], [a[0] - w, a[2]]], group: 1 });
    m.quad('flag', [b[0] - 1.4, b[1] + 0.012, b[2]], [b[0] + 1.4, b[1] + 0.012, b[2]], [a[0] + 1.4, a[1] + 0.012, a[2]], [a[0] - 1.4, a[1] + 0.012, a[2]], { uv: [[b[0] - 1.4, b[2]], [b[0] + 1.4, b[2]], [a[0] + 1.4, a[2]], [a[0] - 1.4, a[2]]], noCollide: true, group: 2 });
  }
  return m;
}

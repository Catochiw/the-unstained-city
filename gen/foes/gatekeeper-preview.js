// node gen/foes/gatekeeper-preview.js [rest|parts|helm|door|mace|keys|pose|all] → out/foes/gatekeeper/pre-*.png
// Offline contact sheets of the keeper of the gate (back faces show magenta). Poses use the runtime's own rig maths.
import fs from 'node:fs';
import { Mesh } from '../lib/mesh.js';
import { preview, orbit } from '../lib/raster.js';
import { T, S, RX, RY, RZ, X, PI, add, sub, mul, norm, cross } from '../lib/math.js';
import { _parts as K } from '../kit/statue.js';
import { scaleRig } from '../actors/rig.js';
import { foeRig } from './gatekeeper.js';
import { Rig } from '../../public/js/game/rig.js';
import { K as KEY, toPose } from '../../public/js/game/stance.js';

const dir = new URL('../../out/foes/gatekeeper/', import.meta.url).pathname; fs.mkdirSync(dir, { recursive: true });
const out = (n) => dir + 'pre-' + n + '.png', what = process.argv[2] || 'all', t0 = Date.now(), want = (k) => what === 'all' || what === k;
const colors = { gateiron: [0.2, 0.175, 0.155], gatestrap: [0.07, 0.066, 0.064], gatebrass: [0.5, 0.38, 0.17], gateoak: [0.2, 0.15, 0.1], gatewash: [0.68, 0.64, 0.54], wardmail: [0.09, 0.09, 0.1], gauntleather: [0.13, 0.08, 0.05], shieldpad: [0.22, 0.14, 0.09], dark: [0.012, 0.012, 0.014], glow_ember: [2.2, 0.6, 0.12] };
const sheet = (name, m, cams, o = {}) => { const r = preview(out(name), m, cams, { w: 420, h: 560, ss: 2, cols: 4, colors, ...o }); console.log(name.padEnd(14), String(r.tris).padStart(7), 'tris', Date.now() - t0, 'ms'); };
const look = (eye, target, fov = 30) => ({ eye, target, fov });

const w = foeRig(), { parts, rig, J } = w;
if (want('count') || what === 'all') { let tot = 0; for (const [n, m] of Object.entries(parts)) { tot += m.triCount; console.log('  ' + n.padEnd(12), String(m.triCount).padStart(6)); } console.log('  total       ', String(tot).padStart(6)); console.log('  height', rig.height.toFixed(3), 'all', rig.heightAll.toFixed(3), '→ at 1.5:', (rig.height * 1.5).toFixed(2), (rig.heightAll * 1.5).toFixed(2), 'offhand', JSON.stringify(rig.offhand), 'weapon', JSON.stringify(rig.weapon)); }

/** The parts put together as the runtime does it for a pose (kit size × k). */
function posed(pose, k = 1) {
  const desc = scaleRig(rig, k), R = new Rig(desc, 1), o = R.solve(pose(desc)), m = new Mesh();
  desc.parts.forEach((p, i) => { const M = new Float64Array(16); for (let j = 0; j < 16; j++) M[j] = o[i * 16 + j]; m.add(parts[p.name], X(M, S(k))); });
  return { mesh: m, rig: R };
}
const feetOf = (k, s, at = [0, 0, 0]) => { const f = {}; for (const sd of ['R', 'L']) { const [x, z, yaw] = k.feet[sd]; f[sd] = { pos: [at[0] + x * s, at[1], at[2] + z * s], yaw, pitch: 0, lift: 0 }; } return f; };
const stance = (o) => (desc) => { const k = KEY(o); return toPose(k, desc.scale, { pos: [0, 0, 0], yaw: 0 }, feetOf(k, desc.scale)); };
/** Rest: every part at its pivot, the hands on the ends of the arms, the mace and the door in them. */
function rest() {
  const m = new Mesh(), hm = {};
  for (const p of rig.parts) if (p.pivot) m.add(parts[p.name], T(...J[p.pivot]));
  for (const [sd, sx] of [['R', -1], ['L', 1]]) { hm[sd] = K.handMatrix(J['wr' + sd], norm(sub(J['wr' + sd], J['el' + sd])), [sx, 0, 0.25]); m.add(parts['hand' + sd], hm[sd]); }
  const H = hm.R, col = (i) => [H[i * 4], H[i * 4 + 1], H[i * 4 + 2]], blade = mul(col(0), -1), edge = col(1), flat = cross(edge, blade), g = rig.hand.grip, o = add([H[12], H[13], H[14]], add(add(mul(col(0), g[0]), mul(col(1), g[1])), mul(col(2), g[2])));
  m.add(parts.weapon, new Float64Array([edge[0], edge[1], edge[2], 0, blade[0], blade[1], blade[2], 0, flat[0], flat[1], flat[2], 0, o[0], o[1], o[2], 1]));
  m.add(parts.offhand, hm.L);
  for (const d of rig.dangles || []) m.add(parts[d.name], T(...add(J[rig.parts.find((p) => p.name === d.part).pivot], d.pivot)));
  return m;
}
// how it was stood for the stills (gen/foes/gatekeeper-shots.js holds the same): every hand reaches with nothing to spare in 'raised'
const feet = { R: [-0.24, -0.15, -0.45], L: [0.22, 0.2, 0.15] };
export const GUARD = { hips: [0, -0.06, 0], hipYaw: 0.2, spine: [0.08, 0.05, 0], grip: [-0.41, -0.47, 0.2], blade: [-0.3, 0.72, 0.62], edge: [1, 0, 0], left: { at: [0.14, -0.35, 0.36], fingers: [-1, 0.04, 0.12], back: [0.12, 0.04, 1] }, feet };
export const RAISED = { hips: [0, -0.1, 0.02], hipYaw: 0.26, spine: [0.1, 0.09, 0], grip: [-0.43, -0.4, 0.06], blade: [-0.55, 0.25, 0.3], edge: [1, 0, 0], left: { at: [0.04, -0.07, 0.42], fingers: [-1, 0, 0.04], back: [0.04, 0, 1] }, feet };
export const WIND = { hips: [0, -0.08, -0.04], hipYaw: -0.22, spine: [-0.28, 0.02, 0], grip: [-0.44, 0.27, -0.1], blade: [-0.25, 0.85, -0.45], edge: [1, 0, 0], left: { at: [0.2, -0.32, 0.34], fingers: [-1, 0, 0.3], back: [0.3, 0.04, 1] }, feet };

if (want('rest')) { const m = rest(), c = [0, 0.82, 0], cam = (az, el = 6, d = 6.4) => look([c[0] + Math.sin(az * PI / 180) * d, c[1] + Math.sin(el * PI / 180) * d, c[2] + Math.cos(az * PI / 180) * d], c, 22);
  sheet('rest', m, [cam(0), cam(35), cam(90), cam(180), cam(-35), cam(-90)], { w: 520, h: 640, cols: 3 }); }
if (want('pose')) {
  for (const [name, key] of [['guard', GUARD], ['raised', RAISED], ['wind', WIND]]) {
    const { mesh: m } = posed(stance(key), 1.5), c = [0, 1.25, 0], cam = (az, el = 4, d = 9.5) => look([c[0] + Math.sin(az * PI / 180) * d, c[1] + Math.sin(el * PI / 180) * d, c[2] + Math.cos(az * PI / 180) * d], c, 22);
    sheet('pose-' + name, m, [cam(0), cam(40), cam(-40), cam(180), { eye: [0, 1.68, 2.8], target: [0, 2.0, 0], fov: 60 }], { w: 500, h: 640, cols: 5 });
  }
}
if (want('helm')) { const m = new Mesh().add(parts.head, T(...J.neck)).add(parts.torso, T(...J.waist)).add(parts.pauldronL, T(...J.shL)).add(parts.pauldronR, T(...J.shR)), c = [0, J.neck[1] + 0.16, 0.02], cam = (az, el, d = 1.9) => look([c[0] + Math.sin(az * PI / 180) * d * Math.cos(el * PI / 180), c[1] + Math.sin(el * PI / 180) * d, c[2] + Math.cos(az * PI / 180) * d * Math.cos(el * PI / 180)], c, 26);
  sheet('helm', m, [cam(0, 0), cam(30, 8), cam(90, 4), cam(180, 8), cam(20, -22), cam(-40, 30)], { w: 560, h: 620, cols: 3 }); }
if (want('door')) { const m = new Mesh().add(parts.offhand, RZ(PI / 2)).add(parts.handL, RZ(PI / 2));
  sheet('door', m, [orbit(m, 0, 2, 3.6, 26), orbit(m, 32, 10, 3.6, 26), orbit(m, 180, 2, 3.6, 26), orbit(m, 212, 14, 3.6, 26), orbit(m, 90, 0, 3.6, 26), orbit(m, 12, 6, 1.5, 26)], { w: 520, h: 700, cols: 3 }); }
if (want('mace')) { const m = new Mesh().add(parts.weapon);
  sheet('mace', m, [orbit(m, 0, 4, 3.4, 26), orbit(m, 30, 14, 3.4, 26), orbit(m, 90, 4, 3.4, 26), orbit(m, 20, 40, 1.7, 26), orbit(m, 30, -30, 3.4, 26)], { w: 360, h: 700, cols: 5 });
  const k = new Mesh().add(parts.keys); sheet('keys', k, [orbit(k, 0, 4, 3.2, 26), orbit(k, 40, 10, 3.2, 26), orbit(k, 90, 0, 3.2, 26)], { w: 360, h: 520, cols: 3 }); }
if (what === 'quick') {   // a cheap look at the pieces that changed last: head and shoulders (two views), the mace, the door's face
  const m = new Mesh().add(parts.head, T(...J.neck)).add(parts.torso, T(...J.waist)).add(parts.pauldronL, T(...J.shL)).add(parts.pauldronR, T(...J.shR)), c = [0, J.neck[1] + 0.1, 0.02];
  const cam = (az, el, d = 2.3) => look([c[0] + Math.sin(az * PI / 180) * d * Math.cos(el * PI / 180), c[1] + Math.sin(el * PI / 180) * d, c[2] + Math.cos(az * PI / 180) * d * Math.cos(el * PI / 180)], c, 26);
  sheet('q-helm', m, [cam(0, -4), cam(34, 12)], { w: 560, h: 520, cols: 2, ss: 1 });
  const k = new Mesh().add(parts.weapon); sheet('q-mace', k, [look([0.25, 0.3, 1.5], [0, 0.2, 0], 28), look([0.2, 0.62, 0.5], [0, 0.4, 0], 28)], { w: 300, h: 520, cols: 2, ss: 1 });
}

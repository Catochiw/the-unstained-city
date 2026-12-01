// node gen/foes/admiral-preview.js [rest|helm|lantern|hanger|pose|quick|all] [--stance=guard,cutL_w2,…] → out/foes/admiral/pre-*.png
// Offline contact sheets of the drowned admiral (back faces show magenta). Poses use the runtime's own rig maths and the
// stances of public/js/game/foes/admiral.js (the skirts are cloth the runtime hangs: not drawn here).
import fs from 'node:fs';
import { Mesh } from '../lib/mesh.js';
import { preview, orbit } from '../lib/raster.js';
import { T, S, RZ, X, PI, add, sub, mul, norm, cross } from '../lib/math.js';
import { _parts as K } from '../kit/statue.js';
import { scaleRig } from '../actors/rig.js';
import { foeRig } from './admiral.js';
import { Rig } from '../../public/js/game/rig.js';
import { toPose } from '../../public/js/game/stance.js';

const dir = new URL('../../out/foes/admiral/', import.meta.url).pathname; fs.mkdirSync(dir, { recursive: true });
const args = process.argv.slice(2), what = args.find((a) => !a.startsWith('--')) || 'all', flag = (k) => (args.find((a) => a.startsWith(`--${k}=`)) || '').split('=')[1];
const out = (n) => dir + 'pre-' + n + '.png', t0 = Date.now(), want = (k) => what === 'all' || what === k;
const colors = { admplate: [0.13, 0.105, 0.09], admwool: [0.028, 0.034, 0.055], admfacing: [0.11, 0.022, 0.024], admsash: [0.15, 0.03, 0.03], admlace: [0.36, 0.28, 0.1], admbrass: [0.24, 0.17, 0.08],
  admhide: [0.05, 0.035, 0.025], admboot: [0.025, 0.022, 0.02], admrope: [0.16, 0.13, 0.08], admblade: [0.2, 0.18, 0.16], admcoral: [0.42, 0.07, 0.05], admshell: [0.5, 0.47, 0.42], admweed: [0.06, 0.06, 0.02],
  glow_seafire: [1.2, 4, 2.6], glow_seaglass: [0.1, 0.5, 0.36], dark: [0.01, 0.012, 0.012], admskirt: [0.028, 0.034, 0.055] };
const sheet = (name, m, cams, o = {}) => { const r = preview(out(name), m, cams, { w: 420, h: 560, ss: 2, cols: 4, colors, ...o }); console.log(name.padEnd(14), String(r.tris).padStart(7), 'tris', Date.now() - t0, 'ms'); };
const look = (eye, target, fov = 30) => ({ eye, target, fov });

const w = foeRig(), { parts, rig, J } = w;

/** The parts put together as the runtime does it for a pose (kit size × k). */
function posed(pose, k = 1) {
  const desc = scaleRig(rig, k); desc.offhand = rig.offhand; const R = new Rig(desc, 1), o = R.solve(pose(desc)), m = new Mesh();
  desc.parts.forEach((p, i) => { const M = new Float64Array(16); for (let j = 0; j < 16; j++) M[j] = o[i * 16 + j]; m.add(parts[p.name], X(M, S(k))); });
  return { mesh: m, rig: R };
}
const feetOf = (kk, s) => { const f = {}; for (const sd of ['R', 'L']) { const [x, z, yaw] = kk.feet[sd]; f[sd] = { pos: [x * s, 0, z * s], yaw, pitch: 0, lift: 0 }; } return f; };
/** Rest: every part at its pivot, the hands on the ends of the arms, the hanger and the lantern in them, the sash's ends at their knot. */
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
if (want('count') || what === 'all') { let tot = 0; for (const [n, m] of Object.entries(parts)) { tot += m.triCount; console.log('  ' + n.padEnd(12), String(m.triCount).padStart(6)); } console.log('  total       ', String(tot).padStart(6)); console.log('  height', rig.height.toFixed(3), '→ at 2.0:', (rig.height * 2).toFixed(2)); }
if (want('rest')) { const m = rest(), c = [0, 1.05, 0], cam = (az, el = 4, d = 7.2) => look([c[0] + Math.sin(az * PI / 180) * d, c[1] + Math.sin(el * PI / 180) * d, c[2] + Math.cos(az * PI / 180) * d], c, 22);
  sheet('rest', m, [cam(0), cam(35), cam(90), cam(180), cam(-35), cam(-140)], { w: 520, h: 640, cols: 3 }); }
if (want('helm')) { const m = new Mesh().add(parts.head, T(...J.neck)).add(parts.torso, T(...J.waist)).add(parts.pauldronL, T(...J.shL)).add(parts.pauldronR, T(...J.shR)), c = [0, J.neck[1] + 0.12, 0.02], cam = (az, el, d = 2.3) => look([c[0] + Math.sin(az * PI / 180) * d * Math.cos(el * PI / 180), c[1] + Math.sin(el * PI / 180) * d, c[2] + Math.cos(az * PI / 180) * d * Math.cos(el * PI / 180)], c, 26);
  sheet('helm', m, [cam(0, 2), cam(32, 10), cam(90, 4), cam(180, 10), cam(-30, -14), cam(-120, 24)], { w: 560, h: 620, cols: 3 }); }
if (want('lantern')) { const m = new Mesh().add(parts.offhand, RZ(PI / 2)).add(parts.handL, RZ(PI / 2));
  sheet('lantern', m, [orbit(m, 0, 4, 2.4, 26), orbit(m, 40, 16, 2.4, 26), orbit(m, 90, 4, 2.4, 26), orbit(m, 180, 10, 2.4, 26), orbit(m, 30, -30, 2.4, 26), orbit(m, 0, 60, 2.4, 26)], { w: 460, h: 620, cols: 3 }); }
if (want('hanger')) { const m = new Mesh().add(parts.weapon, RZ(-PI / 2));      // laid flat, the point to the right, the edge down
  sheet('hanger', m, [look([0.46, 0.0, 1.55], [0.46, 0.0, 0], 34), look([0.46, 0.0, -1.55], [0.46, 0.0, 0], 34), look([0.06, 0.12, 0.42], [0.0, 0.0, 0], 34), look([0.06, -0.05, -0.42], [0.0, 0.0, 0], 34)], { w: 900, h: 320, cols: 2 }); }
if (want('pose') || what === 'stance') {
  const MV = (await import('../../public/js/game/foes/admiral.js')).MOVES, list = (flag('stance') || 'guard,post,cutL_w2,cutR_w2,chop_w2,board_w2,wash_w2,beacon_w2').split(',').filter((n) => MV.KEYS[n]);
  for (const name of list) {
    const kk = MV.KEYS[name], { mesh: m, rig: R } = posed((desc) => toPose(kk, desc.scale, { pos: [0, 0, 0], yaw: 0 }, feetOf(kk, desc.scale)), 2.0), c = [0, 2.0, 0], cam = (az, el = 4, d = 13) => look([c[0] + Math.sin(az * PI / 180) * d, c[1] + Math.sin(el * PI / 180) * d, c[2] + Math.cos(az * PI / 180) * d], c, 22);
    sheet('pose-' + name, m, [cam(0), cam(40), cam(-60), { eye: [0, 1.68, 3.4], target: [0, 2.3, 0], fov: 65 }], { w: 460, h: 600, cols: 4, ss: 1 });
    console.log(`  ${name}: miss R ${(R.w.miss.R / 2).toFixed(3)} L ${(R.w.miss.L / 2).toFixed(3)}`);
  }
}
if (what === 'quick') { const m = rest(), c = [0, 1.05, 0], cam = (az, el = 4, d = 7.2) => look([c[0] + Math.sin(az * PI / 180) * d, c[1] + Math.sin(el * PI / 180) * d, c[2] + Math.cos(az * PI / 180) * d], c, 22);
  sheet('quick', m, [cam(0), cam(35), cam(180)], { w: 420, h: 560, cols: 3, ss: 1 }); }

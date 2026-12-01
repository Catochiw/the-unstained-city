// Contact sheets for the props: node gen/kit/props-preview.js [name ...]
import { preview, orbit } from '../lib/raster.js';
import { Mesh } from '../lib/mesh.js';
import { T, RY, X } from '../lib/math.js';
import * as P from './props.js';

const out = (n) => new URL(`../../out/props/${n}.png`, import.meta.url).pathname;
const want = process.argv.slice(2);
export function sheet(name, mesh, o = {}) {
  if (want.length && !want.some((w) => name.startsWith(w))) return;
  const views = o.views || [[35, 18, 3.0], [-50, 8, 3.0], [205, 28, 3.0], [25, 12, 1.3]];
  const m = new Mesh().add(mesh), b = mesh.bounds(), cx = (b.lo[0] + b.hi[0]) / 2, cz = (b.lo[2] + b.hi[2]) / 2;
  const r = Math.max(b.hi[0] - b.lo[0], b.hi[2] - b.lo[2], (b.hi[1] - b.lo[1]) * 0.6) * 1.6 + 0.4, gy = o.gy ?? b.lo[1] - 0.001;
  if (o.ground !== false) m.quad('flag', [cx - r, gy, cz + r], [cx + r, gy, cz + r], [cx + r, gy, cz - r], [cx - r, gy, cz - r]);
  if (o.wall) m.quad('ashlar', [cx - r, gy, -0.001], [cx + r, gy, -0.001], [cx + r, b.hi[1] + r * 0.4, -0.001], [cx - r, b.hi[1] + r * 0.4, -0.001]);
  const cams = views.map((v) => (Array.isArray(v) ? orbit(mesh, v[0], v[1], v[2], v[3] ?? 36) : v));
  const t = Date.now();
  preview(out(name), m, cams, { w: o.w ?? 640, h: o.h ?? 640, cols: o.cols ?? 2, ss: 2, sun: o.sun });
  console.log(name.padEnd(18), String(mesh.triCount).padStart(6), 'tris', String(mesh.anchors.length).padStart(3), 'anchors', Date.now() - t, 'ms');
}

const S = {
  brazier_basket: () => sheet('brazier_basket', P.brazier({ type: 'basket' })),
  brazier_bowl: () => sheet('brazier_bowl', P.brazier({ type: 'bowl' })),
  torch: () => sheet('torch', P.torchSconce(), { wall: true, views: [[40, 10, 3.2], [-60, 5, 3.2], [15, 35, 3.0], [70, 0, 1.6]] }),
  candlestand: () => sheet('candlestand', new Mesh().add(P.candleStand({ n: 1 }), T(-0.9, 0, 0)).add(P.candleStand({ n: 3 })).add(P.candleStand({ n: 7, mat: 'bronze' }), T(0.9, 0, 0)), { views: [[20, 12, 1.9], [-40, 25, 1.9], [20, 30, 0.75], [160, 8, 1.9]] }),
  chandelier: () => sheet('chandelier', P.chandelier({ d: 3 }), { ground: false, views: [[30, -12, 2.6], [30, 28, 2.6], [10, 6, 0.8], [80, -40, 2.2]] }),
  lantern: () => sheet('lantern', P.lantern({ chain: 0.4 }), { ground: false }),
  chain: () => sheet('chain', new Mesh().add(P.chain([-1, 2, 0], [1, 2.2, 0], { sag: 0.5 })).add(P.chain([1.2, 2.4, 0], [1.2, 0.6, 0])), { ground: false, views: [[10, 5, 2.0], [40, 20, 0.5]], cols: 2 }),
  grille: () => sheet('grille', new Mesh().add(P.grille({ w: 1.2, h: 1.8 }), T(-0.8, 0, 0)).add(P.grille({ w: 1.0, h: 1.5, spikes: true, frame: false }), T(0.8, 0, 0))),
  portcullis: () => sheet('portcullis', P.portcullis()),
  door: () => sheet('door', P.door({ open: [0.0, 0.5] }), { views: [[20, 8, 2.9], [-35, 15, 2.9], [160, 12, 2.9], [12, 5, 0.9]] }),
  door_detail: () => sheet('door_detail', P.door(), { ground: false, views: [{ eye: [-0.9, 1.8, 2.2], target: [-0.9, 1.75, 0], fov: 40 }, { eye: [-0.2, 1.2, 0.8], target: [-0.25, 1.1, 0], fov: 45 }], cols: 2 }),
  door_back: () => sheet('door_back', P.door({ open: [0.0, 0.5] }), { sun: [0.5, 0.45, -0.75], views: [[160, 10, 2.9], [200, 5, 1.2]], cols: 2 }),
  door_rect: () => sheet('door_rect', new Mesh().add(P.doorRect({ open: 0.4 }), T(-0.8, 0, 0)).add(P.doorRect({ hinge: 'R' }), X(T(0.8, 0, 0), RY(Math.PI)))),
  bell: () => sheet('bell', P.bell(), { ground: false, views: [[25, 8, 2.8], [70, -25, 2.8], [0, 60, 3.0], [20, 12, 1.2]] }),
  throne: () => sheet('throne', P.throne(), { views: [[25, 8, 2.6], [-55, 14, 2.6], [200, 14, 2.6], [70, 5, 2.6]] }),
  throne_detail: () => sheet('throne_detail', P.throne(), { ground: false, views: [{ eye: [1.6, 1.5, 2.3], target: [0.2, 1.0, 0], fov: 40 }, { eye: [1.2, 4.6, 2.6], target: [0.1, 3.6, -0.55], fov: 40 }], cols: 2 }),
  altar: () => sheet('altar', P.altar()),
  tomb: () => sheet('tomb', P.tombChest()),
  table: () => sheet('table', new Mesh().add(P.longTable({ len: 4.2 })).add(P.tableSetting({ len: 4.2 }), T(0, 0.78, 0)).add(P.bench({ len: 3.6 }), T(0, 0, 0.85)).add(P.bench({ len: 3.6 }), T(0, 0, -0.85)), { views: [[30, 22, 2.2], [-70, 10, 2.2], [15, 45, 1.0], [80, 8, 1.2]] }),
  chair: () => sheet('chair', P.highChair()),
  lectern: () => sheet('lectern', P.lectern()),
  chest: () => sheet('chest', P.chest()),
  cooper: () => sheet('cooper', new Mesh().add(P.barrel()).add(P.barrel({ hoops: 'withy', h: 0.8, r: 0.3 }), T(0.85, 0, 0.1)).add(P.barrel({ lie: true }), T(-1.0, 0, 0.2)).add(P.crate(), T(0.2, 0, 1.0)).add(P.sack(), T(1.0, 0, 0.9)).add(P.sack({ lie: true, seed: 3 }), T(1.55, 0, 0.5)).add(P.bucket(), T(-0.6, 0, 1.1)), { views: [[25, 22, 2.1], [-60, 12, 2.1], [200, 30, 2.1], [10, 15, 0.9]] }),
  cart: () => sheet('cart', P.cart(), { views: [[40, 14, 2.2], [-65, 10, 2.2], [150, 25, 2.2], [75, 8, 1.0]] }),
  hay: () => sheet('hay', new Mesh().add(P.hayHeap()).add(P.hayBale(), T(1.6, 0, 0)).add(P.sheaf(), T(-1.5, 0, 0.2)), { views: [[25, 18, 2.2], [-60, 12, 2.2]], cols: 2 }),
  well: () => sheet('well', P.well(), { views: [[25, 14, 2.4], [-60, 8, 2.4], [20, 40, 1.4], [70, 5, 1.3]] }),
  well_oak: () => sheet('well_oak', P.well({ frame: 'oak' }), { views: [[25, 14, 2.4], [-60, 8, 2.4]], cols: 2 }),
  arms: () => sheet('arms', new Mesh().add(P.weaponRack()).add(P.swordStand(), T(1.8, 0, 0)).add(P.shield(), T(-1.6, 1.6, 0)).add(P.trainingDummy(), T(3.3, 0, 0)), { views: [[20, 12, 2.0], [-50, 10, 2.0], [200, 20, 2.0], [-10, 8, 0.7]] }),
  anvil: () => sheet('anvil', P.anvil()),
  scaffold: () => sheet('scaffold', P.scaffold(), { wall: true, views: [[40, 12, 2.2], [-50, 6, 2.2], [20, 40, 1.4], [70, 10, 1.0]] }),
  banner: () => sheet('banner', new Mesh().add(P.banner({ mount: 'hang' }), T(-2.2, 5.2, 0)).add(P.banner({ mount: 'pole', mat: 'cloth_blue', seed: 5 })).add(P.banner({ mount: 'wall', w: 1.1, h: 2.6, seed: 9 }), T(2.2, 4.6, 0)), { wall: true, gy: 0, views: [[25, 6, 2.2], [-55, 10, 2.2], [15, 20, 0.7], [80, 5, 1.6]] }),
  tapestry: () => sheet('tapestry', P.tapestry(), { wall: true, ground: false, views: [[20, 5, 2.4], [-60, 10, 2.4], [30, 20, 0.8], [75, 0, 1.2]] }),
  carpet: () => { const yAt = (x, z) => (z < 3 ? 0 : z < 3 + 5 * 0.34 ? Math.floor((z - 3) / 0.34 + 1) * 0.165 : 5 * 0.165); const st = new Mesh(); for (let i = 0; i < 5; i++) st.box('step', [-1.6, 0, 3 + i * 0.34], [1.6, (i + 1) * 0.165, 8], { skip: 'y' }); sheet('carpet', st.add(P.carpetRunner({ len: 7, yAt })), { views: [[50, 22, 1.9], [-70, 10, 1.9], [60, 18, 0.7], [200, 25, 1.9]] }); },
  yard: () => {
    const m = new Mesh(); let x = 0; const put = (p, w, z = 0) => { m.add(p, T(x + w / 2, 0, z)); x += w + 0.35; };
    m.box('trim', [-0.9, 0, -0.15], [-0.45, 1.8, 0.15]); // 1.8 m reference figure
    put(P.brazier({ type: 'basket' }), 0.8); put(P.brazier({ type: 'bowl' }), 1.2); put(P.candleStand({ n: 3 }), 0.7); put(P.barrel(), 0.8); put(P.crate(), 0.8); put(P.sack(), 0.5); put(P.bucket(), 0.4);
    put(P.anvil(), 0.9); put(P.well(), 2.6); put(P.cart({ hay: 0.4 }), 1.9, -1.5); put(P.weaponRack(), 1.8); put(P.swordStand(), 1.0); put(P.trainingDummy(), 1.3); put(P.chest(), 1.2);
    x = 0; const put2 = (p, w, dz = 0) => { m.add(p, T(x + w / 2, 0, -5 + dz)); x += w + 0.35; };
    m.box('trim', [-0.9, 0, -5.15], [-0.45, 1.8, -4.85]);
    put2(P.throne(), 2.2); put2(P.altar(), 2.6); put2(P.tombChest(), 2.5); put2(P.longTable(), 4.4); put2(P.bench(), 2.4, 1.0); put2(P.highChair(), 0.9); put2(P.lectern(), 0.8); put2(P.door(), 3.4); put2(P.doorRect(), 1.2); put2(P.portcullis(), 4.8);
    m.add(P.bell(), T(12, 4.6, -9)); m.add(P.chandelier(), T(5, 6.2, -9)); m.add(P.lantern(), T(8.8, 2.4, -9)); m.add(P.banner({ mount: 'pole' }), T(16, 0, -9)); m.add(P.scaffold(), T(22, 0, -10)); m.add(P.torchSconce(), T(1, 1.9, -9)); m.add(P.ladder(), T(-0.2, 0, -9));
    m.quad('flag', [-3, -0.001, 4], [30, -0.001, 4], [30, -0.001, -12], [-3, -0.001, -12]);
    preview(out('yard'), m, [{ eye: [12, 9, 20], target: [12.5, 1.2, -4], fov: 50 }, { eye: [-6, 3.2, 6], target: [8, 1.2, -4], fov: 55 }], { w: 1600, h: 800, cols: 1, ss: 2 });
    console.log('yard'.padEnd(18), String(m.triCount).padStart(6), 'tris');
  },
};
for (const k of Object.keys(S)) { if (k === 'yard' && want.length && !want.includes('yard')) continue; S[k](); }

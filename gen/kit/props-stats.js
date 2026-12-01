// Triangle counts, sizes and anchors of every prop: node gen/kit/props-stats.js
import * as P from './props.js';
const list = {
  'brazier basket': () => P.brazier(), 'brazier bowl': () => P.brazier({ type: 'bowl' }), torchSconce: () => P.torchSconce(), candle: () => P.candle(),
  'candleStand 1': () => P.candleStand(), 'candleStand 3': () => P.candleStand({ n: 3 }), 'candleStand 7': () => P.candleStand({ n: 7 }), 'chandelier d3': () => P.chandelier(), lantern: () => P.lantern(),
  'door 3.2': () => P.door(), doorRect: () => P.doorRect(), portcullis: () => P.portcullis(), 'chain 2m': () => P.chain([0, 2, 0], [0, 0, 0]), grille: () => P.grille(), bell: () => P.bell(),
  throne: () => P.throne(), altar: () => P.altar(), tombChest: () => P.tombChest(), 'longTable 4.2': () => P.longTable(), bench: () => P.bench(), highChair: () => P.highChair(), 'tableSetting 4': () => P.tableSetting(), candlestick: () => P.candlestick(), cushion: () => P.cushion(), lectern: () => P.lectern(), book: () => P.book(), chest: () => P.chest(),
  barrel: () => P.barrel(), 'barrel withy': () => P.barrel({ hoops: 'withy' }), crate: () => P.crate(), sack: () => P.sack(), bucket: () => P.bucket(), cart: () => P.cart(), hayHeap: () => P.hayHeap(), hayBale: () => P.hayBale(), sheaf: () => P.sheaf(),
  'well iron': () => P.well(), 'well oak': () => P.well({ frame: 'oak' }), 'weaponRack 6': () => P.weaponRack(), swordStand: () => P.swordStand(), sword: () => P.sword(), polearm: () => P.polearm('halberd'), shield: () => P.shield(), trainingDummy: () => P.trainingDummy(), anvil: () => P.anvil(), 'ladder 4': () => P.ladder(), scaffold: () => P.scaffold(),
  'banner hang': () => P.banner(), 'banner wall': () => P.banner({ mount: 'wall' }), 'banner pole': () => P.banner({ mount: 'pole' }), tapestry: () => P.tapestry(), 'carpetRunner 10': () => P.carpetRunner(),
};
let bad = 0;
for (const [k, f] of Object.entries(list)) {
  const m = f(), b = m.bounds(), sz = b.hi.map((v, i) => (v - b.lo[i]).toFixed(2)), fin = [...b.lo, ...b.hi].every(Number.isFinite); if (!fin) bad++;
  const an = {}; for (const a of m.anchors) an[a.type] = (an[a.type] || 0) + 1;
  console.log(k.padEnd(17), String(m.triCount).padStart(6), ' size', sz.join(' × ').padEnd(20), ' y', b.lo[1].toFixed(2), '…', b.hi[1].toFixed(2), fin ? '' : ' NaN!', Object.entries(an).map(([t, n]) => `${t}×${n}`).join(' '), [...m.parts.keys()].join(','));
}
console.log(bad ? 'BAD' : 'all finite');

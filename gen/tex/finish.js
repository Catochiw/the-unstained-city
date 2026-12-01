// Turns a generated set {w,h,tile,alb,height|nrm,rough,metal,ao?,alpha?,emis?} into PNGs + previews.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { F, normalFromHeight, aoFromHeight, writeAlbedo, writeNormal, writeLinear3, writeGrey, l2s } from './img.js';
import { litPreview, mapSheet } from './lit.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const TEX = path.join(ROOT, 'public/assets/tex'), PREV = path.join(ROOT, 'out/tex');

/**
 * o.nScale: normal strength multiplier · o.ao: {r1,d1,r2,d2,k1,k2} in metres, or false · o.height: also write _h.png ·
 * o.lit: options for the preview (tiles, persp, wall, transmit) · o.sheet: also write the raw-map sheet.
 */
export function finish(name, s, o = {}) {
  const { w, h } = s, texU = s.tile[0] / w, texV = s.tile[1] / h;
  const asF = (v, def) => (v instanceof F ? v : F.fill(w, h, v ?? def));
  s.rough = asF(s.rough, 0.8); s.metal = asF(s.metal, 0);
  if (!s.nrm) {
    if (s.height) s.nrm = normalFromHeight(s.height, texU, texV, o.nScale ?? 1);
    else { s.nrm = new Float32Array(w * h * 3); for (let i = 0; i < w * h; i++) s.nrm[i * 3 + 2] = 1; }
  }
  if (!s.ao) s.ao = s.height && o.ao !== false ? aoFromHeight(s.height, texU, o.ao || {}) : F.fill(w, h, 1);
  if (s.post) s.post(s.ao);            // colour work that depends on the occlusion (dirt in recesses…)
  const maps = ['a', 'n', 'orm'], meta = { w, h, tile: s.tile };
  writeAlbedo(`${TEX}/${name}_a.png`, w, h, s.alb, s.alpha || null);
  writeNormal(`${TEX}/${name}_n.png`, w, h, s.nrm);
  writeLinear3(`${TEX}/${name}_orm.png`, w, h, s.ao, s.rough, s.metal);
  if (o.height && s.height) { const hh = s.height.clone(), [lo, hi] = hh.range(); hh.norm01(); writeGrey(`${TEX}/${name}_h.png`, w, h, hh); maps.push('h'); meta.heightRange = [+lo.toFixed(5), +hi.toFixed(5)]; }
  if (s.emis) { writeAlbedo(`${TEX}/${name}_e.png`, w, h, s.emis); maps.push('e'); }
  if (s.alpha) meta.alpha = true;
  if (o.preview !== false) {
    if (o.x4) litPreview(s, `${PREV}/${name}_x4`, { tiles: 4, persp: false });        // the tile repeated 4×4, to catch anything that reads as a repeat
    litPreview(s, `${PREV}/${name}`, o.lit || {}); if (o.sheet) mapSheet(s, `${PREV}/${name}_maps.png`);
  }
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < w * h; i++) { if (s.alpha && s.alpha.d[i] < 0.5) continue; r += s.alb[i * 3]; g += s.alb[i * 3 + 1]; b += s.alb[i * 3 + 2]; n++; }
  const hx = (v) => Math.round(l2s(v / n) * 255).toString(16).padStart(2, '0');
  meta.maps = maps; meta.mean = `#${hx(r)}${hx(g)}${hx(b)}`; meta.roughMean = +s.rough.mean().toFixed(3);
  return meta;
}

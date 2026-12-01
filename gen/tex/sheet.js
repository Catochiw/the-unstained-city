// node gen/tex/sheet.js <out.png> <kind: persp|crop|top> name...   — contact sheet of existing previews (for quick review)
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { writePNG } from '../lib/png.js';

const PREV = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../out/tex');
function readPNG(file) {      // only what png.js writes: 8-bit, filter 0
  const b = fs.readFileSync(file); let o = 8, w = 0, h = 0, ch = 3; const idat = [];
  while (o < b.length) { const len = b.readUInt32BE(o), type = b.toString('ascii', o + 4, o + 8), data = b.subarray(o + 8, o + 8 + len); if (type === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); ch = [1, 0, 3, 0, 0, 0, 4][data[9]]; } else if (type === 'IDAT') idat.push(data); o += 12 + len; }
  const raw = zlib.inflateSync(Buffer.concat(idat)), px = new Uint8Array(w * h * ch);
  for (let y = 0; y < h; y++) raw.copy(px, y * w * ch, y * (w * ch + 1) + 1, (y + 1) * (w * ch + 1));
  return { w, h, ch, px };
}
const [out, kind, ...names] = process.argv.slice(2);
const cw = kind === 'crop' ? 384 : 512, chh = kind === 'crop' ? 384 : 320, cols = Math.min(4, names.length), rows = Math.ceil(names.length / cols);
const sheet = new Uint8Array(cw * cols * chh * rows * 3).fill(20);
names.forEach((n, i) => {
  const im = readPNG(`${PREV}/${n}_${kind === 'crop' ? 'crop' : 'lit'}.png`);
  // source rect: crop = whole image; persp = the right 1024×640 panel; top = the left panel
  const sw = kind === 'crop' ? im.w : kind === 'persp' ? 1024 : im.w - 1036, sh = kind === 'crop' ? im.h : kind === 'persp' ? 640 : im.h, sx0 = kind === 'persp' ? im.w - 1024 : 0;
  const ox = (i % cols) * cw, oy = Math.floor(i / cols) * chh, k = Math.max(sw / cw, sh / chh);
  for (let y = 0; y < chh; y++) for (let x = 0; x < cw; x++) {
    const X0 = Math.floor(x * k), Y0 = Math.floor(y * k), X1 = Math.max(X0 + 1, Math.floor((x + 1) * k)), Y1 = Math.max(Y0 + 1, Math.floor((y + 1) * k));
    if (X0 >= sw || Y0 >= sh) continue;
    let r = 0, g = 0, b = 0, c = 0;
    for (let yy = Y0; yy < Math.min(Y1, sh); yy++) for (let xx = X0; xx < Math.min(X1, sw); xx++) { const q = (yy * im.w + sx0 + xx) * im.ch; r += im.px[q]; g += im.px[q + 1]; b += im.px[q + 2]; c++; }
    const q = ((oy + y) * cw * cols + ox + x) * 3; sheet[q] = r / c; sheet[q + 1] = g / c; sheet[q + 2] = b / c;
  }
});
writePNG(out, cw * cols, chh * rows, sheet, 3);

// A worker for unpack.js: unzips and decodes one packed file at a time off the page's own thread (see offThread there).
import { unzip, decodeWorldChunk, decodeCollide, composeTexture, pixelsOf } from './unpack.js';

self.onmessage = async (e) => {
  const { id, kind } = e.data;
  try {
    if (kind === 'world') {
      const u8 = await unzip(e.data.body), out = [], transfer = []; let p = 8;
      for (const c of e.data.chunks) { let d; [p, d] = decodeWorldChunk(u8, p, c); out.push(d); transfer.push(d.position.buffer, d.aN.buffer, d.uv.buffer, d.aM.buffer, d.light.buffer, d.aD.buffer, d.index.buffer); }
      self.postMessage({ id, out }, transfer);
    } else if (kind === 'collide') {
      const buf = decodeCollide(await unzip(e.data.body), e.data.nv, e.data.ni);
      self.postMessage({ id, buf }, [buf]);
    } else if (kind === 'tex') {
      const [a, b] = await Promise.all(e.data.blobs.map((x) => pixelsOf(x)));
      const t = composeTexture(e.data.tex, a, b);
      self.postMessage({ id, ...t }, [t.data.buffer]);
    } else throw new Error('unknown job ' + kind);
  } catch (err) { self.postMessage({ id, error: String(err && err.message || err) }); }
};

// Loads the baked world (world.json + world.bin + collide.bin) into meshes — from the compact copies tools/pack.js makes
// (assets/pack/) when assets/pack/index.json lists them for this very world.json, from the original files otherwise (or
// with ?pack=0).
//
// A first visit starts on the world's first part alone (what is seen and walked around the start: tools/pack-plan.js),
// the collision whole and the maps that part needs, at half size. world.rest(camera) — main.js calls it once the gate is
// open — then brings the other parts in the background, the part nearest the pilgrim first, a few chunks a frame (each
// put on the GPU as it is added: no hitch when a part lands), and once the world is whole the maps at the size the
// quality asks for. Everything is read up front, as before, for the tools (?cam, ?shot, ?enc), with ?full=1, and for a
// returning visitor whose browser still holds the packed files.
// The daily challenge's arena is a part of its own, packed right after the first (pack index: arenaPart). loadWorld(…,
// { arena: true }) reads it with the first part, its maps as theirs, before it resolves — a daily link opens on the arena.
// Without it, a first visit starts on the first part alone, and the arena's part comes in the background in its turn.
import * as THREE from 'three';
import { ATMOS } from './sky.js';
import { packIndex, packURL, fetchBody, unzip, decodeWorldChunk, decodeCollide, fnv, offThread, prefetch } from './unpack.js';
import { game } from './game/state.js';

const WARM = 'unstained-city.citadel.packed';      // this browser has held every packed file of this build once: their signature
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* no storage */ } } };
/** Is this file in the browser's cache? true / false, or null where the browser cannot say. */
const cached = (url) => fetch(url, { cache: 'only-if-cached', mode: 'same-origin' }).then((r) => r.ok, () => false).catch(() => null);

/** opts.arena: also read the daily challenge's arena before resolving (see above). */
export async function loadWorld(scene, materials, shadows, onProgress = () => {}, opts = {}) {
  const Q = new URLSearchParams(location.search), bust = `?v=${Date.now()}`;
  const [infoText, pack, manifest] = await Promise.all([
    fetch('assets/world.json' + bust).then((r) => r.text()),
    packIndex(),
    fetch('assets/tex/manifest.json' + bust).then((r) => (r.ok ? r.json() : {})).catch(() => ({})),
  ]);
  const info = JSON.parse(infoText), key = fnv(infoText);
  const pw = pack && pack.world && pack.world.src === key ? pack.world : null, pc = pack && pack.collide && pack.collide.src === key ? pack.collide : null;
  if (info.atmos) {
    ATMOS.sunDir.fromArray(info.atmos.sunDir).normalize(); ATMOS.sunColor.fromArray(info.atmos.sunColor);
    for (const k of ['zenith', 'horizon', 'glow', 'ground']) ATMOS[k].fromArray(info.atmos[k]);
  }
  await materials.init(manifest, pack);
  materials.global.uBaked.value = info.baked ? 1 : 0;
  materials.global.uRanges.value.set(...info.ranges);
  // how this visit loads: the start part first (a first visit), or everything at once (the tools, or all of it already here)
  const sig = pw ? fnv(pw.parts.map((p) => p.v).join() + '|' + Object.values((pack && pack.tex) || {}).map((t) => t.f[0].v).join()) : '';
  let progressive = !!pw && pw.order === 'start' && pw.parts.length > 1 && !['cam', 'shot', 'enc', 'full', 'uitest'].some((k) => Q.has(k));
  const returning = progressive && store.get(WARM) === sig;
  if (returning && (await cached(packURL(pw.parts[pw.parts.length - 1]))) !== false) progressive = false;
  if (progressive) materials.holdTexTier('low');      // (the maps at half size until the world is whole: then as the quality asks)
  // what is read before this resolves: the first part, and the arena's with it when asked
  const ap = pw && pw.arenaPart > 0 && pw.parts[pw.arenaPart] ? pw.arenaPart : -1;
  const first = progressive ? [0, ...(opts.arena && ap > 0 ? [ap] : [])] : [];
  const parts = pw ? (progressive ? first.map((i) => pw.parts[i]) : pw.parts) : null;
  // the materials, in the order the chunks name them (all of them now: their shaders are made behind the veil); a
  // material whose first chunk is in a later part waits for its maps until that part comes
  const startMats = new Set(parts ? parts.flatMap((p) => p.chunks.map((ci) => info.chunks[ci].mat)) : info.chunks.map((c) => c.mat));
  if (progressive) materials.deferTex = (name) => !startMats.has(name);
  for (const c of info.chunks) materials.get(c.mat, info.mats[c.mat]);
  materials.deferTex = null;
  // the actors' meshes come in alongside (game/actor.js asks for them once the world is here)
  if (pack && pack.sets) for (const n of ['actors', 'actors_proxy', 'props/treasure']) if (pack.sets[n]) prefetch(packURL(pack.sets[n]));
  const own = (b) => (b.byteOffset === 0 && b.byteLength === b.buffer.byteLength ? b : b.slice());      // (a body to hand over whole)
  let chain = Promise.resolve();
  const here = (fn) => (chain = chain.then(async () => { const r = await fn(); await new Promise((ok) => setTimeout(ok, 0)); return r; }));      // (where there are no workers: one at a time, letting the page breathe)
  /** One part, fetched, unzipped and decoded (by a worker if there is one) → [chunk arrays], in the part's order. */
  const decodePart = (part, tick) => fetchBody(packURL(part), tick).then(async (b0) => {
    const b = own(b0), r = await offThread({ kind: 'world', body: b, chunks: part.chunks.map((ci) => ({ nv: info.chunks[ci].nv, ni: info.chunks[ci].ni })) }, [b.buffer]);
    if (r) return r.out;
    return here(async () => { const u8 = await unzip(b, part.file), out = []; let p = 8; for (const ci of part.chunks) { let d; [p, d] = decodeWorldChunk(u8, p, info.chunks[ci]); out.push(d); } return out; });
  });
  let chunkData, col;
  if (pw) {
    const total = parts.reduce((s, p) => s + p.size, 0) + (pc ? pc.size : 0);
    let got = 0; const tick = (n) => { got += n; onProgress(Math.min(1, got / total)); };
    chunkData = new Array(info.chunks.length);
    const colP = !pc ? fetch('assets/collide.bin' + bust).then((r) => r.arrayBuffer()) : fetchBody(packURL(pc), tick).then(async (b0) => {
      const b = own(b0), r = await offThread({ kind: 'collide', body: b, nv: pc.nv, ni: pc.ni }, [b.buffer]);
      return r ? r.buf : here(async () => decodeCollide(await unzip(b, pc.file), pc.nv, pc.ni));
    });
    await Promise.all(parts.map((part) => decodePart(part, tick).then((out) => part.chunks.forEach((ci, k) => { chunkData[ci] = out[k]; }))));
    col = await colP;
  } else {
    let bin;
    [bin, col] = await Promise.all([
      fetch('assets/world.bin' + bust).then(async (r) => {
        const all = +r.headers.get('content-length') || 0;
        if (!all || !r.body) return r.arrayBuffer();
        const out = new Uint8Array(all), reader = r.body.getReader(); let n = 0;
        for (;;) { const { done, value } = await reader.read(); if (done) break; out.set(value, n); n += value.length; onProgress(n / all); }
        return out.buffer;
      }),
      pc ? fetchBody(packURL(pc)).then((b) => unzip(b, pc.file)).then((u8) => decodeCollide(u8, pc.nv, pc.ni)) : fetch('assets/collide.bin' + bust).then((r) => r.arrayBuffer()),
    ]);
    chunkData = info.chunks.map((c) => ({
      position: new Float32Array(bin, c.pos, c.nv * 3), aN: new Int8Array(bin, c.nrm, c.nv * 4), uv: new Float32Array(bin, c.uv, c.nv * 2), aM: new Uint8Array(bin, c.misc, c.nv * 4),
      light: new Uint16Array(bin, c.light, c.nv * 12), aD: new Int8Array(bin, c.dom, c.nv * 4), index: c.i16 ? new Uint16Array(bin, c.idx, c.ni) : new Uint32Array(bin, c.idx, c.ni),
    }));
  }
  const box = new THREE.Box3(), group = new THREE.Group(); group.matrixAutoUpdate = false;
  for (const c of info.chunks) { box.expandByPoint(new THREE.Vector3(...c.lo)); box.expandByPoint(new THREE.Vector3(...c.hi)); }      // (the whole world's, from the start)
  /** A chunk's mesh (and its shadow, and the colour its glass gives the sun). */
  const build = (ci, d) => {
    const c = info.chunks[ci], g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(d.position, 3));
    g.setAttribute('aN', new THREE.BufferAttribute(d.aN, 4, true));
    g.setAttribute('uv', new THREE.BufferAttribute(d.uv, 2));
    g.setAttribute('aM', new THREE.BufferAttribute(d.aM, 4, true));
    const ib = new THREE.InterleavedBuffer(d.light, 12);
    g.setAttribute('aL0', new THREE.InterleavedBufferAttribute(ib, 4, 0, true));
    g.setAttribute('aL1', new THREE.InterleavedBufferAttribute(ib, 4, 4, true));
    g.setAttribute('aL2', new THREE.InterleavedBufferAttribute(ib, 4, 8, true));
    g.setAttribute('aD', new THREE.BufferAttribute(d.aD, 4, true));
    g.setIndex(new THREE.BufferAttribute(d.index, 1));
    // the vertex data is only needed on the GPU: let go of the CPU copies once uploaded
    const free = function () { this.array = null; };
    for (const k of ['position', 'aN', 'uv', 'aM', 'aD']) g.attributes[k].onUpload(free);
    ib.onUpload(free); g.index.onUpload(free);
    g.boundingBox = new THREE.Box3(new THREE.Vector3(...c.lo), new THREE.Vector3(...c.hi));
    g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
    const def = info.mats[c.mat], mat = materials.get(c.mat, def);
    const mesh = new THREE.Mesh(g, mat); mesh.matrixAutoUpdate = false; mesh.name = c.mat;
    if (c.shadow) shadows.add(g, def.kind === 'cutout' ? mat.uniforms.tA : null, def.kind === 'cutout' ? mat.uniforms.uTile : null);
    if (def.kind === 'glass' && c.mat !== 'water') shadows.addGlass(g, mat.uniforms.tA, mat.uniforms.uTile);
    return mesh;
  };
  let tris = 0; for (const c of info.chunks) tris += c.ni / 3;
  info.chunks.forEach((c, ci) => { if (chunkData[ci]) { group.add(build(ci, chunkData[ci])); chunkData[ci] = null; } });
  scene.add(group);
  // a material not seen yet stands in the scene on one empty triangle, hidden, so that its shader is made with the
  // others before the gate opens (main.js prewarm draws everything hidden once); it goes when its first chunk comes
  const stand = new Map();
  if (progressive) {
    const g = new THREE.BufferGeometry(), z = (T, n) => new T(n);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -9000, 0, 0, -9000, 0, 0, -9000, 0]), 3));
    g.setAttribute('aN', new THREE.BufferAttribute(z(Int8Array, 12), 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(z(Float32Array, 6), 2));
    g.setAttribute('aM', new THREE.BufferAttribute(z(Uint8Array, 12), 4, true));
    const ib = new THREE.InterleavedBuffer(z(Uint16Array, 36), 12);
    for (let k = 0; k < 3; k++) g.setAttribute('aL' + k, new THREE.InterleavedBufferAttribute(ib, 4, k * 4, true));
    g.setAttribute('aD', new THREE.BufferAttribute(z(Int8Array, 12), 4, true)); g.setIndex([0, 1, 2]);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, -9000, 0), 1);
    for (const name of Object.keys(info.mats)) if (!startMats.has(name)) { const m = new THREE.Mesh(g, materials.get(name, info.mats[name])); m.visible = false; m.frustumCulled = false; m.matrixAutoUpdate = false; scene.add(m); stand.set(name, m); }
  }
  // the coloured light through the windows is drawn once, from the sun, as soon as the world is there (shadows.js): the
  // glass's own textures have to be in by then, or the windows throw plain light (it is drawn again once the world is whole)
  await Promise.all(Object.keys(info.mats).filter((k) => info.mats[k].kind === 'glass' && k !== 'water' && startMats.has(k)).map((k) => materials.get(k, info.mats[k]).uniforms.tA.loaded).filter(Boolean));
  // collision geometry: all of it, from the start
  const hv = new Uint32Array(col, 0, 2), cg = new THREE.BufferGeometry();
  cg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(col, 8, hv[0] * 3), 3));
  cg.setIndex(new THREE.BufferAttribute(new Uint32Array(col, 8 + hv[0] * 12, hv[1]), 1));
  const world = { info, group, box, collide: cg, tris, packed: !!pw, progressive, status: { parts: parts ? parts.length : 1, of: pw ? pw.parts.length : 1, chunks: group.children.length, whole: !progressive, maps: !progressive }, rest: () => {} };
  if (!progressive) { if (sig) materials.ready().then(() => store.set(WARM, sig)); return world; }

  // ── the rest, in the background
  materials.smoothTex = true; materials.uploader = shadows.renderer;
  let resting = false;
  setTimeout(() => world.rest(null), 30000);      // (in case nothing calls it: the world is never left half there)
  world.rest = (camera) => {
    if (resting) return; resting = true;
    const renderer = shadows.renderer, st = world.status, eye = new THREE.Vector3(...(pw.eye || [0, 0, 0]));
    const boxes = pw.parts.map((p) => p.chunks.map((ci) => new THREE.Box3(new THREE.Vector3(...info.chunks[ci].lo), new THREE.Vector3(...info.chunks[ci].hi))));
    const todo = pw.parts.map((p, i) => i).filter((i) => !first.includes(i)), ready = [];
    // where the pilgrim is (or, a returning one, where they will stand once in): the part with a chunk nearest to it
    // comes next; near the start, the packed order (what is seen from there before what is merely near) — the arena's
    // part, packed second for the daily challenge's sake, where its distance from the start puts it (arenaTurn)
    const resume = (() => { try { const a = game.resumeAt; return a ? new THREE.Vector3(a[0], a[1] + 1.6, a[2]) : null; } catch { return null; } })();
    const where = () => (camera && camera.position.distanceTo(eye) > 40 ? camera.position : resume && resume.distanceTo(eye) > 40 ? resume : null);
    const near = (i, p) => Math.min(...boxes[i].map((b) => b.distanceToPoint(p)));
    const rank = (i) => (i === ap && pw.arenaTurn > 0 ? pw.arenaTurn - 0.5 : i);
    const next = () => {
      if (!todo.length) return -1;
      const p = where(); let k = 0;
      if (p) { let best = 1e9; todo.forEach((i, j) => { const d = near(i, p); if (d < best) { best = d; k = j; } }); }
      else todo.forEach((i, j) => { if (rank(i) < rank(todo[k])) k = j; });
      return todo.splice(k, 1)[0];
    };
    let inFlight = 0, partsIn = first.length;
    const pull = () => {
      while (inFlight < 2) {
        const i = next(); if (i < 0) return; inFlight++;
        decodePart(pw.parts[i]).then((out) => { pw.parts[i].chunks.forEach((ci, k) => ready.push({ ci, d: out[k] })); }, (err) => { console.warn('world part', pw.parts[i].file, err); })
          .finally(() => { inFlight--; partsIn++; st.parts = partsIn; pull(); });
      }
    };
    pull();
    // a few chunks a frame (about 70 000 vertices, 4 MB), nearest the eye first, each put on the GPU as it is added (drawn
    // once into a 1×1 target, so that the frame that first shows it does not pay for it)
    const upScene = new THREE.Scene(), upCam = new THREE.OrthographicCamera(), upTarget = new THREE.WebGLRenderTarget(1, 1);
    upScene.matrixWorldAutoUpdate = false;
    const woke = new Set(startMats);
    let farAt = performance.now(), cast = false, lastT = 0, idle = 0;
    const pump = (t) => {
      // a batch only on a frame that came on time (or after four that did not): the walk stays smooth while a part lands
      const onTime = !lastT || t - lastT < 22; lastT = t;
      if (ready.length && (onTime || ++idle >= 4)) {
        idle = 0;
        const p = camera ? camera.position : eye;
        ready.sort((a, b) => dist(b.ci, p) - dist(a.ci, p));      // (nearest last: popped first)
        const batch = []; let verts = 0;
        while (ready.length && (verts < 70000 || !batch.length)) {
          const { ci, d } = ready.pop(), name = info.chunks[ci].mat; verts += info.chunks[ci].nv;
          if (!woke.has(name)) { woke.add(name); materials.wakeTex(name); }
          const s = stand.get(name); if (s) { scene.remove(s); stand.delete(name); }
          const m = build(ci, d); m.frustumCulled = false; upScene.add(m); batch.push(m); if (info.chunks[ci].shadow) cast = true;
        }
        const prev = renderer.getRenderTarget(); renderer.setRenderTarget(upTarget); renderer.render(upScene, upCam); renderer.setRenderTarget(prev);
        for (const m of batch) { m.frustumCulled = true; group.add(m); }
        st.chunks = group.children.length;
        // the sun's far shadow map (and the colour of the glass) is drawn once: again every few seconds while the world fills in
        if (cast && performance.now() - farAt > 4000) { farAt = performance.now(); cast = false; shadows.farDirty = true; }
      }
      if (ready.length || inFlight || todo.length) { requestAnimationFrame(pump); return; }
      // whole: the far shadows once more, then every map at the size the quality asks for
      shadows.farDirty = true; st.whole = true; upTarget.dispose();
      materials.releaseTexHold().then(() => { st.maps = true; store.set(WARM, sig); });
    };
    const dist = (ci, p) => { const c = info.chunks[ci]; let s = 0; for (let k = 0; k < 3; k++) { const v = p.getComponent(k), e = Math.max(c.lo[k] - v, 0, v - c.hi[k]); s += e * e; } return s; };
    requestAnimationFrame(pump);
  };
  return world;
}

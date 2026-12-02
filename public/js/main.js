import * as THREE from 'three';
import { Sky, ATMOS } from './sky.js';
import { Shadows } from './shadows.js';
import { Materials } from './materials.js';
import { Post } from './post.js';
import { loadWorld } from './world.js';
import { Player } from './player.js';
import { FX } from './fx.js';
import { makeSea } from './sea.js';
import { Ambience } from './audio.js';
import { settings } from './settings.js';
import { L, t } from './game/lang.js';
import { Mood, MOODS } from './mood.js';
import { game } from './game/state.js';
import { hud, bus } from './game/bus.js';
import * as gameData from './game/data.js';
import { initUI, updateUI, refreshIcons } from './game/ui.js';
import { Duel } from './game/duel.js';
import { ImpactLights } from './game/fightfx.js';
import { Pace } from './pace.js';
import { Trail } from './game/trail.js';
import { initPad, pollPad, pad } from './gamepad.js';
import { initTouch, pollTouch } from './touch.js';
const TOUCH = document.documentElement.classList.contains('touch');      // a phone or a tablet: index.html says so before anything loads
import { Daily } from './game/daily.js';

const Q = new URLSearchParams(location.search);
// ?daily[=date]: the daily challenge — the day's pilgrim is borrowed at once, before anything reads the save (game/daily.js)
const daily = Q.has('daily') ? Daily.fromQuery(Q, game) : null;
if (daily) { document.documentElement.classList.add('daily'); window.__daily = daily; }
const $ = (id) => document.getElementById(id);
// ── what the page itself says (title, loading line, the walking hint, the name of a place), in the player's language
let statusSaid = null, runSaid = null, labelSaid = null;
/** The loading line under the title: said by key, so that it can be said again if the language changes. */
function status(key, vars) { statusSaid = [key, vars]; $('status').textContent = said(key, vars); }
/** A line of the page; the ones that name keys name a controller's buttons while one is in use (gamepad.js). */
function said(key, vars) { return pad.active && (key === 'page.enter' || key === 'page.tip' || key === 'page.hint') ? t(key + '.pad', { a: pad.label('A') }) : t(key, vars); }
/** The name over the view (a place entered, the light changed): { name, sub } from lang.js. */
function label(make) { labelSaid = make; const p = make(); $('areaName').textContent = p.name; $('areaSub').textContent = p.sub; $('area').classList.toggle('one', !p.sub); }
function pageText() {
  document.title = t('page.doc');
  const h1 = document.querySelector('#title h1'), sub = document.querySelector('#title .sub'), tip = document.querySelector('#title .tip');
  if (h1) h1.textContent = t('page.title'); if (sub) sub.textContent = t('page.sub'); if (tip) tip.textContent = said('page.tip');
  $('hint').textContent = said(TOUCH ? 'touch.hint' : 'page.hint');
  if (statusSaid) $('status').textContent = said(statusSaid[0], statusSaid[1]); if (runSaid) $('run').textContent = t('page.run', runSaid); if (labelSaid) label(labelSaid);
}
pageText(); L.on(pageText); bus.on('input', pageText);
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.autoClear = false; renderer.info.autoReset = false;
renderer.debug.checkShaderErrors = true;
// Draw order. Every change of material costs a full upload of its uniforms and textures (some forty calls), and with
// one material per chunk that was most of the frame's script time. So: materials in order of their NEAREST chunk (what
// is close is drawn first, to let the depth test reject hidden pixels), all of a material's chunks together, near first.
const nearOf = (it) => { const u = it.material.userData; return u.nf === drawN ? u.near : -1e9; };   // (things that are not world chunks — the fighters, what the pilgrim holds — are near: first)
let drawN = 0;
renderer.setOpaqueSort((a, b) => (a.renderOrder !== b.renderOrder ? a.renderOrder - b.renderOrder : a.material !== b.material ? (nearOf(a) - nearOf(b)) || (a.material.id - b.material.id) : (a.object.userData.d || 0) - (b.object.userData.d || 0)));

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(+Q.get('fov') || 60, 1, 0.14, 1400);
// a phone or a tablet (index.html marks html.touch): played with the thumbs (touch.js), and on 'auto' it starts lighter — fewer pixels, the
// 2048 maps at half, a quarter of the shadow maps' memory, the smallest far pieces left out — since such a device has less of everything
const LIGHT = TOUCH && settings.get('quality') === 'auto';
const shadows = new Shadows(renderer, ATMOS.sunDir, settings.get('quality') === 'low' || LIGHT ? { near: 1024, far: 2048 } : {});      // ('low' from the start: a quarter of the shadow maps' memory)
const materials = new Materials(renderer, shadows.uniforms);
const post = new Post(renderer, shadows.uniforms);
post.lite = TOUCH && settings.get('quality') !== 'high';      // (a phone: the lighter chain — post.js)
Trail.env = materials.global;      // every blade's streak reads the sky from here: under a dark sky it burns lower
const sky = new Sky(null);
scene.add(sky.mesh);

// What the picture is built from: a budget of pixels. By default a governor moves it (see frame()); the player may fix it
// instead (settings: quality), and ?px= fixes it for a measurement.
const QUALITY = { low: 0.75e6, mid: 1.2e6, high: 2.0e6 };
let fixed = +Q.get('px') || QUALITY[settings.get('quality')] || 0, PXMAX = fixed || (LIGHT ? 0.8e6 : 1.75e6);
const FLOOR = TOUCH ? 0.3e6 : 0.7e6;      // the fewest pixels 'auto' goes down to (a phone may need far fewer than a computer)
let budget = PXMAX, govN = 0, govAcc = 0, govMiss = 0, govSlow = 0, govHold = 3, govTry = 0, govTryT = 0, govWait = 15, govNext = 0;
// The size textures are shown at (where assets/pack has them in two sizes): 'high' as made, 'mid' the 2048 maps at half,
// 'low' all at half. 'auto' takes 'mid' on a machine that says it has little memory. (?tex=high|mid|low fixes it.)
const texTierOf = (q) => (q === 'low' || q === 'mid' || q === 'high' ? q : TOUCH || (typeof navigator !== 'undefined' && navigator.deviceMemory && navigator.deviceMemory <= 4) ? 'mid' : 'high');
materials.texTier = Q.get('tex') || texTierOf(settings.get('quality'));
// What 'mid' and 'low' give up besides pixels ('high' gives up nothing): a piece of the world (a chunk: one material in
// one 36 m cell) is left out once it is narrower than `cull` of its distance (at 0.02, a 1 m candlestick 50 m off — under
// ~15 pixels); 'low' also draws no sun shafts and redraws the sun's near shadow map every other frame. 'auto' takes 'mid',
// then 'low', only if the frames still come late once its resolution is at its floor. (?lean=0|mid|low fixes it.)
const LEAN = { mid: { cull: 0.008, shafts: true, shadowEvery: 1 }, low: { cull: 0.02, shafts: false, shadowEvery: 2 } };
const leanOf = (q) => (Q.has('lean') ? LEAN[Q.get('lean')] || null : LEAN[q] || (q === 'auto' && TOUCH ? LEAN.low : null));
let lean = leanOf(settings.get('quality')), autoLean = LIGHT && !Q.has('lean') ? 2 : 0, frameNo = 0;      // (a phone on 'auto' starts at the leanest)
function setLean(l) { lean = l; if (!(lean && lean.cull) && state.world) for (const o of state.world.group.children) o.visible = true; }
const pace = new Pace(Q.has('fps') ? +Q.get('fps') : 60);       // frames come evenly, at about sixty a second, whatever the display's rate
function resize() {
  const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio || 1, +Q.get('dpr') || 2);
  // The canvas keeps the size the largest budget gives: resizing it is a call that waits on the graphics process
  // (5 ms on an idle machine; the one step taken in a measured fight, with that process behind, was a 100 ms frame —
  // and the governor only ever steps when it is behind). Only the targets the picture is built in follow the budget
  // (0.2 ms); the last pass spreads the picture over the canvas.
  const full = Math.min(dpr, Math.sqrt(PXMAX / (w * h))), scale = Math.min(dpr, Math.sqrt(budget / (w * h)));
  const cw = Math.round(w * full), ch = Math.round(h * full), rw = Math.round(w * scale), rh = Math.round(h * scale);
  if (canvas.width !== cw || canvas.height !== ch) { renderer.setPixelRatio(1); renderer.setSize(cw, ch, false); }
  camera.aspect = w / h; camera.updateProjectionMatrix();
  if (post.w !== rw || post.h !== rh) post.setSize(rw, rh);
}
addEventListener('resize', resize); resize();

const state = { started: false, time: 0, world: null, player: null, area: null, areaT: 0, tour: null, envT: 0, env: { indoor: 0, fire: 0 } };
initPad({ state });
if (TOUCH) initTouch({ state });      // the thumbs: a stick, swipes, a few buttons (touch.js)      // a game controller, if one is picked up: its buttons press the keys below (gamepad.js)
const ambience = new Ambience();
if (Q.get('dbg')) materials.global.uDebug.value = +Q.get('dbg');
window.__c = { renderer, scene, camera, shadows, materials, post, sky, ATMOS, state, THREE, pace, gov: (b) => { if (b) { budget = b; govHold = 1; resize(); } return { budget, size: [post.w, post.h], canvas: [canvas.width, canvas.height], trying: govTry, wait: govWait, next: govNext, n: pace.n, R: pace.R, T: pace.T }; } };

async function boot() {
  const world = await loadWorld(scene, materials, shadows, (f) => { status('page.layingPct', { n: Math.round(f * 100) }); }, { arena: !!daily });      // (a daily link: the Proving Ground's part with the first)
  state.world = world;
  if (!Q.get('cam')) status('page.lamps');
  sky.uniforms.tNoise = materials.global.tNoise;
  sky.mesh.material.uniforms.tNoise = materials.global.tNoise;
  const gb = world.info.glassBox; if (gb) shadows.setGlassBounds(new THREE.Box3(new THREE.Vector3(...gb[0]), new THREE.Vector3(...gb[1])));
  const sb = world.info.shadowBox;
  shadows.setBounds(sb ? new THREE.Box3(new THREE.Vector3(...sb[0]), new THREE.Vector3(...sb[1])) : world.box);
  materials.ready().then(() => { window.__texReady = true; });
  if (!Q.get('cam')) await materials.ready();
  const info = world.info;
  scene.add(makeSea({ ...materials.global }, info.sea ?? -70));
  state.fx = new FX(scene, info.anchors || [], materials.global.tNoise, materials.tex('assets/tex/leaf_a.png', true, materials.white), ATMOS);
  state.fires = (info.anchors || []).filter((a) => a.type === 'fire').map((a) => new THREE.Vector3(...a.p));
  state.mood = new Mood({ ATMOS, materials, post, sky, fx: state.fx }, info.atmos ? info.atmos.sunColor : [3.7, 2.42, 1.26]);
  state.mood.set(Q.get('mood') || settings.get('mood') || 'dusk', true); window.__c.mood = state.mood;
  const player = new Player(camera, canvas, world.collide);
  player.stepCb = (run) => ambience.step(run);
  state.player = player; window.__c.player = player; window.__c.world = world; player.sens = settings.get('sens');
  const sp = world.info.spawn || [0, 2, 12, 0, 0];
  player.place(sp[0], sp[1], sp[2], (sp[3] || 0) * Math.PI / 180, (sp[4] || 0) * Math.PI / 180);
  // the interface of the fight and the growth system
  state.icons = { get: async () => null };
  initUI({ game, hud, bus, data: gameData, icons: state.icons, settings, daily, snap: (f, o) => { state.snap = f; state.snapBare = !!(o && o.bare); }, canOpenMenu: () => !daily && state.started && !state.tour && hud.mode === 'explore' && !state.paused,
    onMenu: (open) => { state.menu = open; player.enabled = !open && state.started && !state.paused; player.keys.clear(); if (open && document.exitPointerLock) document.exitPointerLock(); },
    // the system menu (Esc): everything stops while it is open
    canSys: () => state.started && !state.tour && !Q.get('shot'),
    onSys: (open, relock) => { state.paused = open; if (open) $('area').classList.remove('show'); player.enabled = !open && state.started && !state.menu; player.keys.clear(); if (open && document.exitPointerLock) document.exitPointerLock(); else if (!open && relock && canvas.requestPointerLock) { try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch { /* the next click on the picture takes the pointer again */ } } } });
  state.uiReady = true;
  // the fight: the warden at the head of the bridge, the pilgrim's sword and shield
  const fight = Duel.create({ renderer, scene, camera, player, materials, shadows, post, world, ambience, state }).then((d) => {
    state.duel = d; window.__c.duel = d; if (daily) daily.attach(d, bus); refreshIcons(); d.sfx.setVolume(settings.get('sfx')); d.shakeK = settings.get('shake'); if (!Q.get('fov')) d.setFov(settings.get('fov'));
    // the light the fight throws, and what its sparks need to know of the world
    if (d.sparks) { d.sparks.lights = state.lights = new ImpactLights(materials.global); d.sparks.env = materials.global; d.sparks.groundFn = (x, z, y) => d.groundY(x, z, y); window.__c.lights = state.lights; }
    return prewarm(d).catch((e) => console.warn('prewarm', e));
  }).catch((e) => { console.error(e); window.__err = 'duel: ' + (e && e.stack || e); });
  if (Q.get('cam')) {
    const v = Q.get('cam').split(',').map(Number);
    player.place(v[0], v[1] - 1.68, v[2], (v[3] || 0) * Math.PI / 180, (v[4] || 0) * Math.PI / 180); player.fly = true; start(true);
  } else {
    // the gate opens once nothing in a fight will have to wait on the machine (or, failing that, after a quarter of a minute)
    await Promise.race([fight, new Promise((r) => setTimeout(r, 15000))]);
    status(daily ? 'daily.enter' : 'page.enter'); $('status').classList.add('ready'); $('veil').classList.add('dim');
    world.rest(camera);      // (a first visit began on the world's first part: the rest comes in now, in the background — world.js)
    // a pilgrim who has been here before is told where they left off (the save is kept by the browser)
    if (!daily) { const b = game.blood, lv = game.level; if (b > 1 || lv > 1 || Object.keys(game.p.beaten || {}).length) { runSaid = { blood: b, level: lv }; $('run').textContent = t('page.run', runSaid); } }
    addEventListener('pointerdown', () => start(false), { once: true });
    state.begin = () => start(false);      // (or a controller's A / Menu: gamepad.js — the pointer is not needed for one)
  }
  if (Q.get('fly')) player.fly = true;
}
/**
 * Nothing in a fight may wait on the machine the first time it happens. So, before the gate opens: every program the
 * fight will use is compiled (the pilgrim's sword and hands are hidden until the walk begins; sparks, streaks and
 * flashes until the first blow); one frame is drawn, unseen, with all of it in it, so that the driver's own pipelines
 * exist too; and the picture of every item (for the pack, the shop and the tally of a fight) is made, which means
 * reading pixels back from the graphics card — a stall each time, and so not something to leave for later.
 */
async function prewarm(d) {
  const t0 = performance.now(); window.__warm = { programs: 0, items: 0, icons: 0 };
  await materials.ready();
  if (renderer.compileAsync) await renderer.compileAsync(scene, camera); else renderer.compile(scene, camera);
  const hidden = []; scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } });
  const trails = [d.wtrail, d.vm && d.vm.trail].filter((t) => t && t.warm);
  if (d.sparks && d.sparks.warm) d.sparks.warm(true); for (const t of trails) t.warm();
  const prev = renderer.getRenderTarget(); renderer.setRenderTarget(post.rtScene); renderer.render(scene, camera); renderer.setRenderTarget(prev);
  for (const o of hidden) o.visible = false; if (d.sparks && d.sparks.warm) d.sparks.warm(false); for (const t of trails) t.clear();
  window.__warm.programs = Math.round(performance.now() - t0);
  if (d.icons && d.icons.warm) { try { await d.icons.warm(gameData.ITEMS || []); } catch (e) { console.warn('icons', e); } }
  window.__warm.items = Math.round(performance.now() - t0);
  // the pictures themselves, all of them, here and now: each one holds the machine up for a few hundredths of a second
  // (pixels read back from the graphics card), which nobody sees behind the veil and everybody would feel in a fight
  const worn = (gameData.SLOTS || []).map((sl) => { try { const it = game.equipped(sl.id || sl); return it && it.id; } catch (e) { return null; } }).filter(Boolean);
  // the pictures of what the pilgrim owns are made here; the rest (the shop's: there are many) a few at a time once the walk has begun
  const owned = new Set([...worn, ...Object.keys(game.p.inv || {})]); state.iconQueue = (gameData.ITEMS || []).filter((it) => !it.token).map((it) => it.id).filter((id) => !owned.has(id));      // (a token is only ever seen in the world)
  for (const id of owned) {
    try { await state.icons.get(id); } catch (e) { /* a missing model has no picture */ }
    window.__warm.icons++; if (window.__warm.icons % 3 === 0) await new Promise((r) => setTimeout(r, 0));
  }
  window.__warm.done = Math.round(performance.now() - t0); refreshIcons();
}
function start(quiet) {
  if (state.started) return; state.started = true;
  $('title').classList.add('gone'); $('veil').classList.remove('dim'); $('veil').classList.add('lift');
  if (!quiet && state.duel && !Q.get('enc') && !Q.get('cam') && !daily) state.duel.resume();      // (back where the pilgrim last stood in this run, if that ground still holds: duel.js resume)
  state.player.enabled = true;
  if (!Q.get('mute')) { ambience.setVolume(settings.get('volume'), settings.get('ambience')); ambience.start(); }
  if (!quiet) { $('hint').classList.add('show'); setTimeout(() => $('hint').classList.remove('show'), 9000); }
}

// ── named places: a quiet title when you first step into one
function inArea(a, p) {
  let x = p.x, y = p.y, z = p.z;
  if (a.f === 'u') { const u = state.world.info.u, dx = x - u.o[0], dz = z - u.o[2], c = Math.cos(u.phi), s = Math.sin(u.phi); x = dx * c - dz * s; z = dx * s + dz * c; y -= u.o[1]; }
  const b = a.box; return x > b[0] && x < b[3] && y > b[1] && y < b[4] && z > b[2] && z < b[5];
}
function places(dt) {
  state.areaT -= dt;
  const areas = state.world.info.areas || [], p = state.player.pos;
  const a = areas.find((q) => inArea(q, p));
  if (a && a !== state.area && state.areaT <= 0) {
    state.area = a; state.areaT = 7;
    label(() => L.place(a)); $('area').classList.add('show');
    clearTimeout(state.areaTimer); state.areaTimer = setTimeout(() => $('area').classList.remove('show'), 4200);
  }
}
// ── what the ear should hear: are we under a roof, is a fire near
const _ray = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0, 1, 0));
function surroundings(dt) {
  state.envT -= dt;
  if (state.envT <= 0) {
    state.envT = 0.35;
    _ray.origin.copy(camera.position);
    const hit = state.player.bvh.raycastFirst(_ray, THREE.DoubleSide);
    state.env.indoor = hit && hit.distance < 45 ? 1 : 0;
    let d = 1e9; for (const f of state.fires) d = Math.min(d, f.distanceTo(camera.position));
    state.env.fire = Math.max(0, 1 - d / 9);
  }
  ambience.update(dt, state.env);
}
// ── the guided walk
function tourStart() {
  const pts = (state.world.info.tour || []).map((p) => new THREE.Vector3(...p)); if (pts.length < 2) return;
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  state.tour = { curve, len: curve.getLength(), d: 0, look: new THREE.Vector3(), yaw: state.player.yaw, pitch: state.player.pitch };
  // begin from the point of the walk nearest to where we stand
  let best = 0, bd = 1e9; for (let i = 0; i <= 400; i++) { const q = curve.getPointAt(i / 400), dd = q.distanceToSquared(camera.position); if (dd < bd) { bd = dd; best = i / 400; } }
  state.tour.d = best * state.tour.len;
}
function tourStep(dt) {
  const t = state.tour, pl = state.player;
  t.d += dt * 3.4;
  if (t.d >= t.len - 0.5) { state.tour = null; return; }
  const p = t.curve.getPointAt(t.d / t.len), q = t.curve.getPointAt(Math.min(1, (t.d + 7) / t.len));
  pl.pos.set(p.x, p.y - 1.68, p.z); pl.vel.set(0, 0, 0);
  const dx = q.x - p.x, dy = q.y - p.y, dz = q.z - p.z, yaw = Math.atan2(-dx, -dz), pitch = Math.atan2(dy, Math.hypot(dx, dz)) + 0.1;
  let da = yaw - t.yaw; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
  const k = 1 - Math.exp(-dt * 1.4);
  t.yaw += da * k; t.pitch += (pitch - t.pitch) * k;
  pl.yaw = t.yaw; pl.pitch = t.pitch; pl.bob += dt * 3.4 * 1.9; pl.bobAmt = 0.6; pl.sync();
}
// jump to a fraction of the walk (used to check it)
window.__c.tourAt = (f) => { tourStart(); const t = state.tour; if (!t) return; t.d = f * t.len; const p = t.curve.getPointAt(f), q = t.curve.getPointAt(Math.min(1, f + 7 / t.len)); t.yaw = Math.atan2(-(q.x - p.x), -(q.z - p.z)); t.pitch = 0.1; tourStep(0.001); state.tour = null; };
addEventListener('keydown', (e) => {
  if (!state.started) return;
  if (e.code === 'KeyT') { if (state.tour) state.tour = null; else if (hud.mode === 'explore' && !state.menu) tourStart(); }
  else if (e.code === 'KeyM' && state.mood && !state.menu) { state.mood.next(); settings.set('mood', state.mood.name); { const name = state.mood.name; label(() => L.mood(name)); } $('area').classList.add('show'); clearTimeout(state.areaTimer); state.areaTimer = setTimeout(() => $('area').classList.remove('show'), 2600); }
  else if (state.tour && ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) state.tour = null;
});
// what the player sets in the system menu takes effect at once
settings.on((k, v) => {
  if (k === 'volume' || k === 'ambience') ambience.setVolume(settings.get('volume'), settings.get('ambience'));
  else if (k === 'sfx') { if (state.duel) state.duel.sfx.setVolume(v); }
  else if (k === 'quality') { if (!Q.get('px')) { if (TOUCH) { post.lite = v !== 'high'; post.w = 0; } fixed = QUALITY[v] || 0; PXMAX = fixed || (TOUCH ? 0.8e6 : 1.75e6); budget = PXMAX; govHold = 2; govTry = 0; resize(); } if (!Q.get('tex')) materials.setTexTier(texTierOf(v)); if (!Q.has('lean')) { autoLean = 0; setLean(leanOf(v)); } }
  else if (k === 'sens') { if (state.player) state.player.sens = v; }
  else if (k === 'fov') { camera.fov = v; camera.updateProjectionMatrix(); if (state.duel) { state.duel.setFov(v); state.duel.fovBase = null; } }      // (seen at once behind the menu; the fight eases to its own, a little wider, from there)
  else if (k === 'shake') { if (state.duel) state.duel.shakeK = v; }
  else if (k === 'mood') { if (state.mood && state.mood.name !== v) state.mood.set(v); }
  else if (k === 'debug') { if (!v && !Q.get('debug') && !Q.get('shot')) $('dbg').textContent = ''; }
});
if (!Q.get('fov')) { camera.fov = settings.get('fov'); camera.updateProjectionMatrix(); }
const clock = new THREE.Clock();
let fpsT = 0, fpsN = 0, fps = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (now !== undefined && !pace.tick(now)) return;        // (a refresh the pacing leaves out)
  const raw = clock.getDelta(), dt = Math.min(raw, 0.05); state.time += dt;
  pollPad(dt); pollTouch(dt);      // a controller's buttons become keys before anything this frame reads them (and work the menus while paused)
  // Keep it fluid: trade resolution for frame rate when the machine falls behind, and take it back when there is room.
  // On a display the frames are locked to, "room" cannot be read off the clock (a frame that takes half the time
  // still comes when the display refreshes), so it is tried: after a clean stretch the size goes up one step, and
  // if frames then come late it goes straight back and the next try waits longer. Never during a fight. And a second
  // of late frames (one great burst of effects) is not the machine falling behind: only slowness that lasts brings
  // the size down.
  if (state.started && !fixed && raw < 0.1 && !document.hidden && !state.paused) {   // (a hidden or throttled tab says nothing about the machine)
    const T = pace.T / 1000;
    govAcc += raw; govN++; govHold -= raw; if (raw > T * 1.3) govMiss++;
    if (govN >= 45) {
      const r = govAcc / govN / T, miss = govMiss, t = state.time, behind = r > 1.26 || miss > 11; govAcc = 0; govN = 0; govMiss = 0; govSlow = behind ? govSlow + 1 : 0;
      if (govTry && (behind || miss > 4)) { budget = govTry; govTry = 0; govWait = Math.min(240, govWait * 2); govNext = t + govWait; govHold = 2.5; govSlow = 0; resize(); }
      else if (govTry && t - govTryT > 10) { govTry = 0; govWait = 15; }
      else if (govHold <= 0 && govSlow >= 2 && budget > FLOOR) { budget = Math.max(FLOOR, budget * 0.82); govHold = 2.5; govSlow = 0; resize(); }
      else if (govHold <= 0 && govSlow >= 3 && autoLean < 2 && !Q.has('lean')) { autoLean++; setLean(LEAN[autoLean === 1 ? 'mid' : 'low']); govHold = 4; govSlow = 0; }      // (at the floor and still behind)
      else if (govHold <= 0 && govSlow >= 3 && TOUCH && pace.target === 60 && !Q.has('fps')) { pace.target = 30; pace.goal = 1000 / 30; govHold = 6; govSlow = 0; }      // (a phone, the floor and the leanest world, still behind: an even thirty)
      else if (govHold <= 0 && !govTry && r < 1.08 && !miss && budget < PXMAX && t > govNext && hud.mode === 'explore') { govTry = budget; govTryT = t; budget = Math.min(PXMAX, budget * 1.12); govHold = 6; resize(); }
    }
  }
  if (!state.started && state.player && !Q.get('cam')) { const sp = state.world.info.spawn; state.player.yaw = (sp[3] || 0) * Math.PI / 180 + Math.sin(state.time * 0.11) * 0.09; state.player.pitch = (sp[4] || 0) * Math.PI / 180 + Math.sin(state.time * 0.07) * 0.02; state.player.sync(); }
  // (the system menu holds the walk and the fight where they are; the place itself — fire, banners, sea — goes on)
  const live = !state.paused;
  if (state.player && live) { if (state.tour) tourStep(dt); else state.player.update(dt); }
  camera.updateMatrixWorld(true);
  if (state.duel && live) state.duel.update(dt);
  if (daily && state.duel) daily.update();
  if (state.started && state.world && live) { places(dt); surroundings(dt); }
  if (state.fx) state.fx.update(state.time);
  if (state.mood) state.mood.update(dt);
  // the shop's pictures, one every few frames while walking (a picture costs ~15 ms: never in a fight), two a frame while the pack is open
  if (state.iconQueue && state.iconQueue.length && state.started && state.duel && !state.paused) {
    const menu = !!state.menu, calm = hud.mode === 'explore'; state.iconTick = (state.iconTick || 0) + 1;
    if (menu || (calm && state.iconTick % 6 === 0)) { for (let i = 0, n = menu ? 2 : 1; i < n && state.iconQueue.length; i++) { const id = state.iconQueue.shift(); state.icons.get(id).catch(() => {}); } state.iconDirty = true; }
  }
  if (state.iconDirty && (!state.iconQueue || !state.iconQueue.length || state.iconTick % 20 === 0)) { state.iconDirty = false; refreshIcons(); }
  if (state.uiReady) updateUI(dt);
  materials.global.uTime.value = state.time;
  sky.update(camera, state.time);
  renderer.info.reset();
  const cull = lean ? lean.cull : 0; frameNo++;
  if (state.world) { const cp = camera.position; drawN++; for (const o of state.world.group.children) { const c = o.geometry.boundingSphere, d = cp.distanceTo(c.center) - c.radius, u = o.material.userData; o.userData.d = d; if (cull) o.visible = c.radius > d * cull; if (u.nf !== drawN) { u.nf = drawN; u.near = d; } else if (d < u.near) u.near = d; } }
  if (state.world && (!lean || frameNo % lean.shadowEvery === 0 || shadows.farDirty)) shadows.update(camera);
  post.shafts = !!state.world && !(lean && !lean.shafts);      // (before the world is there the shadow maps have never been drawn, and the shaft pass may not sample them)
  const bare = state.snap && state.snapBare && state.duel && state.duel.vm.visible; if (bare) state.duel.vm.root.visible = false;      // (a picture of the place and the foe, without the pilgrim's own arm)
  renderer.setRenderTarget(post.rtScene); renderer.clear();
  renderer.render(scene, camera);
  post.render(camera, dt, state.time);
  if (state.snap) { const f = state.snap; state.snap = null; try { f(canvas); } catch (e) { console.warn('snap', e); } if (bare) state.duel.vm.root.visible = true; }      // (this very frame, as drawn: a picture for a share — ui.js)
  if (Q.get('debug') || Q.get('shot') || settings.get('debug')) {
    fpsN++; fpsT += dt; if (fpsT > 0.5) { fps = fpsN / fpsT; fpsN = 0; fpsT = 0; }
    const p = camera.position, pl = state.player;
    $('dbg').textContent = `${fps.toFixed(0)} fps  ${renderer.info.render.calls} calls  ${(renderer.info.render.triangles / 1e6).toFixed(2)}M tris\n${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)}  yaw ${pl ? (pl.yaw * 180 / Math.PI).toFixed(0) : 0} pitch ${pl ? (pl.pitch * 180 / Math.PI).toFixed(0) : 0}`;
  }
}
addEventListener('error', (e) => { window.__err = String(e.message); });
boot().catch((e) => { window.__err = String(e && e.stack || e); console.error(e); status('page.failed', { why: e.message }); });
frame();

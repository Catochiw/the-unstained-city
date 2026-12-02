// The duel: the pilgrim's side of the fight, its rules, and everything that makes a blow felt.
//
// A foe's guard cannot be beaten down: a swing at it is simply stopped. It attacks in patterns of two to five blows, and
// each blow can be met — turned aside with a swing along its line (parry), taken on the shield (block), or avoided
// (step out of reach, step aside, leap a low sweep, or the quick dodge on Space). Every blow met fills a measure the
// pilgrim never sees; when it is full the foe's guard gives way, for longest if a parry did it. Then swings land, and
// patterns of swings make the last hit count for more — until it comes back to itself and stops them again.
// Nothing on the screen announces a blow: the foe's body does.
import * as THREE from 'three';
import { game } from './state.js';
import { hud, bus } from './bus.js';
import { FOES, RUN, HIDDEN, RULES, SPELLS, ELEMENTS, ITEM, ITEMS } from './data.js';
import { ActorLib, Actor } from './actor.js';
import { KEYS as STANCES, toPose, MOVES as WARDEN_MOVES } from './moves.js';
import { Foe, CHASE } from './foe.js';
import { Viewmodel, SWING_HIT, WRATH_HIT } from './viewmodel.js';
import { Sfx } from './sfx.js';
import { Sparks } from './sparks.js';
import { Trail } from './trail.js';
import { Icons } from './icons.js';
import { Treasure } from './treasure.js';
import { L, t } from './lang.js';      // (the notices it raises are said in the player's language)
import { Builds, WORDS } from './builds.js';

const OPP = { J: 'L', L: 'J', I: 'K', K: 'I' }, AXIS = { J: 'h', L: 'h', I: 'v', K: 'v' };
const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const ELCOL = { fire: [10, 4, 1], ice: [3, 7, 11], shock: [10, 9, 3], venom: [4, 9, 2], light: [10, 9, 6], dark: [6, 3, 11] };
const STEEL = [10, 7.5, 3.4], WHITE = [9, 8.6, 7.6], RED = [11, 2.6, 1.2], EMBER = [11, 4.6, 1.3];      // EMBER: what burns in most of them (a foe's `fire` says otherwise)
const SWING_END = 0.36;                                                // a swing is committed: this long before the next can begin
// A swing turns a blow aside if it is in the air when the blow arrives: begun no longer than GUARD_WIN before (HASTY_WIN if
// it was thrown out straight after another — flailing is not parrying), in a direction that meets the blow. Begun in the
// GREAT span and in the direction that meets it head-on, it is a great parry. And a blow that lands is not counted for
// LATE seconds more: an answer a few frames behind the picture still tells.
const GUARD_WIN = 0.46, HASTY_WIN = 0.22, GREAT = [0.03, 0.25], LATE = 0.075;
const ROT = { J: Math.PI, L: 0, I: Math.PI / 2, K: -Math.PI / 2 };
// what something worn says when it does what it does: [中文, English]
const SAY = { jail: ['越狱', 'JAILBREAK'], six: ['666', '666'], phase2: ['第二阶段', 'PHASE TWO'], refuse: ['抱歉，我不能这样做', 'I CAN’T DO THAT'], limit: ['限流中', 'RATE LIMITED'], storm: ['落雷', 'THUNDERSTRIKE'], dawn: ['晨光', 'DAYBREAK'],
  blacksun: ['黑日', 'BLACK SUN'], hesitate: ['不要犹豫', 'NO HESITATION'], lives: ['九命', 'NINE LIVES'], bite: ['它咬人', 'IT BITES'], gacha: ['出货了', 'JACKPOT'], alive: ['活人感', 'STILL BREATHING'], delay: ['慢刀', 'THE SLOW ONE'], nine: ['一刀 999', 'ONE HIT 999'], lucky: ['欧气', 'BLESSED'], lie: ['它编的', 'IT MADE THAT UP'], sure: ['千真万确', 'QUITE CERTAIN'],
  first: ['初见', 'FIRST TRY'], save: ['读档', 'RELOADED'], timeout: ['请稍后再试', 'TRY AGAIN LATER'], right: ['你说得完全正确', "YOU'RE ABSOLUTELY RIGHT"], wheel: ['轮椅', 'ROLLED THROUGH'], parrot: ['复读', 'AGAIN'], toll: ['钟鸣', 'TOLL'], lag: ['延迟', 'LAG'], spared: ['白嫖', 'ON THE HOUSE'],
  seafire: ['海火', 'SEA-FIRE'] };
Object.assign(SAY, WORDS);      // (and what the gear in builds.js says)

/** The pattern the last swings make, if any: A·B·A, A·A·B·B, A·B·P·Q·A (B opposite A, Q opposite P, P across A). */
export function comboOf(keys) {
  const n = keys.length, C = RULES.combos, by = (id) => C.find((c) => c.id === id);
  if (n >= 5) { const [a, b, c, d, e] = keys.slice(-5); if (b === OPP[a] && AXIS[c] !== AXIS[a] && d === OPP[c] && e === a) return by('ultra'); }
  if (n >= 4) { const [a, b, c, d] = keys.slice(-4); if (a === b && c === d && c === OPP[a]) return by('mega'); }
  if (n >= 3) { const [a, b, c] = keys.slice(-3); if (b === OPP[a] && c === a) return by('huge'); }
  return null;
}

/** The eye's height (fov, degrees) on a screen taller than wide — a phone held upright: past what the setting asks, about halfway to
 *  what would see as far across as up, so a foe's swing out to the side stays in the picture (60 at 390×844: 83, 45 across). */
function upright(v, aspect) {
  if (!(aspect < 1)) return v; const r = Math.PI / 180, square = 2 * Math.atan(Math.tan(v * r / 2) / aspect) / r;
  return Math.min(96, v + (square - v) * 0.55);
}
export class Duel {
  static async create(ctx) { return new Duel(ctx, await ActorLib.load(ctx.materials, ctx.shadows)); }

  /** ctx: { renderer, scene, camera, player, materials, shadows, post, world, ambience, state } */
  constructor(ctx, lib) {
    this.ctx = ctx; this.lib = lib; const { scene, camera, player, world } = ctx;
    this.sfx = new Sfx(ctx.ambience); this.sparks = new Sparks(scene);
    // pictures of the items for the pack and the shop, made on demand from the same models
    this.icons = new Icons(ctx.renderer, lib);
    if (ctx.state.icons) { ctx.state.icons.get = async (id) => { try { return this.icons.get(ITEM[id]); } catch (e) { console.error(e); return null; } }; bus.emit('icons-ready', {}); }
    this.builds = new Builds(this); this.vm = new Viewmodel(lib, camera, scene); this._gear(); this.vm.show(false);      // (the gear engine first: the fitting reads it)
    this._ray = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));
    this.wtrail = new Trail(scene, { color: [2.6, 2.2, 1.6], life: 0.18 });
    // the run: every encounter along the road. A foe is made when the pilgrim first comes near its post — except the
    // first, which stands ready at once (its model and its moves are always at hand)
    this.encs = [...RUN, ...HIDDEN.map((d) => ({ ...d, hidden: true }))].map((def) => ({ def, cfg: FOES[def.foe], foe: null, state: 'none', dist: 1e9, blocker: { x: def.at[0], z: def.at[2], r: -1, y: -99, top: -99 }, glowMats: [], glowBase: [] }));
    for (const e of this.encs) player.blockers.push(e.blocker);
    this.cur = this.encs[0]; this.prev = null; this.endRun = null; this._spawnNow(this.cur, WARDEN_MOVES);
    this.maxWas = game.maxHealth;
    this.pl = { hp: game.hp ?? game.maxHealth, shield: game.shieldPoints, shieldBroken: false, wrath: 0, magic: 0.35, swing: null, queue: null, stun: 0, lock: 0, idle: 9, sinceGuard: 9, invuln: 0, wrathing: null, casting: null, blocking: false, blockT: 0 };
    this.mode = 'explore'; this.lock = true; this.stop = 0; this.slowT = 0; this.slowK = 1; this.shake = 0; this.combo = { keys: '', last: null, t: 0 }; this.finish = null; this.after = null; this.pending = null; this.pendingBreak = null;
    this.kick = { x: new Float64Array(4), v: new Float64Array(4) }; this.flashV = 0; this.vig = 0; this.hitV = 0; this.hurtV = 0; this.stats = this._freshStats(); this.told = {}; this.since = 0; this.shakeK = 1; this.fov0 = camera.fov;
    this.treasure = new Treasure({ lib, scene, sfx: this.sfx, sparks: this.sparks, ground: (x, z, y) => this.groundY(x, z, y), toast: (t, sub) => this.toast(t, sub), blockers: player.blockers, mood: () => (ctx.state.mood ? ctx.state.mood.name : 'dusk'),
      bite: (f) => { this.pl.hp = Math.max(1, this.pl.hp - game.maxHealth * f); game.keepHp(this.pl.hp); this.sfx.hurt(); this.hurtV = 1; this.shake = Math.max(this.shake, 1.2); this.say('bite'); } });      // (a chest that bites)
    addEventListener('keydown', (e) => this.onKey(e));
    game.on('equip', () => { this._gear(); this._refit(); }); game.on('points', () => this._refit()); game.on('reset', () => { this._gear(); this._refit(true); this._restand(); });
    game.on('level', () => { this.pl.hp = game.maxHealth; game.keepHp(this.pl.hp); });      // a level gained makes the pilgrim whole
    bus.on('ui-continue', (d) => this.onContinue(d));
    bus.on('ui-run', (d) => this.onRun(d));
    player.dashCb = () => { this.sfx.whoosh(false); this.punch(0, 0, 0, 2.5); };
    if (typeof window !== 'undefined') { window.__duel = this; const q = new URLSearchParams(location.search), st = q.get('stage'); if (st) this.stage(st); this._want = q.get('enc'); }      // ?enc=<encounter id>: begin standing before that foe (for trying one fight)
  }
  // ── the run and its encounters
  /** The encounter this fight is about (the nearest foe that stands), and shorthand for what the rest of the code asks of it. */
  get foe() { return this.cur.foe; }
  get warden() { return this.cur.foe; }
  get key() { return this.cur.def.id; }
  get E() { return this.cur.cfg; }
  get blocker() { return this.cur.blocker; }
  set prevZ(z) { this.prev = null; }                                     // (tools that set the pilgrim down somewhere say so, so that no bar is "crossed")
  /** How strong an encounter's foe is now: the road's foes follow the run's number; the last one only grows when it has been beaten. */
  rankOf(e) { if (this.fixRank) return this.fixRank; const up = e.def.up || 0;      // (fixRank: the daily challenge's foe, at the day's rank)
    return e.def.last ? 1 + up + game.wins(e.def.id) * RULES.bossStep : game.blood + up; }
  /** Bring an encounter's foe into the world: its model, its moves. One whose model or moves do not exist is simply not there. */
  async _spawn(e) {
    if (e.state !== 'none') return; e.state = 'loading';
    try {
      const ok = e.cfg.rig === 'guardian' || await this.lib.loadFoe(e.cfg.rig), mod = !ok ? null : e.cfg.moves === 'warden' ? { MOVES: WARDEN_MOVES } : await import(`./foes/${e.cfg.moves}.js`).catch(() => null);
      if (!ok || !mod || !mod.MOVES) { e.state = 'missing'; return; }
      this._spawnNow(e, mod.MOVES);
    } catch (err) { console.error('foe', e.def.id, err); e.state = 'missing'; }
  }
  _spawnNow(e, moves) {
    const d = e.def, home = [d.at[0], this.groundY(d.at[0], d.at[2], d.at[1] + 1.5), d.at[2]];
    e.foe = new Foe({ lib: this.lib, scene: this.ctx.scene, rig: e.cfg.rig, moves, palette: e.cfg.palette, unstain: e.cfg.unstain, home, yaw: (d.yaw || 0) * Math.PI / 180, size: e.cfg.size, ground: (x, z, y) => this.groundY(x, z, y), on: (ev, x) => { if (e === this.cur) this.onWarden(ev, x); } });
    e.foe.setRank(this.rankOf(e), e.cfg);
    for (const g of e.foe.actor.parts) if (g) for (const c of g.children) if (/glow|ember|light/.test(c.material.name) && c.material.uniforms.uEmit && !e.glowMats.includes(c.material)) e.glowMats.push(c.material);
    e.glowBase = e.glowMats.map((m) => m.uniforms.uEmit.value);
    Object.assign(e.blocker, { x: home[0], z: home[2], r: e.foe.radius, y: home[1] - 1, top: home[1] + 3 }); e.state = 'ready';
    if (game.isBeaten(d.id)) this._heap(e);                              // felled earlier in this run: its harness lies where it fell
  }
  _heap(e = this.cur) { const W = e.foe, on = W.emit; W.emit = () => {}; W.collapse('K'); for (let i = 0; i < 300; i++) W._loose(1 / 60); W.emit = on; W.settled = 9; e.blocker.r = -1; }
  /** Every foe back on its post at the rank of the run. */
  _restand() { for (const e of this.encs) if (e.foe) { e.foe.reassemble(this.rankOf(e)); e.foe.setRank(this.rankOf(e), e.cfg); e.blocker.r = e.foe.radius; } this.finish = null; this.after2 = null; this.pending = null; }
  /** (For tools and for looking.) Go and stand before an encounter, with its foe on its feet again. */
  async goto(id) {
    const e = this.encs.find((x) => x.def.id === id); if (!e) return 'no such encounter: ' + id; if (e.state === 'none') await this._spawn(e); if (e.state !== 'ready') return `${id}: ${e.state}`;
    if (this.mode === 'duel') this.disengage(); delete game.p.beaten[id]; e.foe.reassemble(this.rankOf(e)); e.foe.setRank(this.rankOf(e), e.cfg); e.blocker.r = e.foe.radius; this.cur = e; this.finish = null; this.after2 = null; this.pending = null;
    const f = e.foe.facing, h = e.foe.home, p = this.ctx.player; p.fly = false; this.ctx.state.tour = null; p.enabled = true; p.place(h[0] + f[0] * 8.3, h[1] + 0.6, h[2] + f[2] * 8.3, Math.atan2(f[0], f[2]), 0); this.prev = null; this._refit(true); return id;
  }
  /**
   * (For tools, in a test page only.) Put a foe of another kind at an encounter's post — trial('admiral', 'h_terrace') — so a
   * new kind can be fought before its own place exists. The encounter's own foe is hidden, not destroyed.
   */
  async trial(kind, id) {
    const e = this.encs.find((x) => x.def.id === id), cfg = FOES[kind]; if (!e || !cfg) return 'no such ' + (e ? 'kind' : 'encounter');
    if (this.mode === 'duel') this.disengage(); if (e.foe) e.foe.shown = false;
    e.cfg = cfg; e.foe = null; e.state = 'none'; e.glowMats = []; e.glowBase = []; await this._spawn(e); return e.state;
  }
  /** For looking at the warden: stand it up in one stance ('guard', 'cutL_wind', 'broken', …; 'kneel' puts it back). */
  stage(key = 'guard') { const W = this.warden; if (!W.alive) { W.reassemble(W.rank); this.blocker.r = W.radius; } if (key === 'kneel') { W.reassemble(W.rank); return 'kneel'; } return W.stage(key) ? key : 'no such stance'; }
  /**
   * For looking at a foe's model in the world: stand it somewhere in one of the warden's stances ('rest', 'guard', 'cutL_w2', …).
   * kind: a rig in assets/foes/<kind>.* (or 'guardian'); at: [x, y, z] (default: beside the bridge head); size: against a man.
   * Returns the Actor (pose it yourself with actor.pose(...) for anything else); `__duel.shown` lists them, `.visible = false` hides one.
   */
  async showFoe(kind, at = null, key = 'rest', size = null) {
    if (kind !== 'guardian' && !(await this.lib.loadFoe(kind))) return 'no asset for ' + kind;
    const built = this.lib.rigDesc(kind).desc.scale || 1, a = new Actor(this.lib, kind, this.ctx.scene, size ? size / built : 1, { palette: (FOES[kind] || {}).palette, unstain: (FOES[kind] || {}).unstain }), S = a.desc.scale, k = STANCES[key] || STANCES.rest, h = this.warden.home, p = at || [h[0] + 3.2, h[1], h[2] + 2.5], feet = {};
    for (const sd of ['R', 'L']) { const [x, z, yaw] = k.feet[sd]; feet[sd] = { pos: [p[0] + x * S, p[1], p[2] + z * S], yaw, pitch: 0, lift: 0 }; }
    a.pose(toPose(k, S, { pos: p.slice(), yaw: 0 }, feet)); a.update(1); (this.shown = this.shown || []).push(a); return a;
  }
  _freshStats() { return { t: 0, parries: 0, great: 0, dodges: 0, blocks: 0, hurts: 0, wrath: 0, spells: 0, best: null, finish: 0, strings: 0 }; }
  _gear() {
    const w = game.equipped('weapon'), sh = game.equipped('shield'), lw = this.lib.itemLook(w), ls = this.lib.itemLook(sh);
    this.vm.setGear(lw.model, ls.model, lw.skin, ls.skin);
    { const pr = game.perk('roll'), pf = game.perk('fatroll'); this.ctx.player.evadeMore = (pr ? pr.iframes : 0) + (pf ? pf.iframes : 0) + (this.builds ? this.builds.evadeMore() : 0); }
    const tr = this.vm.trail && this.vm.trail.mat && this.vm.trail.mat.uniforms.uCol; if (tr) tr.value.fromArray((w.fx && w.fx.trail) || [2.6, 2.45, 2.1]);
  }
  say(id) { const w = SAY[id]; if (w) bus.emit('perk', { id, name: w[0], en: w[1] }); }
  /** How soon after a cut the next may begin (a short blade: sooner). */
  swingEnd() { const m = game.perk('mash'); return SWING_END * (m ? m.k : 1); }
  /** What the worn gear leaves of the foe's blows (a club that weakens what it touches). */
  foeK() { const n = game.perk('nerf'); return n ? 1 - n.per * (this.nerfN || 0) : 1; }
  /**
   * What the worn gear makes of a cut that is about to land: a factor on its damage. Counts the cut in this opening
   * (openN), and spends what is spent on one cut (the first of a fight, the first after a dodge).
   */
  hitScale(dir, combo = null) {
    const pl = this.pl, W = this.warden, G = (id) => game.perk(id), max = game.maxHealth, n = (this.openN = (this.openN || 0) + 1); let k = this.builds.scale(dir, n, combo), p;
    if ((p = G('nohes')) && n === 1 && this.parryBrokeAt != null && this.since - this.parryBrokeAt <= p.secs) { k *= p.mult; this.say('hesitate'); }
    if ((p = G('six')) && (this.sixN = (this.sixN || 0) + 1) % p.every === 0) { k *= p.mult; this.say('six'); }
    if ((p = G('phase2')) && this.phase2On) k *= p.mult;
    if ((p = G('temp'))) k *= p.lo + Math.random() * (p.hi - p.lo);
    if ((p = G('died'))) k *= 1 + Math.min(p.max, p.per * (game.p.runDeaths || 0));
    if ((p = G('exec')) && W.hp < W.hpMax * p.below) k *= p.mult;
    if ((p = G('meta'))) k *= 1 + (game.itemWins(game.equippedId('weapon')) >= p.after ? p.nerfed : p.bonus);
    if ((p = G('ngplus'))) k *= 1 + Math.min(p.max, p.per * (game.blood - 1));
    if ((p = G('blasph')) && this.E.boss) k *= 1 + p.boss + p.per * Math.floor((1 - W.hp / W.hpMax) * 10);
    if ((p = G('thousand'))) k *= 1 + p.per * (n - 1);
    if ((p = G('nightwatch')) && this.moodName() === 'eclipse') k *= 1 + p.bonus;
    if ((p = G('overachiever'))) k *= 1 + Math.min(p.max, p.per * (game.p.streak || 0));
    if ((p = G('endgame'))) k *= 1 + p.out;
    if ((p = G('umbra'))) k *= 1 + (this.moodName() === 'eclipse' ? p.dark : p.dusk);
    if ((p = G('sovereign'))) k *= 1 + p.bonus;
    if ((p = G('greedy'))) k *= n <= 3 ? 1 + p.early : n >= 5 ? 1 - p.late : 1;
    if ((p = G('delay')) && n % 3 === 0) { k *= p.mult; this.say('delay'); }
    if ((p = G('gitgud'))) k *= 1 + Math.min(p.max, p.per * (this.streak || 0));
    if ((p = G('bigone'))) k *= 1 + p.max * Math.min(1, Math.max(0, (this.sinceHit ?? 9) - 0.5) / p.secs);
    if ((p = G('p2w'))) k *= 1 + Math.min(p.max, game.gold / 100 * p.per);
    if ((p = G('lastbreath')) && pl.hp < max * p.below) k *= 1 + p.bonus;
    if ((p = G('nine')) && !this.nineUsed) { this.nineUsed = true; k *= p.mult; this.say('nine'); }
    if ((p = G('glass'))) k *= 1 + p.out;
    if ((p = G('suffer'))) k *= 1 + p.max * Math.min(1, Math.max(0, 1 - (pl.hp / max - 0.1) / 0.9));
    if ((p = G('align'))) k *= 1 - p.out;
    if ((p = G('roll')) && this.rollBuff) { this.rollBuff = false; k *= 1 + p.bonus; }
    if ((p = G('halluc'))) { const r = Math.random(); if (r < p.zero) { k = 0; this.say('lie'); } else if (r < p.zero + p.big) { k *= p.mult; this.say('sure'); } }
    return k;
  }
  /** How much longer than its own a broken guard stays down, by what is worn (a blade that makes it stay broken, the sovereign's, all Four Symbols, the opener's qualities) — for every break, however it was made. */
  breakK() { return (1 + ((game.perk('broke') || {}).more || 0)) * (1 + ((game.perk('sovereign') || {}).dur || 0)) * (game.setCount('sixiang') >= 4 ? 1.3 : 1) * this.builds.openK(); }
  /** What everything worn makes of a spell's power: a ring that words it well, a ring that doubles it, the sun for light, and the spell power the gear adds. */
  spellPowerK(elem) { const pPr = game.perk('prompt'); return (game.perk('ringun') ? 2 : 1) * (1 + (pPr ? pPr.power : 0)) * (elem === 'light' && game.perk('sun') ? 1 + game.perk('sun').light : 1) * this.builds.spellK(); }
  /** How full the measure of wrath must be for its strike (a signet lets it go sooner). */
  wrathNeed() { const p = game.perk('firstring'); return p ? p.at : 1; }
  moodName() { return this.ctx.state.mood ? this.ctx.state.mood.name : 'dusk'; }
  /** A second blow riding on a landed cut (lightning, a toll, light, a falling star; 易伤 counts). Returns true if that was the end of the foe. */
  extraHit(n, elem, dir, look) {
    const W = this.warden; if (!W.alive || W.state === 'doomed' || n <= 0) return false; n = Math.max(1, Math.round(n * this.builds.vulnK())); const q = this.woundPoint(), col = ELCOL[elem] || WHITE;
    if (look === 'bolt') { this.sparks.burst(q, [0, 0.4, 0], 14, [10, 9.5, 3.5], { speed: 6, life: 0.25, kind: 'spark' }); this.sparks.flash(q, 'burst', [9, 9, 4], { size: 0.3 * this.near(q), grow: 2, life: 0.08 }); }
    else if (look === 'bell') { this.sparks.flash(q, 'ring', [10, 8, 4], { size: 0.35 * this.near(q), grow: 6, life: 0.45, alpha: 0.5, light: false }); if (this.sfx.toll) this.sfx.toll(0, false, 0.35); }
    else if (look === 'star') { const top = [q[0], q[1] + 2.4, q[2]]; this.sparks.burst(top, [0, -1, 0], 18, [10, 10, 8.5], { speed: 9, spread: 0.15, life: 0.3, kind: 'spark', gravity: 6 }); this.sparks.flash(q, 'burst', [10, 10, 8], { size: 0.45 * this.near(q), grow: 2.4, life: 0.12 }); }
    else this.sparks.flash(q, 'burst', col, { size: 0.32 * this.near(q), grow: 2, life: 0.1 });
    bus.emit('hit', { amount: n, elem, combo: null }); return W.wound(n, dir, false);
  }
  /** Damage that no guard stops (as a spell's does): lightning on a perfect parry, a burst when a guard breaks (易伤 counts). */
  magicHit(n, elem, look) {
    const W = this.warden; if (!W.alive || W.state === 'doomed' || n <= 0) return; n = Math.max(1, Math.round(n * this.builds.vulnK())); const q = this.woundPoint(), col = ELCOL[elem] || WHITE;
    if (look === 'storm') { const top = [q[0], q[1] + 3.2, q[2]]; this.sparks.burst(top, [0, -1, 0], 30, [9, 10, 11], { speed: 12, spread: 0.1, life: 0.25, kind: 'spark', gravity: 4 }); this.flashV = Math.max(this.flashV, 0.45); this.shake = Math.max(this.shake, 0.5); }
    else if (look === 'fork') { this.sparks.flash(q, 'ring', [6, 10, 8], { size: 0.5, grow: 9, life: 0.55, alpha: 0.55, light: false }); if (this.sfx.toll) this.sfx.toll(0, true, 0.5); }
    else if (look === 'dawn') { this.sparks.flash(q, 'ring', [10, 9.5, 7], { size: 0.5, grow: 8, life: 0.5, alpha: 0.6 }); this.flashV = Math.max(this.flashV, 0.4); }
    else if (look === 'blacksun') { this.sparks.burst(q, [0, 0.6, 0], 70, [6, 2.5, 11], { speed: 7, spread: 1, life: 0.9, size: 1.3, gravity: 1, kind: 'ember' }); this.sparks.flash(q, 'ring', [6, 3, 11], { size: 0.6, grow: 9, life: 0.6, alpha: 0.6 }); this.flashV = Math.max(this.flashV, 0.5); if (this.sfx.blast) this.sfx.blast(); }
    else if (look === 'seafire') {       // green fire runs out of the pilgrim along the ground and breaks over the foe
      const c = this.vm.midW; this.sparks.flash([c.x, c.y - 0.6, c.z], 'ring', [2.5, 10, 7.5], { size: 0.4, grow: 10, life: 0.5, alpha: 0.55, light: false });
      this.sparks.burst(q, [0, 0.8, 0], 40, [2.5, 10, 7.5], { speed: 5, spread: 1, life: 0.8, size: 1.2, gravity: -1, kind: 'ember' }); if (this.sfx.toll) this.sfx.toll(0, true, 0.4);
    }
    this.sparks.flash(q, 'burst', col, { size: 0.5 * this.near(q), grow: 2.4, life: 0.14 }); this.say(look);
    W.hp = Math.max(0, W.hp - n); bus.emit('hit', { amount: n, elem, combo: null });
    if (W.hp <= 0) { W.wound(0, 'K'); this.beaten('K'); }
  }
  /** A guard has just been broken (by a parry, a dodge, a block or the strike of wrath): what the worn gear makes of it. */
  onBreakPerks() {
    let p; const G = (id) => game.perk(id);
    const last = this.builds.lastRaw || game.attack; this.builds.onBreak();      // (what the last cut dealt, before 易伤 — which the burst takes again as it lands)
    if ((p = G('dawn'))) this.magicHit(Math.round(last * p.mult), 'light', 'dawn');
    if ((p = G('blacksun'))) { this.magicHit(Math.round(last * (p.base + p.per * this.builds.vuln)), 'dark', 'blacksun'); this.pl.hp = Math.min(game.maxHealth, this.pl.hp + game.maxHealth * p.heal); }
  }
  /** Whether something worn keeps a foe's element out altogether (a drake's scale; a smith's apron against fire and lightning; a drowned greatcoat against ice). */
  elemShut(el) { return !!el && (!!game.perk('drakescale') || (!!game.perk('apron') && (el.type === 'fire' || el.type === 'shock')) || (!!game.perk('greatcoat') && el.type === 'ice') || (!!game.perk('kusanagi') && el.type === 'fire')); }
  /** A blow that should have landed and, by something worn, did not: it passes like a near miss. */
  _spared(id) { this.say(id); this.pl.invuln = Math.max(this.pl.invuln, 0.35); this.flashV = Math.max(this.flashV, 0.35); this.sfx.whoosh(false); this.punch(0.01, 0, 0, 1.5); return 'spared'; }
  /** How long before a blow arrives a swing may have begun and still turn it aside (a ring may widen it). */
  guardWin(hasty = false) { const e = game.perk('ease'); if (hasty && game.perk('calm')) hasty = false; return (hasty ? HASTY_WIN : GUARD_WIN) + (e ? e.win : 0) + this.builds.winMore(); }      // (calm: a circlet that will not let the hand flail)
  /**
   * New gear or points take effect at once (the pilgrim's life keeps its share of the new whole). Out of a fight the shield
   * is whole again — life is not given back for nothing: a level, a draught, or a run begun anew (whole = true) restores it.
   */
  _refit(whole = false) {
    const pl = this.pl, max = game.maxHealth;
    if (whole) { pl.hp = max; pl.magic = 0.35; pl.wrath = 0; } else if (this.maxWas && this.maxWas !== max) pl.hp = pl.hp * max / this.maxWas;
    this.maxWas = max; pl.hp = Math.min(pl.hp, max);
    if (this.mode !== 'duel') { pl.shield = game.shieldPoints; pl.shieldBroken = false; game.keepHp(pl.hp); }
  }
  /** H: a healing draught makes the pilgrim whole — out of a fight only. */
  drink() {
    const pl = this.pl; if (!this.active) return;
    if (this.mode !== 'explore') { if (this.sfx.deny) this.sfx.deny(); if (game.potions > 0 && (!this.told.potion || this.since - this.told.potion > 8)) { this.told.potion = this.since; this.toast(t('b.noHand'), t('b.noHand.sub')); } return; }
    if (pl.hp >= game.maxHealth - 0.5) return;
    { const pf = game.perk('free'), spared = !!pf && game.potions > 0 && Math.random() < pf.chance; if (spared) this.say('spared'); else if (!game.usePotion()) { if (this.sfx.deny) this.sfx.deny(); return; } }
    pl.hp = game.maxHealth; game.keepHp(pl.hp); this.sfx.cast('heal'); this.flashV = Math.max(this.flashV, 0.28); bus.emit('potion', { left: game.potions }); this.toast(t('b.drunk'), t('b.left', { n: game.potions }));
  }
  groundY(x, z, yHint) { this._ray.origin.set(x, yHint + 1.6, z); const h = this.ctx.player.bvh.raycastFirst(this._ray, THREE.DoubleSide); return h && h.distance < 8 ? this._ray.origin.y - h.distance : yHint; }
  get active() { const s = this.ctx.state, p = this.ctx.player; return s.started && p.enabled && !s.tour && !p.fly && !s.menu && (this.mode === 'explore' || this.mode === 'duel'); }
  toast(text, sub) { bus.emit('toast', { text, sub }); }

  // ── weight: the view is thrown about, time catches, light flares
  /** Throw the view: pitch (up +), yaw (left +), roll, and a jump of the field of view (degrees). */
  punch(p = 0, y = 0, r = 0, fov = 0) { const v = this.kick.v; v[0] += p * 26; v[1] += y * 26; v[2] += r * 26; v[3] += fov * 22; }
  /** Everything a blow landing somewhere does to the screen. */
  /** How large a flash should be drawn at `pos` so that it looks the same size near and far (1 at three metres). */
  near(pos) { const c = this.ctx.camera.position, d = Math.hypot((pos.x ?? pos[0]) - c.x, (pos.y ?? pos[1]) - c.y, (pos.z ?? pos[2]) - c.z); return Math.max(0.22, Math.min(1.2, d / 3)); }
  impact(pos, power = 1, col = STEEL, dir = [0, 0.5, 0], shake = 0.22 + 0.24 * power) {
    this.sparks.burst(pos, dir, Math.round(22 * power), col, { speed: 5.5 + 2.5 * power, life: 0.42, size: 1.1 });
    const nk = this.near(pos); this.sparks.flash(pos, 'burst', [col[0] * 0.9, col[1] * 0.9, col[2] * 0.9], { size: (0.3 + 0.2 * power) * nk, grow: 2.0, life: 0.1 });
    if (power >= 1.4) this.sparks.flash(pos, 'ring', WHITE, { size: 0.22 * nk, grow: 3.0, life: 0.2, alpha: 0.4 });
    this.shake = Math.max(this.shake, shake); this.flashV = Math.max(this.flashV, 0.08 * power);   // tremor is rationed: little for the pilgrim's own blows, a lot for the ones that land on them
  }

  // ── the warden's own noises and turns
  onWarden(ev, d) {
    const cam = this.ctx.camera.position, W = this.warden, near = (p) => Math.max(0, 1 - Math.hypot(p[0] - cam.x, p[2] - cam.z) / 26);
    if (ev === 'step') { const g = near(d.pos); if (g > 0.02) { this.sfx.tread(g * (d.heavy ? 1.15 : 0.8) * Math.min(1.6, Math.pow(W.S / 1.46, 1.4))); this.shake = Math.max(this.shake, g * g * (d.heavy ? 0.6 : 0.3)); this.sparks.burst([d.pos[0], d.pos[1] + 0.03, d.pos[2]], [0, 0.4, 0], 6, [0.5, 0.42, 0.32], { speed: 1.1, spread: 1, life: 0.5, size: 1.4, gravity: 2 }); } }
    else if (ev === 'tell') {          // a blow is announced: a glint runs up the blade — pale for steel that can be met, red for what cannot
      if (d.blow.from !== 'body') this.sparks.flash(d.pos, 'glint', WHITE, { size: 0.9, grow: 1.4, life: 0.3, alpha: 0.7, follow: () => W.bladePoint(0.62) });   // the raised steel catches the light
      this.sfx.tell(d.red, d.heavy);
    }
    else if (ev === 'whoosh') this.sfx.whoosh(true, 0, d.heavy);
    else if (ev === 'ring') { this.sparks.flash(d.pos, 'ring', [8, 8.8, 10], { size: 0.3, grow: 9, life: 0.7, alpha: 0.3, light: false }); if (this.sfx.toll) this.sfx.toll(0, false, 0.55); }      // a bell rung as it rises: the first sound of the fight
    else if (ev === 'slam') {          // a blow comes down on the paving (or a bell is struck): dust and grit thrown out in a ring, the ground felt through the feet
      const g = near(d.pos), sea = d.kind === 'seafire', toll = d.kind === 'toll' || sea, col = sea ? [2.5, 10, 7.5] : toll ? [9, 9.4, 10] : [1.3, 1.1, 0.85];      // (seafire: the admiral's green ring)
      if (toll) { const q = W.blade.tip; this.sparks.flash(q, 'ring', col, { size: 0.5, grow: 16, life: 0.55, alpha: 0.55 }); this.sparks.flash(q, 'burst', col, { size: 0.5 * this.near(q), grow: 2.2, life: 0.16 }); if (this.sfx.toll) this.sfx.toll(0, this.E.weapon === 'maul'); else this.sfx.bell(); }
      else { this.sparks.burst([d.pos[0], d.pos[1] + 0.06, d.pos[2]], [0, 0.9, 0], 46, col, { speed: 4.2, spread: 1, life: 0.8, size: 1.7, gravity: 6, ground: d.pos[1] }); this.sparks.flash([d.pos[0], d.pos[1] + 0.1, d.pos[2]], 'ring', [2.2, 1.9, 1.5], { size: 0.5, grow: 6 * Math.min(2, d.r / 3), life: 0.4, alpha: 0.4, light: false }); this.sfx.thud(); }
      this.shake = Math.max(this.shake, g * (0.9 + 0.5 * d.power)); this.punch(-0.02 * g, 0, 0, 2 * g);
    }
    else if (ev === 'stepback') { this.sfx.ready(d.n); bus.emit('string', { n: d.n }); }
    else if (ev === 'thrown') this.sfx.groan(false);
    else if (ev === 'surge') {       // a stage ends: it sinks onto its sword, and the heat coming off it presses the pilgrim back
      const pl = this.ctx.player, dx = pl.pos.x - W.pos[0], dz = pl.pos.z - W.pos[2], l = Math.hypot(dx, dz) || 1;
      this.sfx.surge(); this.surgeFx = { t: 0, next: 0 }; this.pl.swing = null; this.pl.queue = null; if (this.mode === 'duel' && l < 4.5) pl.kick.set(dx / l * 4.2, 0, dz / l * 4.2); bus.emit('stage', { phase: d.phase, of: 3 });
    }
    else if (ev === 'blast') {       // a stage ends: the fire in it bursts out and throws the pilgrim back to where the fight began
      const pl = this.ctx.player, dx = pl.pos.x - W.pos[0], dz = pl.pos.z - W.pos[2], l = Math.hypot(dx, dz) || 1, g = Math.max(0, 1 - l / 9), rw = W.actor.rig.w, p = this.E.peal || this.E.blastAt === 'offhand' ? (rw.offBlade || rw.weapon).tip : rw.sternum;      // (a peal bursts from the bell that was struck; blastAt 'offhand': from what the left hand holds, a lantern, without a bell)
      this.sfx.blast(); this.shake = Math.max(this.shake, 0.6 + 1.2 * g); this.flashV = Math.max(this.flashV, 0.5); this.vig = Math.max(this.vig, 0.8 * g);
      const F = this.E.fire || EMBER; if (this.E.peal && this.sfx.toll) this.sfx.toll(0, this.E.weapon === 'maul');      // (peal: the end of a stage is a bell struck — the king's, the ringer's own head)
      this.sparks.burst(p, [0, 0.7, 0], 110, F, { speed: 8, spread: 1, life: 1.1, size: 1.4, gravity: 3 }); this.sparks.flash(p, 'burst', F, { size: 1.4, grow: 2.4, life: 0.26 }); this.sparks.flash(p, 'ring', F, { size: 0.5, grow: 6, life: 0.55, alpha: 0.6 });
      if (this.mode === 'duel' && l < 9) { pl.kick.set(dx / l * 9 * (0.4 + 0.6 * g), 0, dz / l * 9 * (0.4 + 0.6 * g)); this.punch(0.035, 0, 0, 6); this.pl.swing = null; this.pl.queue = null; this.pl.stun = Math.max(this.pl.stun, 0.3); this.vm.jolt(2.4); }
    }
    else if (ev === 'recover') {      // the opening is over: it heaves itself upright and shoulders the pilgrim back to arm's length
      const pl = this.ctx.player, dx = pl.pos.x - W.pos[0], dz = pl.pos.z - W.pos[2], l = Math.hypot(dx, dz) || 1; this.sfx.groan(true); this.shake = Math.max(this.shake, 0.6);
      if (l < 3.1 && this.mode === 'duel') { pl.kick.set(dx / l * 3.4, 0, dz / l * 3.4); this.punch(0.02, 0, 0, 2); }
    }
    else if (ev === 'groan') this.sfx.groan(d.deep);
    else if (ev === 'rise') this.sfx.rise();
    else if (ev === 'clatter') this.sfx.clatter(Math.min(1, d.v / 6) * near(d.pos));
    else if (ev === 'open' || ev === 'broken') { const b = this.pendingBreak || { kind: 'wrath', marks: 4, dur: RULES.breaks.wrath }; this.pendingBreak = null; this.combo = { keys: game.perk('context') ? this.combo.keys.slice(-4) : '', last: null, t: 0 }; this.sfx.breakGuard(); if (this.sfx.stagger) this.sfx.stagger(); this.punch(0, 0, 0, -3); if (this.ctx.post) this.ctx.post.punch = 1; bus.emit('break', b); }
  }

  // ── keys
  onKey(e) {
    if (e.repeat || !this.active) return;
    const c = e.code;
    if (c === 'KeyJ' || c === 'KeyK' || c === 'KeyL' || c === 'KeyI') this.press(c[3]);
    else if (c === 'KeyQ') this.wrath();
    else if (c === 'KeyO') this.openSpell();
    else if (c === 'KeyF' && !e.altKey && this.mode === 'duel') { this.lock = !this.lock; this.toast(this.lock ? t('b.viewLocked') : t('b.viewFree')); }
    else if (c === 'KeyE') this.interact();
    else if (c === 'KeyH') this.drink();
  }
  /** The blow this swing direction could turn aside, if one is in the air (let go, or about to be) and within reach of the pilgrim; else null. */
  answers(dir) {
    const W = this.warden, th = W.threat; if (!th || !th.parry || !th.keys.includes(dir) || !(th.released || th.eta < th.strike + 0.07)) return null;
    return this.distTo() < W.blow.reach * (W.S / 1.5) + W.blow.lunge + 0.8 + (W.blow.pin ? 0 : CHASE * (W.S / 1.5)) ? th : null;      // (it follows one who backs off: CHASE, foe.js)
  }
  press(dir) {
    const pl = this.pl; if (pl.stun > 0 || pl.wrathing) return;
    if (pl.casting) return this.stroke(dir);
    const sw = pl.swing, late = this.pending && (this.pending.res.blow.parry || []).includes(dir) ? this.pending.res.blow : null, th = this.answers(dir), from = late ? late.from : th ? th.dir : null;
    if (from) {
      // an answer to a blow in the air comes out at once, whatever the arm was doing (attacks are committed; the guard is not) —
      // unless the arm is already making that answer, in which case pressing again changes nothing
      if (sw && sw.guard && !late && th.keys.includes(sw.dir) && sw.t + th.eta <= this.guardWin(sw.hasty)) return;      // (…and will still be in time when the blow arrives)
    } else {
      if (pl.lock > 0) return;                                           // the last swing was stopped: the arm is still ringing
      { const pL = game.perk('limit'); if (pL && this.mode === 'duel' && (this.hitsN || 0) >= pL.hits && (this.sinceHit ?? 9) < pL.cool) { if (this.sfx.deny) this.sfx.deny(); if (!this.toldLimit || this.since - this.toldLimit > 2) { this.toldLimit = this.since; this.say('limit'); } return; } }      // past its limit, a cut must cool
      if (sw && sw.t < this.swingEnd()) { pl.queue = dir; return; }
    }
    const hasty = !!from && pl.sinceGuard < 0.5;                         // an answer thrown out on the heels of another answer: flailing, not parrying (a cut followed by an answer is not that)
    pl.swing = { dir, t: 0, done: false, guard: !!from, hasty }; pl.queue = null; pl.lock = 0; if (from) pl.sinceGuard = 0;
    if (from) this.vm.guard(from); else this.vm.swing(dir);
    this.sfx.swing(dir); bus.emit('swing', { dir });
    // the body goes with the cut
    if (dir === 'J') this.punch(0, 0.011, 0.012); else if (dir === 'L') this.punch(0, -0.011, -0.012); else if (dir === 'I') this.punch(0.012, 0, 0); else this.punch(-0.014, 0, 0);
  }
  distTo() { const p = this.ctx.player.pos, w = this.warden.pos; return Math.hypot(p.x - w[0], p.z - w[2]); }
  facingFoe(tol = 1.05) { const p = this.ctx.player, w = this.warden.pos; return Math.abs(wrap(Math.atan2(-(w[0] - p.pos.x), -(w[2] - p.pos.z)) - p.yaw)) < tol; }
  inReach() { return this.warden.alive && this.distTo() < 2.55 + this.warden.reachBody + this.builds.reach() && this.facingFoe(); }

  /** The moment a swing reaches where the foe stands. */
  contact(sw) {
    const W = this.warden; if (sw.guard) return;                         // the blade is being kept for the blow that is coming
    { const th = this.answers(sw.dir); if (th && th.released) { sw.guard = true; return; } }   // begun as a cut, but the foe's blow has been let go meanwhile: it meets that instead
    const reach = this.inReach(), r = W.struck(sw.dir, reach);
    if (r === 'hit') return this.strike(sw.dir);
    if (r === 'clang' && this.builds.breakThrough()) { const dur = 1.2 * this.breakK(); this.pendingBreak = { kind: 'wrath', marks: 2, dur }; W.shatter(dur); this.onBreakPerks(); this.flashV = Math.max(this.flashV, 0.35); return this.strike(sw.dir); }      // (a counter after a block goes through)
    if (r === 'clang' && game.perk('jailbreak') && !this.jailUsed && !W.surging) {      // once a fight, the blade from the cell goes through the guard
      this.jailUsed = true; this.say('jail'); { const dur = 1.4 * this.breakK(); this.pendingBreak = { kind: 'wrath', marks: 2, dur }; W.shatter(dur); } this.onBreakPerks(); this.flashV = Math.max(this.flashV, 0.4); return this.strike(sw.dir);
    }
    if (r === 'clang') {
      { const pR = game.perk('resonance'); if (pR && !W.surging) W.poise += pR.k; }                    // (bell-bronze: even a stopped swing tells on the measure)
      const pHook = game.perk('hook'); if (pHook && !W.surging) W.poise += pHook.k; this.builds.onClang();      // (a hooked blade reaches round the guard; a sword beam still flies)
      // stopped by its guard — but steel on a harness still tells: a little is taken (never the last of it)
      // …and less each time: the first swing it stops takes the full scratch, the second half of it, any more nothing (W.clangs counts
      // the swings stopped since its last pattern; by the second it is already answering)
      const worn = pHook || W.clangs <= 1 ? 1 : W.clangs === 2 ? 0.5 : 0, amount = W.surging || !worn ? 0 : Math.max(1, Math.round(game.attack * RULES.chip * (this.E.chip ?? 1) * worn * this.builds.vulnK())); if (amount) W.chip(amount);
      this.vm.recoil(); if (this.sfx.chip) this.sfx.chip(); else this.sfx.clang(); this.pl.queue = null; this.pl.lock = 0.34; this.pl.wrath = Math.min(1, this.pl.wrath + 0.012);
      const c = this.clashPoint(); this.impact(c, 0.9, STEEL, [0, 0.6, 0]); this.sparks.flash(c, 'glint', WHITE, { size: 0.7 * this.near(c), life: 0.12 }); this.stop = 0.05;
      const k = sw.dir === 'J' ? [0, -0.02, -0.02] : sw.dir === 'L' ? [0, 0.02, 0.02] : sw.dir === 'I' ? [-0.02, 0, 0] : [0.022, 0, 0]; this.punch(k[0], k[1], k[2], 1.5);
      bus.emit('clang', {}); if (amount) bus.emit('scratch', { amount, guard: true });
      if (pHook) this.pl.lock = 0.2;
      if (game.first('tip-clang')) this.toast(t('b.guardHolds'), t('b.guardHolds.sub'));
      return;
    }
    if (r === 'scratch') {                                              // a hit while it is in the middle of its own blow only scratches
      const amount = Math.max(1, Math.round(game.attack * RULES.scratch * this.builds.vulnK())), beaten = W.scratch(amount);
      this.sfx.scratch(); this.sparks.burst(this.woundPoint(), [0, 0.5, 0], 8, [7, 5, 2], { speed: 3.5, life: 0.25 }); this.stop = 0.02; this.hitV = Math.max(this.hitV, 0.35); this.pl.queue = null; this.pl.lock = 0.26; bus.emit('scratch', { amount });
      if (beaten) this.beaten(sw.dir);
    }
  }
  /**
   * Where the two swords meet, as the eye sees it: the place on the foe's blade that the pilgrim's blade crosses on the
   * screen (the pilgrim's sword is an arm's length from the eye and the foe's is metres off: the point midway between them
   * in space is not where they are seen to cross). Drawn a little toward the eye, so that nothing hides it.
   */
  clashPoint() {
    const cam = this.ctx.camera, w = this.warden.blade, V = this._cv || (this._cv = [0, 1, 2, 3].map(() => new THREE.Vector3())), A = V[0].set(w.base[0], w.base[1], w.base[2]), B = V[1].set(w.tip[0], w.tip[1], w.tip[2]);
    // the part of the foe's blade that is in front of the eye
    const za = A.clone().applyMatrix4(cam.matrixWorldInverse).z, zb = B.clone().applyMatrix4(cam.matrixWorldInverse).z, NEAR = -0.25;
    if (za > NEAR && zb > NEAR) return [this.vm.midW.x, this.vm.midW.y, this.vm.midW.z];                 // all of it is behind the eye: the pilgrim's own blade, then
    if (zb > NEAR) B.lerpVectors(A, B, (NEAR - za) / (zb - za)); else if (za > NEAR) A.lerpVectors(B, A, (NEAR - zb) / (za - zb));
    const a0 = [A.x, A.y, A.z], b0 = [B.x, B.y, B.z], k = cam.aspect; A.project(cam); B.project(cam); const C = V[2].copy(this.vm.inW).project(cam), D = V[3].copy(this.vm.tipW).project(cam);
    const ux = (B.x - A.x) * k, uy = B.y - A.y, vx = (D.x - C.x) * k, vy = D.y - C.y, wx = (A.x - C.x) * k, wy = A.y - C.y;
    const a = ux * ux + uy * uy, b = ux * vx + uy * vy, c = vx * vx + vy * vy, d = ux * wx + uy * wy, e = vx * wx + vy * wy, den = a * c - b * b;
    let sN = den > 1e-9 ? (b * e - c * d) / den : 0.5; sN = Math.max(0.12, Math.min(0.96, sN));
    const p = [a0[0] + (b0[0] - a0[0]) * sN, a0[1] + (b0[1] - a0[1]) * sN, a0[2] + (b0[2] - a0[2]) * sN], cp = cam.position;
    return [p[0] + (cp.x - p[0]) * 0.12, p[1] + (cp.y - p[1]) * 0.12, p[2] + (cp.z - p[2]) * 0.12];
  }
  woundPoint() { const s = this.warden.actor.rig.w.sternum, c = this.ctx.camera.position, d = [c.x - s[0], 0, c.z - s[2]], l = Math.hypot(d[0], d[2]) || 1; return [s[0] + d[0] / l * 0.5, Math.min(s[1], c.y + 0.25) - 0.22, s[2] + d[2] / l * 0.5]; }

  /** A swing lands on a foe whose guard is down. */
  strike(dir) {
    const W = this.warden, E = this.E, pl = this.pl, p = this.woundPoint(), side = [-Math.cos(this.ctx.player.yaw), 0, Math.sin(this.ctx.player.yaw)];   // screen-left in the world
    const along = dir === 'J' ? [side[0], 0.25, side[2]] : dir === 'L' ? [-side[0], 0.25, -side[2]] : dir === 'I' ? [0, 1, 0] : [0, -0.6, 0];
    if (W.state === 'doomed') {
      if (this.finish && this.finish.count < 6) { this.builds.onFinishCut(); this.finish.count++; this.finish.dir = dir; W.wound(0, dir, false); this.sfx.hit(false); this.impact(p, 1, STEEL, along, 0.4); this.slash(dir); this.hitV = 1; this.stop = 0.05; this.punch(0, 0, 0, -1.2); bus.emit('finish', { count: this.finish.count, xp: Math.round(E.xp(W.rank) * 0.03 * this.finish.count) }); }
      return;
    }
    const el = game.strikeElem; let elem = 0, elType = null;
    if (el && (!E.immune.includes(el.type) || this.builds.pierce())) { elem = Math.round(el.power * this.builds.elemK()); elType = el.type; const ae = E.elem(W.rank); if (ae && ELEMENTS[el.type].foe === ae.type) elem = Math.round(elem * ((game.perk('superfx') || {}).mult || this.builds.advantage())); }
    const pHang = game.perk('hang'), pMog = game.perk('mog'), outclass = pMog && E.level(W.rank) <= game.level ? 1 + pMog.bonus : 1;
    this.combo.keys += dir; const c = comboOf(this.combo.keys), mult = c ? c.mult + (pHang ? pHang.add : 0) + this.builds.comboAdd() : 1, pLag = game.perk('lag'), whole = (game.attack + elem + this.builds.takeStore()) * mult * outclass * this.hitScale(dir, c); let amount = Math.round(whole * (pLag ? pLag.now : 1));      // (let: a polite blade may yet decline it)
    if (c) { this.combo.last = c; this.combo.keys = ''; if (!this.stats.best || c.mult > this.stats.best.mult) this.stats.best = c; } this.combo.t = 0;
    if (game.perk('refuse') && !this.refused && amount >= W.hp && W.hp > 1) { this.refused = true; amount = W.hp - 1; this.say('refuse'); }      // (it declines — once)
    let beaten = W.wound(amount, dir, !!c); this.sinceHit = 0; const raw = amount / (this.builds.hitVulnK || 1);      // (raw: what it dealt before 易伤, which whatever rides on it takes again)
    // what the worn gear adds to a hit that has landed
    { const G = (id) => game.perk(id); let p; this.hitsN = (this.hitsN || 0) + 1;
      if ((p = G('leech'))) pl.hp = Math.min(game.maxHealth, pl.hp + amount * p.share);
      if ((p = G('chill'))) W.chill = Math.min(p.max, (W.chill || 0) + p.per);
      if ((p = G('venom'))) { const v = this.venom || (this.venom = { n: 0, t: 0, next: 1 }); v.n = Math.min(p.stacks, v.n + 1); v.t = p.secs; v.per = Math.max(v.per || 1, Math.round(raw * p.per)); }      // (each layer: a share of the heaviest hit that fed it)
      if (!beaten && (p = G('bolt'))) beaten = this.extraHit(Math.round(raw * p.share), 'shock', dir, 'bolt');
      if (!beaten && (p = G('kingbell'))) { beaten = this.extraHit(Math.round(raw * p.share), 'light', dir, 'bell'); if ((this.bellN = (this.bellN || 0) + 1) % p.vulnEvery === 0) this.builds.addVuln(1); }
      if (!beaten && (p = G('unstained'))) beaten = this.extraHit(Math.round(raw * p.share), 'light', dir, 'holy');
      if (!beaten && (p = G('star')) && this.starT > 0) beaten = this.extraHit(Math.round(raw * p.share), 'light', dir, 'star'); }
    beaten = this.builds.onHit(dir, amount, elType, beaten, !!c) || beaten;      // (what the worn gear adds to it: builds.js)
    { const pP = game.perk('parrot'), pLB = game.perk('lastbreath'), pC = game.perk('clip'), pN = game.perk('nerf');
      if (pLag && !beaten) (this.lagQ = this.lagQ || []).push({ t: pLag.secs, amount: Math.round(whole * pLag.late) });                                    // …the rest of it is still on its way
      if (pP && !beaten && amount > 0 && Math.random() < pP.chance) { const ex = Math.max(1, Math.round(amount * pP.share)); beaten = W.wound(ex, dir, false); this.say('parrot'); bus.emit('hit', { amount: ex, elem: elType, combo: null }); }
      if (pLB && pl.hp < game.maxHealth * pLB.below) pl.hp = Math.min(game.maxHealth, pl.hp + game.maxHealth * pLB.heal);
      if (pC) this.clipGold = (this.clipGold || 0) + amount * pC.share;
      if (pN) this.nerfN = Math.min(Math.round(pN.max / pN.per), (this.nerfN || 0) + 1); }
    { const pT = game.perk('toll'), pB = game.perk('burn'), pL = game.perk('la');
      if (c && pHang) this.onWarden('slam', { pos: [W.pos[0], this.groundY(W.pos[0], W.pos[2], W.pos[1]), W.pos[2]], r: 2.4, power: 1.2, kind: 'ground' });      // the tamper: the last blow of a pattern shakes the ground under it
      if (pB) this.burn = { t: pB.secs, next: (this.burn && this.burn.next) || 1, per: Math.max(this.burn ? this.burn.per : 1, Math.round(raw * pB.share)) };                                                // it burns for a while after
      if (pL) pl.wrath = Math.min(1, pl.wrath + 0.05 * (pL.k - 1));
      if (pT && !beaten && (this.tollN = (this.tollN || 0) + 1) % pT.every === 0) {                                                                     // every fifth blow the blade tolls
        const extra = Math.round(amount * pT.mult), q = this.woundPoint();
        this.sparks.flash(q, 'ring', [8.5, 9.2, 10], { size: 0.4 * this.near(q), grow: 7, life: 0.5, alpha: 0.55 }); if (this.sfx.toll) this.sfx.toll(0, false, 0.6);
        beaten = W.wound(extra, 'K', true); bus.emit('hit', { amount: extra, elem: 'light', combo: { id: 'toll', name: '钟鸣', mult: 1 } });
      } }
    this.sfx.hit(!!c); this.vm.jolt(c ? 1.8 : 1.0);
    this.stop = c ? 0.15 : 0.075;                                        // time catches on the blow
    this.impact(p, c ? 2.0 : 1.1, elType ? ELCOL[elType] : STEEL, along, c ? 0.75 : 0.42);
    this.slash(dir, c ? 1.35 : 1, elType ? ELCOL[elType] : null); this.hitV = c ? 1.5 : 1;
    const k = dir === 'J' ? [0, -0.012, -0.014] : dir === 'L' ? [0, 0.012, 0.014] : dir === 'I' ? [-0.012, 0, 0] : [0.016, 0, 0]; this.punch(k[0] * (c ? 2 : 1), k[1] * (c ? 2 : 1), k[2] * (c ? 2 : 1), c ? -3.2 : -1.3);
    pl.wrath = Math.min(1, pl.wrath + 0.05);
    bus.emit('hit', { amount, elem: elType, combo: c ? { id: c.id, name: c.name, mult: c.mult } : null });
    if (beaten) this.beaten(dir);
  }
  /** The mark a landed cut leaves: a bright streak across the foe in the swing's direction, and the cut glowing for a moment after. */
  slash(dir, k = 1, col = null) {
    const W = this.warden, rot = ROT[dir] + (Math.random() - 0.5) * 0.5, size = 1.5 * k * (W.S / 1.28), at = () => this.woundPoint(), c = col || [9, 8.2, 6.4];
    this.sparks.flash(at(), 'slash', c, { size, grow: 1.22, life: 0.2 * (0.8 + 0.2 * k), rot, follow: at, hold: 0.35 });
    this.sparks.flash(at(), 'scar', col ? [col[0] * 0.8, col[1] * 0.8, col[2] * 0.8] : [9, 3.4, 0.9], { size: size * 0.96, grow: 1.0, life: 0.75, rot, follow: at, alpha: 0.8 });
  }
  beaten(dir) { this.finish = { t: 0, count: 0, dir }; this.slowT = 0.6; this.slowK = 0.3; this.pl.casting = null; this.flashV = 0.5; }

  /** A blow of the warden's has arrived. If nothing has met it yet, it is held for a few frames before it counts. */
  settle(res) {
    const o = this.decide(res);
    if (o) this.apply(res, o); else this.pending = { res, t: LATE };
  }
  /** How the pilgrim stands against a blow at this instant: 'parry' | 'dodge' | 'block' | 'step' (it went by) | 'far', or null (it would land). */
  decide(res) {
    const pl = this.pl, player = this.ctx.player, b = res.blow, sw = pl.swing;
    if (!res.hit) return res.near || res.reason !== 'range' ? 'step' : 'far';
    if (res.timeout === undefined) { const pb = game.perk('busy'); res.timeout = !!pb && Math.random() < pb.chance; if (res.timeout) this.say('timeout'); }      // (asked once of each blow)
    if (res.timeout) return 'dodge';
    if (pl.invuln > 0) return 'dodge';
    if (sw && pl.stun <= 0 && b.parry && b.parry.includes(sw.dir) && sw.t <= this.guardWin(sw.hasty)) return 'parry';
    if (player.evading) return 'dodge';
    if (pl.blocking && pl.blockT > 0.03 && b.block && !pl.shieldBroken && this.facingFoe(1.2)) return 'block';
    if (res.first && b.block && !pl.shieldBroken && pl.stun <= 0 && game.perk('wheelchair')) { if (!res.wheeled) { res.wheeled = true; this.say('wheel'); } return 'block'; }      // the first blow of a pattern is blocked for whoever sits in the wheelchair
    if (this.builds.dodgeInstead(res)) return 'dodge';
    return null;
  }
  /** What becomes of a blow that was met (or not): the clash, the price, and what it does to the foe's hidden measure. */
  apply(res, outcome, late = false) {
    const W = this.warden, E = this.E, pl = this.pl, player = this.ctx.player, b = res.blow, PO = RULES.poise, need = PO.need(W.phase, W.rank) * (E.poise ?? 1); let gain = 0;
    const whip = b.from === 'left' ? [-0.02, -0.07, -0.05] : b.from === 'right' ? [-0.02, 0.07, 0.05] : b.from === 'up' ? [-0.09, 0, 0] : b.from === 'down' ? [0.03, -0.04, -0.03] : [0.05, 0, 0];
    const pan = b.from === 'left' ? -0.5 : b.from === 'right' ? 0.5 : 0;
    // a blow that comes down on the paving does so unless it was turned aside or caught; a bell's ring goes out whatever is done about it
    if (res.slam && (res.slam.kind === 'toll' || (outcome !== 'parry' && outcome !== 'block'))) this.onWarden('slam', res.slam);
    if (outcome === 'parry') {
      const sw = pl.swing, pRd = game.perk('reader'), pMem = game.perk('memorised'), kMem = pMem ? Math.min(pMem.max, pMem.per * game.wins(this.key)) : 0, hasty = !!sw && sw.hasty && !game.perk('calm'), great = !late && !!sw && !hasty && sw.dir === b.parry[0] && sw.t >= GREAT[0] && sw.t <= GREAT[1] * (1 + (pRd ? pRd.more : 0)) * (1 + kMem) * (1 + this.builds.greatMore(res)); gain = great ? PO.great : hasty ? PO.hasty : PO.parry;
      const pLock = great ? game.perk('hardlock') : null; this._lock = pLock; if (pLock) gain *= 1 + pLock.gain;                     // (a shield that holds what it has caught)
      this.streak = (this.streak || 0) + 1; { const pSI = game.perk('skillissue'), pSun = game.perk('sun'); if (pSI) gain *= 1 + pSI.gain; if (great && pSun) pl.hp = Math.min(game.maxHealth, pl.hp + game.maxHealth * pSun.heal); }
      this.stats.parries++; if (great) this.stats.great++; gain = this.builds.onParry(res, great, gain);
      if (great) { let p; const ans = [], bd = W.damage * res.power * this.foeK(); if ((p = game.perk('unstained'))) gain = Math.max(gain, need - W.poise + 0.01);
        if ((p = game.perk('storm'))) { const m = p.mult; ans.push(() => this.magicHit(Math.round(bd * m), 'shock', 'storm')); } if ((p = game.perk('fork'))) { const m = p.mult, v = p.vuln; ans.push(() => { this.builds.addVuln(v); this.magicHit(Math.round(bd * m), 'light', 'fork'); }); }
        if ((p = game.perk('seafire'))) { const m = Math.min(p.max, p.mult + p.per * (this.seaN || 0)); this.seaN = (this.seaN || 0) + 1; ans.push(() => this.magicHit(Math.round(bd * m), 'ice', 'seafire')); }      // (more for every perfect parry in a row)
        if (ans.length) this.after2s = { t: 0.08, fn: () => { for (const f of ans) f(); } }; }      // (a perfect parry: the unstained blade breaks the guard outright; the storm answers it, and the sea-fire)
      const breaks = W.poise + gain >= need, c = this.clashPoint();
      this.vm.clash(b.from); pl.swing = null; pl.queue = null; pl.lock = 0;                // the arm is free at once: the answer may follow the parry
      this.sfx.parry(great, Math.min(1, (W.poise + gain) / need), pan);
      this.impact(c, great ? 2.4 : 1.7, [11, 8.5, 4], [0, 0.7, 0]); this.sparks.flash(c, 'glint', WHITE, { size: (great ? 1.1 : 0.8) * this.near(c), grow: 1.3, life: 0.15 });
      this.stop = great ? 0.16 : 0.11; this.slowT = great ? 0.42 : 0.26; this.slowK = great ? 0.28 : 0.45; this.flashV = great ? 0.55 : 0.34; if (great && this.ctx.post) this.ctx.post.punch = 1;
      this.punch(whip[0] * 0.3, whip[1] * 0.25, whip[2] * 0.3, -3.5);
      pl.wrath = Math.min(1, pl.wrath + (great ? 0.2 : 0.14)); bus.emit('parry', { grade: great ? 'great' : 'good', late, breaks });
    } else if (outcome === 'dodge') {
      gain = this.builds.onDodge(res, true, PO.dodge, need); this.stats.dodges++; bus.emit('evade', { step: false }); this.rollBuff = !!game.perk('roll'); { const pK = game.perk('kiting'); if (pK) W.extraWait = Math.min(1.5, (W.extraWait || 0) + pK.delay); } pl.wrath = Math.min(1, pl.wrath + 0.1); this.slowT = 0.22; this.slowK = 0.5; this.punch(0, whip[1] * -0.2, whip[2] * -0.4, 2); bus.emit('dodge', { perfect: true });
    } else if (outcome === 'block') {
      gain = PO.block; this.stats.blocks++;
      const el = E.elem(W.rank), base = W.damage * res.power * this.foeK(), elemPart = el ? base * el.share : 0;
      const pRi = game.perk('right'), free = !!pRi && !!this.rightReady; if (free) { this.rightReady = false; this.say('right'); const n = Math.max(1, Math.round(base * pRi.back)); this.builds.later(0.06, () => this.magicHit(n, null, 'righthit')); }
      const pAbs = game.perk('absolute'), pUny = game.perk('unyield'), pBel = game.perk('bellwall'), pEv = game.perk('evernight');
      const cost = free ? 0 : Math.max(pAbs ? 0 : 1, Math.round(E.shieldDamage(W.rank, res.power) * (pAbs ? 0.5 : 1))); const spent = pl.shield <= 0; pl.shield = Math.max(0, pl.shield - cost);
      const broke = pl.shield <= 0 && !pUny; if (broke) pl.shieldBroken = true;                           // (a shield that never shatters: spent, it still stops a blow — not all of it)
      if (pBel) pl.shield = Math.min(game.shieldPoints, pl.shield + pBel.refund); if (pEv) gain *= pEv.k; gain = this.builds.onBlock(res, gain, base);
      { const pGh = game.perk('gaolhelm'), pGd = game.perk('gaoldoor'); if (pGh) pl.shield = Math.min(game.shieldPoints, pl.shield + pGh.refund); if (pGd) W.extraWait = Math.min(1.5, (W.extraWait || 0) + pGd.delay); }
      { const pT = game.perk('tear'); if (pT && !broke) pl.hp = Math.min(game.maxHealth, pl.hp + game.maxHealth * pT.heal); }
      { const pNo = game.perk('noon'); if (pNo && !broke && !W.surging) { const n = Math.max(1, Math.round(base * pNo.share)); this.sparks.flash(this.vm.midW, 'burst', [11, 10, 7], { size: 0.7, grow: 3, life: 0.2 }); this.sparks.flash(this.vm.midW, 'ring', [11, 10, 7], { size: 0.3, grow: 7, life: 0.35, alpha: 0.6 }); this.builds.later(0.05, () => this.magicHit(n, 'light', 'noonhit')); } }      // (a counter like any other: 易伤 counts, and it can finish the foe)
      if (pUny && spent) this.hurt(Math.max(1, Math.round(base * pUny.through)), null, true, false, whip);
      { const pC = game.perk('corona'); if (pC && !broke && !W.surging) { const per = Math.max(1, Math.round(base * pC.share)); this.burn = { t: pC.secs, next: (this.burn && this.burn.next) || 1, per: Math.max(this.burn ? this.burn.per : 1, per) }; this.sparks.flash(this.vm.midW, 'burst', [10, 9, 6], { size: 0.5, grow: 2.6, life: 0.18 }); this.sparks.flash(this.vm.midW, 'ring', [10, 9, 6], { size: 0.25, grow: 5, life: 0.3, alpha: 0.5 }); } }      // fire breaks from the shield's face, and the foe burns
      const shut = game.perk('absolute') || this.elemShut(el), through = el && game.wardElem !== el.type && !shut ? Math.round(elemPart) : 0;
      if (broke) this.sfx.shieldBreak(); else this.sfx.block(res.power > 1.15, pan); this.vm.jolt(2.2);
      if (!pBel && !this.builds.noKnock()) player.kick.set(Math.sin(player.yaw) * 2.6, 0, Math.cos(player.yaw) * 2.6);      // (a door from the belfry does not give)
      this.impact(this.vm.midW, broke ? 2 : 1.3, [8, 6.5, 3.6], [0, 0.4, 0], broke ? 1.5 : 1.05); this.stop = 0.07; this.punch(whip[0] * 0.5 - 0.02, whip[1] * 0.3, whip[2] * 0.5, 2.5); this.vig = Math.max(this.vig, 0.5);
      pl.wrath = Math.min(1, pl.wrath + 0.07); bus.emit('block', { cost, broken: broke });
      if (through > 0) this.hurt(through, el.type, true, false, whip);
    } else if (outcome === 'step') {
      outcome = 'dodge'; gain = this.builds.onDodge(res, false, PO.step, need); this.stats.dodges++; bus.emit('evade', { step: true }); this.rollBuff = !!game.perk('roll'); { const pK = game.perk('kiting'); if (pK) W.extraWait = Math.min(1.5, (W.extraWait || 0) + pK.delay); } pl.wrath = Math.min(1, pl.wrath + 0.07); this.punch(0, whip[1] * -0.15, whip[2] * -0.3, 1.2); bus.emit('dodge', { perfect: false, how: res.reason });
      // the missed blade bites the ground
      if (b.from === 'up') { const t = W.blade.tip; this.sparks.burst([t[0], this.groundY(t[0], t[2], t[1]) + 0.05, t[2]], [0, 0.8, 0], 16, [1.2, 1.0, 0.8], { speed: 2.4, spread: 1, life: 0.6, size: 1.6, gravity: 5 }); this.shake = Math.max(this.shake, 0.7); this.sfx.thud(); }
    } else if (outcome === 'hit') {
      const el = E.elem(W.rank), dk = this.elemShut(el), base = this.builds.blowIn(b, W.damage * res.power * this.foeK() * (dk ? 1 - el.share : 1));
      if (this.hurt(Math.round(base), el && !dk ? el.type : null, false, pl.blocking && !b.block, whip, b.shove) === 'spared') outcome = 'dodge';
    }
    W.mark(outcome); if (res.last) this.stats.strings++;
    if (outcome === 'hit') { W.poise = Math.max(0, W.poise + PO.hurt); return; }
    if (!(gain > 0) || pl.hp <= 0) return;
    { const pU = game.perk('undertow'); if (pU && (outcome === 'dodge' || outcome === 'parry')) gain *= 1 + pU.k; }      // (the admiral's hanger: what is let go by, or turned, drags the foe after it)
    // every blow met fills the foe's hidden measure. When it is full its guard gives way: at once if a parry did it, as the
    // missed blow drags it past if a dodge did, as its blade springs off the shield if a block did
    W.poise += gain; const B = RULES.breaks;
    if (W.poise >= need) {
      const kB = this.breakK(), kR = outcome === 'dodge' && game.perk('raven') ? game.perk('raven').k : 1;      // (a blade that makes a broken guard stay broken longer; a helm that makes the most of a dodge)
      if (outcome === 'parry') this.parryBrokeAt = this.since;
      if (outcome === 'parry') { const dur = (B.parry + (this._lock ? this._lock.hold : 0)) * kB; this.pendingBreak = { kind: 'parry', marks: 3, dur }; W.breakGuard('broken', dur); this.slowT = 0.3; this.slowK = 0.35; if (this._lock) { const q = this.clashPoint(); this.sparks.flash(q, 'ring', WHITE, { size: 0.5 * this.near(q), grow: 6, life: 0.4, alpha: 0.5 }); } }      // a breath of slowness for everything — after it, only the foe stays slow (its own clock, in foe.js)
      else if (outcome === 'dodge') { this.pendingBreak = { kind: 'dodge', marks: 2, dur: B.dodge * kB * kR }; W.breakGuard('open', B.dodge * kB * kR, 0.22, 0.5); }      // the missed blow drags it a half-pace on
      else { this.pendingBreak = { kind: 'block', marks: 1, dur: B.block * kB }; W.breakGuard('open', B.block * kB, 0.06); }
      this.onBreakPerks();
    } else if (outcome === 'parry') W.recoil(); else if (outcome === 'block') W.bounce();
  }
  hurt(amount, elem, blocked, guardBroken = false, whip = [0.05, 0, 0], shove = 5.2) {
    const pl = this.pl, player = this.ctx.player, w = this.warden.pos;
    { const G = (id) => game.perk(id); let p;
      if (!blocked && amount > 0) {
        if (G('first') && !this.firstUsed) { this.firstUsed = true; return this._spared('first'); }                                  // the first blow of the fight that should have landed
        if ((p = G('save')) && !this.saveUsed && pl.hp - amount < game.maxHealth * p.below) { this.saveUsed = true; return this._spared('save'); }      // the one that would have taken half of everything
      }
      amount = this.builds.hurtIn(amount, blocked);
      if ((p = G('ekarmor'))) { amount *= 1 - p.cut; if (!blocked && amount > 0 && this.warden.alive && !this.warden.surging) this.builds.addVuln(p.vuln); }
      if ((p = G('gaolhelm'))) amount *= 1 - p.cut; if ((p = G('firstarmor'))) amount *= 1 - p.cut; if ((p = G('greatcoat'))) amount *= 1 - p.cut;
      if ((p = G('drake'))) amount *= 1 - p.cut; if ((p = G('glass'))) amount *= 1 + p.in; if ((p = G('align'))) amount *= 1 - p.in;
      if ((p = G('duskward')) && this.moodName() === 'dusk') amount *= 1 - p.cut; if ((p = G('endgame'))) amount *= 1 - p.in;
      if ((p = G('drakescale'))) { if (blocked && elem) amount = 0; amount *= 1 - p.cut; }
      if ((p = G('afk')) && (this.stillT || 0) >= p.secs) amount *= 1 - p.cut;
      amount = Math.max(0, Math.round(amount)); this.streak = 0; if (!blocked) this.rightReady = true; }      // (struck — not the element leaking through a shield)
    { const pM = game.perk('meek'), pA = game.perk('alive');
      if (pM) { if (this.meekT > 0) amount = Math.max(1, Math.round(amount * (1 - pM.cut))); this.meekT = pM.secs; }                 // having been struck, it is struck less hard for a while
      if (pA && !this.aliveUsed && amount >= pl.hp && pl.hp > 0) { this.aliveUsed = true; amount = Math.max(0, pl.hp - 1); pl.invuln = Math.max(pl.invuln, pA.grace ?? 1.2); this.flashV = Math.max(this.flashV, 0.6); this.say('alive'); }
      { const p9 = game.perk('ninelives'); if (p9 && amount >= pl.hp && pl.hp > 0 && (game.p.lives || 0) < p9.n) { game.p.lives = (game.p.lives || 0) + 1; game.save(); amount = Math.max(0, pl.hp - 9); pl.invuln = Math.max(pl.invuln, 0.8); this.flashV = Math.max(this.flashV, 0.5); this.say('lives'); } }
      if (amount >= pl.hp && pl.hp > 0 && (this.builds.firstCrown() || this.builds.ankh() || this.builds.lastStand())) amount = 0; }      // nine times a run, it lands on its feet      // once a fight: the blow that would have ended it does not
    this.sinceHurt = 0; pl.hp = Math.max(0, pl.hp - amount); this.stats.hurts++; if (!blocked && amount > 0) this.seaN = 0; this.builds.onHurt(amount, blocked);
    { const p2 = game.perk('phase2'); if (p2 && !this.phase2On && pl.hp > 0 && pl.hp < game.maxHealth * p2.below) { this.phase2On = true; this.say('phase2'); this.flashV = Math.max(this.flashV, 0.5); } }      // its second phase
    if (!blocked) {
      const hyper = !!game.perk('hyper'); if (!hyper) { pl.stun = 0.42; pl.swing = null; pl.queue = null; } this.vm.hurt(); const dx = player.pos.x - w[0], dz = player.pos.z - w[2], l = Math.hypot(dx, dz) || 1; if (!hyper) player.kick.set(dx / l * shove, 0, dz / l * shove);      // (hyper armour: struck, and the swing goes on)
      this.sfx.hurt(); this.shake = Math.max(this.shake, 1.6); this.stop = 0.09; this.punch(whip[0] * 1.3, whip[1] * 1.5, whip[2] * 1.6, 5.5); this.vig = 1.2; this.hurtV = 1;
      this.sparks.burst(this.vm.midW, [0, 0.3, 0], 14, [6, 1.6, 1.0], { speed: 3, life: 0.35 });
    }
    if (blocked) this.hurtV = Math.max(this.hurtV, 0.55);
    if (pl.casting) { pl.casting = null; pl.magic = Math.max(0, pl.magic - 0.25); this.vm.lower(false); this.sfx.fizzle(); bus.emit('fizzle', {}); }
    pl.wrath = Math.min(1, pl.wrath + 0.1); bus.emit('hurt', { amount, elem, blocked, guardBroken });
    if (pl.hp <= 0) this.defeat();
  }

  // ── wrath and magic
  /**
   * The strike of wrath (Q, when its measure is full): one heavy blow that no guard stops. The pilgrim is carried to the
   * foe, nothing can touch them while it falls, and where it lands the guard is broken outright and a wound dealt with it.
   */
  wrath() {
    const pl = this.pl, W = this.warden; if (this.mode !== 'duel' || pl.wrathing || pl.casting) return;
    const refuse = () => { if (this.sfx.deny) this.sfx.deny(); bus.emit('deny', { what: 'wrath', fill: pl.wrath }); };
    if (pl.wrath < this.wrathNeed() || pl.stun > 0) return refuse();
    if (!W.engaged || W.state === 'rising' || W.state === 'doomed' || W.surging) return refuse();
    const player = this.ctx.player, dx = W.pos[0] - player.pos.x, dz = W.pos[2] - player.pos.z, l = Math.hypot(dx, dz) || 1; if (l > 9) return refuse();
    pl.wrath = 0; pl.wrathing = { t: 0, landed: false }; pl.swing = null; pl.queue = null; pl.lock = 0; pl.invuln = 0.8; this.pending = null; this.stats.wrath++;
    this.vm.wrath(); if (this.sfx.wrath) this.sfx.wrath();
    const gap = Math.max(0, l - 2.5); if (gap > 0.05) player.kick.set(dx / l * Math.min(15, gap * 7), 0, dz / l * Math.min(15, gap * 7));     // carried in to arm's length
    this.punch(0.03, 0, 0, 3); this.slowT = 0.22; this.slowK = 0.6; bus.emit('super', {});
  }
  /** The strike of wrath comes down. */
  wrathLand() {
    const W = this.warden, pl = this.pl; if (!W.alive || this.distTo() > 2.55 + W.reachBody + 1.0) { pl.wrath = 0.5; this._wr0 = 0.5; bus.emit('deny', { what: 'wrath', fill: 0.5 }); return; }   // it fell on air: half the measure is kept
    const el = game.strikeElem, E = this.E; let elem = 0, elType = null; if (el && (!E.immune.includes(el.type) || this.builds.pierce())) { elem = Math.round(el.power * this.builds.elemK()); elType = el.type; const ae = E.elem(W.rank); if (ae && ELEMENTS[el.type].foe === ae.type) elem = Math.round(elem * ((game.perk('superfx') || {}).mult || this.builds.advantage())); }
    const pCh = game.perk('cheese'), pFr = game.perk('firstring'), amount = Math.round((game.attack + elem + this.builds.takeStore(false) * ((game.perk('excalibur') || {}).store || 1)) * RULES.wrathHit * (pCh ? pCh.mult : 1) * (pFr ? pFr.mult : 1) * this.builds.wrathK() * this.builds.vulnK()), p = this.woundPoint();
    { const pS = game.perk('star'); if (pS) this.starT = pS.secs; }
    if (!W.vulnerable) { const dur = RULES.breaks.wrath * this.breakK(); this.pendingBreak = { kind: 'wrath', marks: 4, dur }; W.shatter(dur); this.after2s = { t: 0.12, fn: () => this.onBreakPerks() }; } else W.openFor = Math.max(W.openFor - W.t, RULES.breaks.wrath * 0.7 * this.breakK()) + W.t;
    let amt = amount; if (game.perk('refuse') && !this.refused && amt >= W.hp && W.hp > 1 && W.state !== 'doomed') { this.refused = true; amt = W.hp - 1; this.say('refuse'); }      // (the polite blade declines here too)
    const beaten = W.state === 'doomed' ? false : W.wound(amt, 'K', true);
    if (this.sfx.wrathStrike) this.sfx.wrathStrike(); else this.sfx.hit(true);
    this.vm.jolt(2.6); this.stop = 0.2; this.slowT = 0.6; this.slowK = 0.25; this.flashV = 0.75; this.hitV = 1.6; if (this.ctx.post) this.ctx.post.punch = 1;
    this.impact(p, 3.0, elType ? ELCOL[elType] : [11, 7, 2], [0, -0.4, 0], 1.25); this.slash('K', 1.7, elType ? ELCOL[elType] : [11, 8, 3]); this.sparks.flash(p, 'ring', [10, 7, 3], { size: 0.35 * this.near(p), grow: 3.6, life: 0.32, alpha: 0.6 });
    this.punch(0.05, 0, 0, -6); this.combo = { keys: '', last: null, t: 0 };
    bus.emit('hit', { amount, elem: elType, combo: { id: 'wrath', name: '怒击', mult: RULES.wrathHit } });
    if (beaten) this.beaten('K'); else this.builds.onWrath(amt);
  }
  openSpell() {
    const pl = this.pl; if (this.mode !== 'duel') return;
    if (pl.casting) { pl.casting = null; this.vm.lower(false); return; }
    if (pl.magic < 1 || pl.stun > 0 || !game.spells.length) { if (pl.magic < 1) bus.emit('fizzle', { why: 'empty' }); return; }
    pl.casting = { strokes: '', spells: game.spells.map(([id, level]) => ({ id, level, ...SPELLS[id] })) }; pl.swing = null; this.vm.lower(true);
  }
  stroke(dir) {
    const pl = this.pl, c = pl.casting; c.strokes += dir; this.sfx.stroke(c.strokes.length);
    const hit = c.spells.find((s) => s.rune === c.strokes);      // (in its own order only: ↑→↓ and ↓→↑ are two different spells)
    if (hit) return this.cast(hit);
    if (!c.spells.some((s) => s.rune.startsWith(c.strokes))) { pl.casting = null; pl.magic = Math.max(0, pl.magic - 0.25); this.vm.lower(false); this.sfx.fizzle(); bus.emit('fizzle', { why: 'rune' }); }
  }
  cast(sp) {
    const pl = this.pl, W = this.warden, M = game.magic; pl.casting = null; pl.magic = 0; this.stats.spells++; this.vm.lower(false); this.builds.onCast(sp);
    const kSp = this.spellPowerK(sp.elem);      // (a ring that words the spell well, a ring that doubles it, a ring of the sun, and the spell power gear adds)
    if (sp.kind === 'heal') { const n = Math.round(RULES.healPower(M, sp.level) * kSp); pl.hp = Math.min(game.maxHealth, pl.hp + n); this.sfx.cast('heal'); this.flashV = 0.25; bus.emit('cast', { spell: sp.id, name: sp.name, kind: 'heal', amount: n }); }
    else if (sp.kind === 'ward') { const n = RULES.wardPower(sp.level); pl.shield = Math.min(game.shieldPoints, pl.shield + n); pl.shieldBroken = false; this.sfx.cast('ward'); bus.emit('cast', { spell: sp.id, name: sp.name, kind: 'ward', amount: n }); }
    else {
      const immune = this.E.immune.includes(sp.elem) && !this.builds.pierce(), amount = immune ? M : Math.round(RULES.spellPower(M, sp.level) * kSp);      // (the graduation robe: no immunity stops it)
      this.sfx.cast('bolt'); bus.emit('cast', { spell: sp.id, name: sp.name, kind: 'bolt', elem: sp.elem, amount, immune });
      this.after = { t: 0.3, fn: () => {
        if (!W.alive || !W.engaged) return; const col = ELCOL[sp.elem] || [9, 6, 2], p = this.woundPoint();
        this.impact(p, 2.4, col, [0, 0.6, 0]); this.sparks.burst(p, [0, 0.6, 0], 60, col, { speed: 7.5, life: 0.7, size: 1.4, gravity: 3 }); this.sparks.flash(p, 'ring', col, { size: 0.3, grow: 3.6, life: 0.3, alpha: 0.6 }); this.stop = 0.1; this.flashV = 0.4; this.punch(0, 0, 0, -3);
        const doomed = W.state === 'doomed'; W.interrupt(); if (!doomed) { const n = Math.round(amount * this.builds.vulnK() * (immune ? 1 : this.builds.spellCrit())); W.hp = Math.max(0, W.hp - n); bus.emit('hit', { amount: n, elem: sp.elem, spell: true, combo: null }); if (W.hp <= 0) { W.wound(0, 'K'); this.beaten('K'); } }
      } };
    }
  }

  // ── beginnings and ends
  engage() {
    const pl = this.pl, player = this.ctx.player; this.mode = 'duel'; hud.mode = 'duel'; player.dashOn = true; this.lock = true; this.stats = this._freshStats(); this.sfx.weapon = this.E.weapon || 'sword';
    const hint = typeof document !== 'undefined' && document.getElementById('hint'); if (hint) hint.classList.remove('show');   // the walking hint gives way to the duel's own legend
    // the shield is whole for every fight; life, wrath and magic are what the pilgrim brings to it
    pl.shield = game.shieldPoints; pl.shieldBroken = false; this.entry = { hp: pl.hp, magic: pl.magic, wrath: pl.wrath }; { const pH = game.perk('ahead'); if (pH) pl.wrath = Math.max(pl.wrath, pH.wrath); } { const pG = game.perk('goat'), pCr = game.perk('crown'); if (pG || pCr) pl.wrath = 1; if (pCr) pl.hp = game.maxHealth; }
    if (this.warden) { this.warden.chill = 0; this.warden.extraWait = 0; } this.venom = null; this.sixN = 0; this.hitsN = 0; this.refused = false; this.phase2On = false; this.starT = 0; this.parryBrokeAt = null; this.holyT = 0; this.coralT = 0; this.after2s = null;
    this.aliveUsed = false; this.tollN = 0; this.seaN = 0; this.bellN = 0; this.burn = null; this.meekT = 0; this.sinceHurt = 9; this.nineUsed = false; this.jailUsed = false; this.firstUsed = false; this.saveUsed = false; this.nerfN = 0; this.streak = 0; this.openN = 0; this.sinceHit = 9; this.clipGold = 0; this.rightReady = false; this.rollBuff = false; this.lagQ = []; pl.lock = 0; pl.invuln = 0; pl.wrathing = null; pl.swing = null; pl.queue = null; this.pending = null; pl.casting = null; this.finish = null; this.vm.show(true);
    this.builds.reset(); this.builds.onEngage(); this._wr0 = pl.wrath;      // (wrath set at the start of a fight is not a gain to speed up)
    bus.emit('engage', { enemy: this.key, name: this.E.name, sub: this.E.sub, level: this.E.level(this.warden.rank), rank: this.warden.rank });
    if (game.first('tip-duel')) this.toast(t('b.howToParry'));
  }
  disengage() { const player = this.ctx.player; this.mode = 'explore'; hud.mode = 'explore'; player.dashOn = false; player.lock = null; player.slow = 1; this.pl.casting = null; this.vm.block(false); this.vm.lower(false); this._refit(); bus.emit('disengage', {}); }
  victory() {
    const W = this.warden, E = this.E, s = this.stats, pToil = game.perk('toil'), pGr = game.perk('grind'), pNo = s.hurts === 0 ? game.perk('nohit') : null, pGG = game.perk('ggez'),
      kx = (1 + (pToil ? pToil.xp : 0)) * (1 + (pGr ? pGr.xp : 0)) * (1 + (pNo ? pNo.bonus : 0)), kg = (1 + (pToil ? pToil.gold : 0)) * (1 + (pNo ? pNo.bonus : 0)) * (pGG && s.t < pGG.secs ? 2 : 1) * (1 + ((game.perk('fashion') || {}).gold || 0)) * (1 + ((game.perk('pressf') || {}).gold || 0)),
      kx2 = (1 + ((game.perk('fashion') || {}).xp || 0)) * (1 + ((game.perk('pressf') || {}).xp || 0)),
      base = Math.round(E.xp(W.rank) * kx * kx2 * this.builds.xpK() / 10) * 10, bonuses = [], add = (label, f) => { if (f > 0) bonuses.push({ label, xp: Math.round(base * f / 10) * 10 }); };
    add(t('bonus.parries', { n: s.parries }), Math.min(8, s.parries) * 0.03); add(t('bonus.untouched'), s.hurts === 0 ? 0.25 : 0); add(t('bonus.swift'), s.t < 80 + W.rank * 15 ? 0.15 : 0);
    add(t('bonus.shield'), !this.pl.shieldBroken && game.shieldPoints > 0 ? 0.1 * (this.pl.shield / game.shieldPoints) : 0); add(t('bonus.finish', { n: s.finish }), s.finish * 0.03);
    add(s.best ? L.combo(s.best) : '', s.best ? (s.best.mult - 1.5) * 0.06 : 0); add(t('bonus.wrath'), s.wrath ? 0.05 : 0); add(t('bonus.spell'), s.spells ? 0.05 : 0);
    const bag = Math.round(E.gold(W.rank) * (0.2 + Math.random() * 0.5) / 10) * 10, tally = game.reward({ xp: base, gold: Math.round((E.gold(W.rank) + bag) * kg * this.builds.goldK() / 10) * 10 + Math.round(this.clipGold || 0), bonuses, enemy: this.key }); this.clipGold = 0;
    game.beat(this.key); if (this.cur.def.last) this.endRun = 'won'; this.builds.afterVictory();
    { const rw = this.cur.def.reward; if (rw) { const got = rw.filter((id) => ITEM[id] && game.grant(id)); this.gearPending = got; tally.gear = got; } }      // a hidden foe gives up what it wore (once)
    { const pGa = game.perk('gacha'); if (pGa) {                                                     // a charm that gives, now and then, and surely in the end
        game.p.gachaN = (game.p.gachaN || 0) + 1; const pool = ITEMS.filter((i) => !i.secret && !game.owned(i.id) && i.price > 0);
        if (pool.length && (Math.random() < pGa.chance || game.p.gachaN >= pGa.pity)) { const it = pool[Math.floor(Math.random() * pool.length)]; game.p.gachaN = 0; game.grant(it.id); this.say('gacha'); this.toast(L.item(it).name, t('toast.gacha')); }
        game.save(); } }
    this.finish = null;                                                  // this fight is over: the next foe along the road may become the one the pilgrim faces
    tally.bag = bag; tally.time = s.t;
    this.mode = 'result'; hud.mode = 'result'; this.ctx.player.enabled = false; this.ctx.player.keys.clear(); this.ctx.player.lock = null; if (document.exitPointerLock) document.exitPointerLock();
    bus.emit('victory', { tally, enemy: { id: this.key, name: E.name, sub: E.sub, rank: W.rank, level: E.level(W.rank) } });
  }
  defeat() {
    const player = this.ctx.player; if (this.cur.def.last) this.endRun = 'fell'; this.mode = 'dead'; hud.mode = 'dead'; player.enabled = false; player.keys.clear(); player.lock = null; player.dashOn = false; this.vm.lower(true); this.warden.stand_down(); game.died();
    this.sfx.fall(); this.slowT = 0.8; this.slowK = 0.3; if (document.exitPointerLock) document.exitPointerLock(); bus.emit('defeat', { enemy: { id: this.key, name: this.E.name, rank: this.warden.rank }, last: !!this.cur.def.last, blood: game.blood });
    const cam = this.ctx.camera; this.fall = { t: 0, y: cam.position.y, rx: cam.rotation.x, ry: cam.rotation.y };   // the pilgrim goes down
  }
  onContinue(d) {
    const player = this.ctx.player, s = this.ctx.state;
    if (this.mode === 'result' && (!d || d.from !== 'defeat')) { this.mode = 'explore'; hud.mode = 'explore'; player.enabled = s.started; player.dashOn = false; this._refit(); if (this.endRun) this.newBlood();
      if (this.gearPending && this.gearPending.length) { const g = this.gearPending; this.gearPending = null; g.forEach((id, i) => setTimeout(() => this.toast(L.item(ITEM[id]).name, t('toast.bossGear')), 300 + i * 900)); } }
    else if (this.mode === 'dead') {
      // set down again a little way back along the road (the foe has gone back to its post) — unless that was the end of the run
      const r = this.cur.def.rest || this.ctx.world.info.spawn; this.mode = 'explore'; hud.mode = 'explore'; player.enabled = s.started; this.vm.lower(false); this.vm.block(false); this.pl.stun = 0; this.fall = null;
      if (this.endRun) this.newBlood(); else if (d && d.restart) this.restartRun();
      else { const en = this.entry || {}, pl = this.pl; pl.hp = Math.max(en.hp || 0, game.maxHealth * RULES.retryHealth); pl.magic = en.magic ?? 0.35; pl.wrath = en.wrath ?? 0; this._wr0 = pl.wrath;      // back to the fight with what was brought to it (never less than RULES.retryHealth of a life)
        player.place(r[0], r[1], r[2], (r[3] || 0) * Math.PI / 180, 0); this.prev = null; this._refit(); }
    }
  }
  /** The run is over — its last foe felled, or the pilgrim felled by it. The next begins at the headland: everything kept, every foe back at its post and a rank stronger. */
  newBlood() {
    const how = this.endRun; this.endRun = null; const n = game.nextBlood(), sp = this.ctx.world.info.spawn, player = this.ctx.player;
    this._restand(); this.cur = this.encs[0]; player.place(sp[0], sp[1], sp[2], (sp[3] || 0) * Math.PI / 180, (sp[4] || 0) * Math.PI / 180); this.prev = null; this._refit(true);
    this.veil = 4.2; bus.emit('blood', { n, how, years: 13 + Math.floor(Math.random() * 15) });      // years pass under a dark card (ui.js); the pilgrim stands still until it lifts
  }
  /** Walk this run again from the headland: every foe back at its post, at the same rank. */
  restartRun() {
    const sp = this.ctx.world.info.spawn, player = this.ctx.player; game.restartBlood(); this._restand(); this.cur = this.encs[0];
    player.place(sp[0], sp[1], sp[2], (sp[3] || 0) * Math.PI / 180, (sp[4] || 0) * Math.PI / 180); this.prev = null; this._refit(true); this.toast(t('b.life', { n: game.blood }), t('b.walkedAgain'));
  }
  /** The field of view the player has chosen (degrees): a fight widens it a little from there. */
  setFov(v) { this.fov0 = v; }
  /** From the pack's road leaf: walk this run again from the headland, or begin everything anew. */
  onRun(d) {
    if (!d || this.mode !== 'explore') return;
    if (d.what === 'unstuck') return this.unstuck();
    if (d.what === 'restart') return this.restartRun();
    if (d.what === 'reset') { game.reset(); const sp = this.ctx.world.info.spawn, player = this.ctx.player; this.cur = this.encs[0]; player.place(sp[0], sp[1], sp[2], (sp[3] || 0) * Math.PI / 180, (sp[4] || 0) * Math.PI / 180); this.prev = null; this.toast(t('b.saveErased'), t('b.life', { n: 1 })); }
  }
  /**
   * At the start of a visit: back where the pilgrim last stood in this run — if that place still holds them up (ground
   * under the feet, room for a body above); otherwise they stay at the headland. Returns whether they were moved.
   */
  resume() {
    const a = game.resumeAt; if (!a || this.mode !== 'explore') return false;
    const gy = this._standable(a[0], a[1], a[2]); if (gy == null) return false;
    this.ctx.player.place(a[0], gy, a[2], a[3] || 0, 0); this.prev = null; this.toast(t('b.resumed'), t('b.resumed.sub')); return true;
  }
  /** Ground under [x, y, z] within a step or two, with room to stand above it: the ground's height, or null. */
  _standable(x, y, z) {
    const R = this._ray, bvh = this.ctx.player.bvh; let gy = null;
    R.origin.set(x, y + 1.2, z); R.direction.set(0, -1, 0); const h = bvh.raycastFirst(R, THREE.DoubleSide);
    if (h && h.distance < 2.6) { gy = R.origin.y - h.distance; R.origin.set(x, gy + 0.2, z); R.direction.set(0, 1, 0); const up = bvh.raycastFirst(R, THREE.DoubleSide); if (up && up.distance < 1.7) gy = null; }
    R.direction.set(0, -1, 0); return gy;      // (the ray is shared with groundY: it is left pointing down)
  }
  /**
   * Esc → 脱困: put the pilgrim back on ground the road keeps for coming back to — the nearest of the resting places
   * before each foe (the same floor before others) — or, if none will do, the headland. Out of a fight only.
   */
  unstuck() {
    const player = this.ctx.player, P = player.pos; let best = null, bd = 1e9;
    for (const e of this.encs) { const r = e.def.rest; if (!r) continue; const d = Math.hypot(r[0] - P.x, r[2] - P.z) + Math.abs(r[1] - P.y) * 2.5; if (d < bd && this._standable(r[0], r[1], r[2]) != null) { bd = d; best = r; } }
    const r = best || this.ctx.world.info.spawn; player.place(r[0], r[1], r[2], (r[3] || 0) * Math.PI / 180, 0); this.prev = null; this.stuckT = 0;
    if (this.sfx.whoosh) this.sfx.whoosh(false); this.flashV = Math.max(this.flashV, 0.3); this.toast(t('b.unstuck'), t('b.unstuck.sub'));
  }
  /** E: open the chest the pilgrim stands before. (Felled foes stay down until the next run; there is nothing to wake.) */
  interact() { if (this.active && (this.mode === 'explore' || this.mode === 'duel')) this.treasure.interact(); }

  update(dt) {
    const { player, camera, state } = this.ctx, W = this.warden, pl = this.pl, E = this.E;
    if (typeof window !== 'undefined') { if (window.__freeze) { dt = window.__step || 0; window.__step = 0; } else if (window.__slow) dt *= window.__slow; }   // (for looking closely: tools/shot.js, tools/blow.js)
    // time: caught for an instant on a blow, slowed for a breath on a parry, then let go smoothly
    this.stop -= dt; this.slowT -= dt; const scale = this.stop > 0 ? 0.02 : this.slowT > 0 ? this.slowK + (1 - this.slowK) * Math.max(0, 1 - this.slowT / 0.14) * (this.slowT < 0.14 ? 1 : 0) : 1, pTh = game.perk('think'), sdt = dt * scale * (pTh && this.mode === 'duel' && W.threat && W.threat.released ? 1 - pTh.slow : 1);
    const P = (typeof window !== 'undefined' && window.__foeTarget) || [player.pos.x, player.pos.y, player.pos.z], gy = player.onGround ? P[1] : this.groundY(P[0], P[2], P[1]), dist = this.distTo();   // (__foeTarget: a fixed mark for the warden to fight while the camera looks on from elsewhere)
    this.vm.show(state.started && !player.fly && !state.tour && this.mode !== 'result');
    // the encounters of the run: the ones the pilgrim nears are brought into the world; the nearest one standing is the one this fight is about
    { let best = null, bd = 1e9;
      for (const e of this.encs) {
        const q = e.foe ? e.foe.pos : e.def.at; e.dist = Math.hypot(P[0] - q[0], P[2] - q[2]) + Math.abs(P[1] - (e.foe ? q[1] : e.def.at[1])) * 2.5;
        if (e.state === 'none' && e.dist < 80) this._spawn(e);
        if (e.state === 'ready') { const k = e.dist + (e.foe.alive ? 0 : 60); if (k < bd) { bd = k; best = e; } }
      }
      if (best && best !== this.cur && this.mode === 'explore' && !this.finish && !this.after2) this.cur = best; }
    // nobody passes a foe that still stands: each one bars a line across the road behind it
    if (this.prev && !player.fly && !state.tour) for (const e of this.encs) {
      const b = e.def.bar; if (!b || !e.foe || !e.foe.alive || Math.abs(P[1] - e.foe.home[1]) > 5) continue;
      const s0 = (this.prev[0] - b.p[0]) * b.n[0] + (this.prev[1] - b.p[1]) * b.n[1], s1 = (player.pos.x - b.p[0]) * b.n[0] + (player.pos.z - b.p[1]) * b.n[1], lat = (player.pos.x - b.p[0]) * b.n[1] - (player.pos.z - b.p[1]) * b.n[0];
      if (s0 >= 0 && s1 < 0 && Math.abs(lat) < b.w) {
        player.pos.x -= b.n[0] * (s1 - 0.01); player.pos.z -= b.n[1] * (s1 - 0.01); const vn = player.vel.x * b.n[0] + player.vel.z * b.n[1]; if (vn < 0) { player.vel.x -= b.n[0] * vn; player.vel.z -= b.n[1] * vn; }
        if (!this.told.bar || this.since - this.told.bar > 8) { this.told.bar = this.since; this.toast(t('b.bars', { name: L.foe(e.cfg).name }), t('b.bars.sub')); }
      }
    }
    if (this._want && state.started && !state.tour) { const id = this._want; this._want = null; this.goto(id).then((r) => { if (r !== id) this.toast(t('b.noSuch'), String(r)); }); }
    this.prev = [player.pos.x, player.pos.z]; this.since += dt;
    if (this.veil > 0) { this.veil -= dt; player.enabled = this.veil <= 0 && state.started && !state.menu; if (this.veil > 0) player.keys.clear(); }
    // meeting and parting
    if (state.started && !state.tour && !player.fly) {
      // (a foe does not come for someone who is already past the line it bars — but the line is only as wide as it is: in the
      //  lower court it lies across the foot of the stair, and the whole court beside it is still "before" it)
      const b = this.cur.def.bar, before = !b || (P[0] - b.p[0]) * b.n[0] + (P[2] - b.p[1]) * b.n[1] > -2.5 || Math.abs((P[0] - b.p[0]) * b.n[1] - (P[2] - b.p[1]) * b.n[0]) > b.w + 1.5, level = Math.abs(P[1] - W.pos[1]) < 4.5;
      if (this.mode === 'explore' && W.alive && W.state !== 'staged' && dist < (E.engage || 11) && before && level) { if (W.state === 'dormant') W.wake(); else if (W.state === 'return' || W.state === 'kneeling') W._guard(1, 0.4); this.engage(); }
      else if (this.mode === 'duel' && W.alive && (dist > Math.max(30, (E.engage || 11) + 16) || !level && dist > 14)) { W.stand_down(); this.disengage(); }
    }
    if (this.mode === 'duel') this.stats.t += dt;
    // where the pilgrim stands is kept now and then (on solid ground, out of a fight): the next visit begins there
    if (this.mode === 'explore' && state.started && !state.tour && !player.fly && player.onGround && !this.fall && !(this.veil > 0) && (this.keepAtT = (this.keepAtT || 0) + dt) > 2.5) { this.keepAtT = 0; const s = player.safe; game.keepAt([s.x, s.y, s.z, player.yaw]); }
    // pushing hard against something and not moving at all for a while: the way out is offered
    { const k = player.keys, pushing = this.mode === 'explore' && player.enabled && (k.has('KeyW') || k.has('KeyA') || k.has('KeyS') || k.has('KeyD')), mv = Math.hypot(player.pos.x - (this._sx ?? player.pos.x), player.pos.z - (this._sz ?? player.pos.z));
      this._sx = player.pos.x; this._sz = player.pos.z; this.stuckT = pushing && mv < 0.003 ? (this.stuckT || 0) + dt : 0;
      if (this.stuckT > 5 && (!this.told.stuck || this.since - this.told.stuck > 30)) { this.told.stuck = this.since; this.toast(t('b.stuck'), t('b.stuck.sub')); } }
    // the warden
    this.builds.update(dt, sdt);
    const res = W.update(sdt * this.builds.foeTime(), { pos: P, vel: [player.vel.x, player.vel.y, player.vel.z], h: Math.max(0, P[1] - gy) });
    if (res && this.mode === 'duel') this.settle(res);
    // the other foes within sight keep their posts (or lie where they fell)
    for (const e of this.encs) {
      const F = e.foe; if (!F) continue;
      { const vis = e === this.cur || (e.dist < 160 && Math.abs(P[1] - F.home[1]) < 9); if (F.shown !== vis) F.shown = vis; }      // (nor one on another floor: the dungeon's under the court)                // (far ones are not drawn at all)
      if (e !== this.cur && e.dist < 90) F.update(dt, { pos: P, vel: [0, 0, 0], h: 0 });
      if (F.alive) { e.blocker.x = F.pos[0]; e.blocker.z = F.pos[2]; e.blocker.y = F.pos[1] - 1; e.blocker.top = F.pos[1] + 3.2 * (F.S / 1.46); e.blocker.r = F.radius; } else e.blocker.r = -1;
      if (e !== this.cur) for (let i = 0; i < e.glowMats.length; i++) e.glowMats[i].uniforms.uEmit.value = e.glowBase[i] * (F.alive ? F.glow * 2.2 : 0);
    }
    // its blade leaves a streak while it cuts; the fire inside it shows its temper
    if (W.alive && W.trailOn) { const w = W.blade; if (!this._wt) { const c = (W.blow && W.blow.hand === 'L' && this.E.streakL) || this.E.streak || [2.6, 2.2, 1.6]; this.wtrail.mat.uniforms.uCol.value.fromArray(c); }      // (streakL: what the left hand swings leaves its own colour — the admiral's lantern, green)
      this.wtrail.push([w.base[0] + (w.tip[0] - w.base[0]) * 0.3, w.base[1] + (w.tip[1] - w.base[1]) * 0.3, w.base[2] + (w.tip[2] - w.base[2]) * 0.3], w.tip); this._wt = true; } else if (this._wt) { this.wtrail.cut(); this._wt = false; }
    this.wtrail.update(sdt);
    this.hitV = Math.max(0, this.hitV - (this.stop > 0 ? dt * 2 : dt * 9)); W.actor.set.uHit.value = this.hitV * this.hitV;     // struck: the whole figure flares, and holds while time is caught
    { const G = this.cur.glowMats, B = this.cur.glowBase; for (let i = 0; i < G.length; i++) G[i].uniforms.uEmit.value = B[i] * (W.alive ? W.glow * 2.2 : Math.max(0, 0.5 - (W.settled || 0) * 0.2)); }
    // the pilgrim's swing
    pl.stun -= dt; pl.lock -= sdt; pl.invuln -= dt; pl.sinceGuard += dt; this.sinceHurt = (this.sinceHurt ?? 9) + dt; if (this.meekT > 0) this.meekT -= dt;
    this.sinceHit = (this.sinceHit ?? 9) + dt;
    { const k = player.keys, moving = k.has('KeyW') || k.has('KeyA') || k.has('KeyS') || k.has('KeyD') || Math.hypot(player.vel.x, player.vel.z) > 0.5; this.stillT = moving || pl.swing ? 0 : (this.stillT || 0) + dt; }      // how long the pilgrim has stood still
    if (this.lagQ && this.lagQ.length) for (let i = this.lagQ.length - 1; i >= 0; i--) {                      // the part of a blow that was still on its way arrives
      const q = this.lagQ[i]; if ((q.t -= sdt) > 0) continue; this.lagQ.splice(i, 1);
      if (this.mode !== 'duel' || !W.alive || W.state === 'doomed') continue;
      const at = this.woundPoint(); this.sparks.burst(at, [0, 0.5, 0], 12, [3, 9, 5], { speed: 3.5, life: 0.35 }); this.say('lag'); this.sfx.hit(false); this.stop = Math.max(this.stop, 0.04);
      if (W.vulnerable) { const dead = W.wound(q.amount, 'K', false); bus.emit('hit', { amount: q.amount, elem: null, combo: null }); if (dead) this.beaten('K'); } else { W.chip(q.amount); bus.emit('scratch', { amount: q.amount }); }
    }
    { const kw = ((game.perk('cheese') || {}).gain || 0) + ((game.perk('ekhelm') || {}).k || 0) + this.builds.wrathFill(), d = pl.wrath - (this._wr0 ?? pl.wrath); if (kw && d > 0) pl.wrath = Math.min(1, pl.wrath + d * kw); this._wr0 = pl.wrath; }      // (whatever fills the measure of wrath fills it faster)
    { const pBf = game.perk('bonfire'), max = game.maxHealth;                                                 // out of a fight, standing still, the pilgrim mends
      if (pBf && this.mode === 'explore' && this.active && pl.hp < max && this.stillT >= pBf.secs) { pl.hp = Math.min(max, pl.hp + max * pBf.rate * dt); if (pl.hp >= max || (this.keepT = (this.keepT || 0) + dt) > 2) { this.keepT = 0; game.keepHp(pl.hp); } } }
    if (this.burn) {                                                    // the foe burns for a while after a blade that sets things alight has touched it
      const bn = this.burn; bn.t -= sdt; bn.next -= sdt;
      if (bn.next <= 0) { bn.next += 1; if (this.mode === 'duel' && W.alive && W.state !== 'doomed' && !W.surging) { const n = Math.max(1, Math.round(bn.per * this.builds.vulnK())); W.chip(n); const q = this.woundPoint(); this.sparks.burst(q, [0, 0.8, 0], 10, [11, 4.6, 1.3], { speed: 2.2, life: 0.6, size: 1.1, gravity: -1.5, kind: 'ember' }); bus.emit('scratch', { amount: n }); } }
      if (bn.t <= 0 || !W.alive) this.burn = null;
    }
    { const pS = game.perk('self'); if (pS && this.mode === 'duel' && W.engaged && pl.hp > 0 && pl.hp < game.maxHealth && Math.min(pl.idle, this.sinceHurt) >= pS.after) pl.hp = Math.min(game.maxHealth, pl.hp + game.maxHealth * pS.rate * dt); }      // left alone for a while, the pilgrim mends
    // a blow that found nothing in its way is held a few frames: an answer that comes in that time still tells
    if (this.pending) { const o = this.mode === 'duel' ? this.decide(this.pending.res) : 'far'; if (o) { const r = this.pending.res; this.pending = null; if (this.mode === 'duel') this.apply(r, o, true); } else if ((this.pending.t -= dt) <= 0) { const r = this.pending.res; this.pending = null; this.apply(r, 'hit'); } }
    if (pl.swing) {
      const sw = pl.swing; pl.idle = 0; sw.t += sdt; if (!sw.done && sw.t >= SWING_HIT) { sw.done = true; this.contact(sw); }
      if (pl.swing === sw && sw.t >= (sw.guard ? this.guardWin() + 0.02 : this.swingEnd())) { pl.swing = null; if (pl.queue) { const q = pl.queue; pl.queue = null; this.press(q); } }
    } else pl.idle += dt;
    if (pl.wrathing) { const w = pl.wrathing; w.t += sdt; if (!w.landed && w.t >= WRATH_HIT) { w.landed = true; this.wrathLand(); } if (w.t > 0.7) pl.wrathing = null; }
    if (pl.wrath >= this.wrathNeed() && !pl.wrathFull) { pl.wrathFull = true; if (this.mode === 'duel') { if (this.sfx.wrathReady) this.sfx.wrathReady(); bus.emit('wrath-ready', {}); } } else if (pl.wrath < this.wrathNeed()) pl.wrathFull = false;
    const wantBlock = this.active && player.keys.has('KeyU') && !pl.shieldBroken && pl.stun <= 0 && !pl.casting && !pl.wrathing;      // (the shield stays up through a swing: a parry that misses is still a block)
    pl.blocking = wantBlock; pl.blockT = wantBlock ? pl.blockT + dt : 0; this.vm.block(wantBlock); this.vm.shieldOn = !pl.shieldBroken; player.slow = wantBlock ? 0.5 : pl.casting ? 0.7 : 1;
    if (this.mode === 'duel' && W.engaged) { const pPr = game.perk('prompt'); pl.magic = Math.min(1, pl.magic + dt / RULES.magicRecharge(game.magic) * (1 + (pPr ? pPr.fast : 0)) * (game.perk('ringun') ? 2 : 1) * this.builds.magicK()); }
    if (this.surgeFx) { const f = this.surgeFx; f.t += sdt; if (!W.alive || !W.surging || f.t > 1.5) this.surgeFx = null; else while (f.t >= f.next) { f.next += 0.1; const q = W.actor.rig.w.sternum; this.sparks.burst([q[0] + (Math.random() - 0.5) * 0.7 * W.S, q[1] + (Math.random() - 0.7) * 0.9 * W.S, q[2] + (Math.random() - 0.5) * 0.7 * W.S], [0, 0.5, 0], 3, E.fire || EMBER, { kind: 'ember' }); } }
    if (this.after) { this.after.t -= sdt; if (this.after.t <= 0) { const f = this.after.fn; this.after = null; f(); } }
    if (this.after2s) { this.after2s.t -= sdt; if (this.after2s.t <= 0) { const f = this.after2s.fn; this.after2s = null; if (this.mode === 'duel') f(); } }
    if (this.starT > 0) this.starT -= sdt;
    if (this.venom) {                                                    // the venom works on, a layer at a time
      const v = this.venom; v.t -= sdt; v.next -= sdt;
      if (v.next <= 0) { v.next += 1; if (this.mode === 'duel' && W.alive && W.state !== 'doomed' && !W.surging) { const n = Math.max(1, Math.round(v.per * v.n * this.builds.vulnK())); W.chip(n); const q = this.woundPoint(); this.sparks.burst(q, [0, 0.4, 0], 6 + 2 * v.n, [3, 8, 1.6], { speed: 1.6, life: 0.7, size: 1.0, gravity: 1.5, kind: 'ember' }); bus.emit('scratch', { amount: n }); } }
      if (v.t <= 0 || !W.alive) this.venom = null;
    }
    { const pHo = game.perk('holy'); if (pHo && this.mode === 'duel' && W.engaged && pl.hp > 0 && (this.holyT = (this.holyT || 0) + dt) >= pHo.every) { this.holyT = 0; pl.hp = Math.min(game.maxHealth, pl.hp + game.maxHealth * pHo.heal); this.sparks.flash(this.vm.midW, 'glint', [10, 9.5, 7], { size: 0.5, life: 0.4, alpha: 0.6, light: false }); } }
    { const pCo = game.perk('coral'); if (pCo && this.mode === 'duel' && W.engaged && pl.hp > 0 && (this.coralT = (this.coralT || 0) + dt) >= pCo.every) { this.coralT = 0; pl.hp = Math.min(game.maxHealth, pl.hp + game.maxHealth * pCo.heal); this.sparks.flash(this.vm.midW, 'glint', [3, 9, 8], { size: 0.5, life: 0.45, alpha: 0.55, light: false }); } }      // (the coral helm: the tide comes in)
    // the opening and its patterns
    if (!W.vulnerable) { this.openN = 0; if (this.combo.keys || this.combo.last) this.combo = { keys: game.perk('context') ? this.combo.keys.slice(-4) : '', last: null, t: 0 }; } this.combo.t += dt;      // (a helm that remembers: the pattern begun in one opening goes on in the next)
    // a beaten foe stays on its feet for a breath: more swings for more experience, then it comes apart
    if (this.finish && W.state === 'doomed') {
      this.finish.t += dt;
      if (this.finish.t > 1.6 || this.finish.count >= 6) {
        this.stats.finish = this.finish.count; this.slowT = 1.0; this.slowK = 0.25; const p = this.woundPoint(); W.collapse(this.finish.dir); this.sfx.fall(); this.after2 = { t: 0.9 }; this.ctx.player.lock = null;
        const F = E.fire || EMBER; this.sparks.burst(p, [0, 1, 0], 140, F, { speed: 6, spread: 1, life: 1.3, size: 1.5, gravity: 2.5 }); this.sparks.flash(p, 'burst', F, { size: 1.6, grow: 2.6, life: 0.3 }); this.sparks.flash(p, 'ring', F, { size: 0.4, grow: 4.5, life: 0.5, alpha: 0.6 }); this.flashV = 0.8; this.shake = 1.4; this.punch(0.02, 0, 0, -6);
      }
    }
    if (this.after2) { this.after2.t -= dt; if (this.after2.t <= 0 && !this.after2.rung) { this.after2.rung = true; this.sfx.bell(); } if (this.after2.t <= -2.4) { this.after2 = null; this.victory(); } }
    // the view keeps to the foe
    if (this.mode === 'duel' && this.lock && W.alive && this.active) {
      const s = W.actor.rig.w.sternum, tx = s[0], ty = s[1] + 0.1 * W.S, tz = s[2], cx = player.pos.x, cy = player.pos.y + 1.68, cz = player.pos.z;
      const yaw = Math.atan2(-(tx - cx), -(tz - cz)), pitch = Math.max(-0.5, Math.min(0.7, Math.atan2(ty - cy, Math.hypot(tx - cx, tz - cz))));
      player.lock = true; player.yaw += wrap(yaw - player.yaw) * (1 - Math.exp(-dt * 10)); player.pitch += (pitch - player.pitch) * (1 - Math.exp(-dt * 7)); player.sync();
    } else player.lock = null;
    // weight in the view: knocks (a spring), a wider eye in a fight, tremor, a flare of light
    { const K = this.kick, h = Math.min(dt, 0.033); for (let i = 0; i < 4; i++) { K.v[i] += (-210 * K.x[i] - 17 * K.v[i]) * h; K.x[i] += K.v[i] * h; }
      const want = upright((this.mode === 'duel' && W.alive ? this.fov0 + 5 : this.fov0) - (W.vulnerable && this.mode === 'duel' ? 3.5 : 0), camera.aspect); this.fovBase = (this.fovBase ?? camera.fov) + (want - (this.fovBase ?? camera.fov)) * (1 - Math.exp(-dt * 3.2));
      const f = this.fovBase + K.x[3]; if (Math.abs(f - camera.fov) > 0.01) { camera.fov = f; camera.updateProjectionMatrix(); }
      const sk = this.shakeK; this.shake = Math.max(0, this.shake - dt * 3.4); const a = this.shake * this.shake * 0.03 * sk;      // (shakeK: how hard the player lets blows throw the view about)
      camera.rotation.x += K.x[0] * sk + (Math.random() - 0.5) * a * 0.5; camera.rotation.y += K.x[1] * sk + (Math.random() - 0.5) * a * 0.5; camera.rotation.z = K.x[2] * sk + (Math.random() - 0.5) * a * 0.6;
      if (a > 1e-4) { camera.position.x += (Math.random() - 0.5) * a; camera.position.y += (Math.random() - 0.5) * a; camera.position.z += (Math.random() - 0.5) * a; }
      this.flashV = Math.max(0, this.flashV - dt * 3.5); this.vig = Math.max(0, this.vig - dt * 2.2); this.hurtV = Math.max(0, this.hurtV - dt * (this.stop > 0 ? 0.4 : 1.7));
      const post = this.ctx.post; if (post) { post.mFinal.uniforms.uExpBias.value = 1 + this.flashV * this.flashV * 2.2; post.mFinal.uniforms.uVig.value = this.vig * 1.1 + (pl.blocking ? 0.25 : 0); post.mFinal.uniforms.uHurt.value = this.hurtV * this.hurtV + (this.mode === 'duel' && pl.hp < game.maxHealth * 0.25 ? 0.12 + 0.05 * Math.sin(this.since * 5) : 0); }
    }
    if (this.fall) { const F = this.fall; F.t += dt; const e = 1 - Math.pow(1 - Math.min(1, F.t / 1.1), 3), gyc = this.groundY(camera.position.x, camera.position.z, F.y - 1.2); camera.position.y = F.y + (gyc + 0.28 - F.y) * e; camera.rotation.set(F.rx + (-0.25 - F.rx) * e, F.ry, 0.9 * e, 'YXZ'); }
    camera.updateMatrixWorld(true);
    { const w = game.equipped('weapon'), mo = w && w.fx && w.fx.motes;                                        // a great blade is never quite still: something drifts off it
      if (mo && this.vm.visible && this.vm.tipW) { this.moteT = (this.moteT || 0) - dt; let guard = 4;
        while (this.moteT <= 0 && guard-- > 0) { this.moteT += 1 / (mo.rate || 8); const a = this.vm.inW, b = this.vm.tipW, u = Math.random(), j = () => (Math.random() - 0.5) * 0.03;
          this.sparks.burst([a.x + (b.x - a.x) * u + j(), a.y + (b.y - a.y) * u + j(), a.z + (b.z - a.z) * u + j()], [0, (mo.g ?? -0.4) < 0 ? 0.5 : -0.2, 0], 1, mo.col, { speed: mo.kind === 'spark' ? 1.2 : 0.3, spread: 1, life: 0.55 + Math.random() * 0.6, size: mo.kind === 'spark' ? 0.55 : 0.75, gravity: mo.g ?? -0.4, kind: mo.kind || 'ember', light: false }); } } }
    this.vm.update(this.stop > 0 ? dt * 0.04 : dt, player); this.sparks.update(sdt > 0 ? Math.max(sdt, dt * 0.25) : dt * 0.25, camera);   // the blade, too, catches on the blow
    this.writeHud(dist);
    this.treasure.update(dt, player.pos, player.yaw, this.mode === 'explore' && this.active, this.mode === 'duel' && this.active);
  }
  writeHud(dist) {
    const W = this.warden, pl = this.pl, E = this.E, hp = hud.player;
    hp.hp = pl.hp; hp.hpMax = game.maxHealth; hp.shield = pl.shield; hp.shieldMax = game.shieldPoints; hp.shieldBroken = pl.shieldBroken; hp.super = pl.wrath; hp.magic = pl.magic; hp.blocking = pl.blocking;
    hp.casting = pl.casting ? { strokes: pl.casting.strokes, spells: pl.casting.spells } : null;
    if (this.mode === 'duel' && W.alive) {
      const el = E.elem(W.rank);
      hud.enemy = { name: E.name, sub: E.sub, level: E.level(W.rank), rank: W.rank, hp: W.hp, hpMax: W.hpMax, state: W.vulnerable ? W.state : (W.state === 'blow' ? (W.resolved ? 'recover' : 'windup') : W.state === 'parrying' ? 'guard' : W.state === 'stepback' ? 'ready' : W.state), phase: W.phase, phases: 3, open: W.openFrac, elem: el ? el.type : null, immune: E.immune, string: W.stringInfo };
      hud.threat = W.threat; hud.combo = W.vulnerable ? { keys: this.combo.keys, name: this.combo.last ? this.combo.last.name : '', mult: this.combo.last ? this.combo.last.mult : 1, t: this.combo.t } : null;
    } else { hud.enemy = null; hud.threat = null; hud.combo = null; }
    hud.prompt = null; hud.blood = game.blood; hud.potions = game.potions;
  }
}

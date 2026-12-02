// A foe: body (root motion, planted feet, the way it takes a hit) and mind (its patterns and their rhythm). What kind
// of foe it is comes from outside: a rig (the model), a moves module (its stances, blows, patterns, clips and how it
// carries itself — moves.js for the warden, foes/<kind>.js for the others) and a size. motion.js carries it from one
// stance to the next. It knows nothing of the DOM; the duel talks to it through a few methods and reads its fields.
import * as THREE from 'three';
import { Actor } from './actor.js';
import { V } from './vec.js';
import { buildString, framePose, clipKit } from './stance.js';
import { F, Motion } from './motion.js';
import { Cloth, Dangle } from './cloth.js';

const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
/** A damped spring on a handful of numbers: how the body takes a knock and settles. */
class Jolt {
  constructor(n) { this.x = new Float64Array(n); this.v = new Float64Array(n); }
  kick(i, a) { this.v[i] += a; }
  step(dt, k = 170, c = 11) { const h = Math.min(dt, 0.033); for (let i = 0; i < this.x.length; i++) { this.v[i] += (-k * this.x[i] - c * this.v[i]) * h; this.x[i] += this.v[i] * h; } }
}
// A blow is not outwalked. Gathering it, a foe keeps the pilgrim within its reach (one who backs off is followed); striking,
// it follows them up to CHASE metres (at its own size) beyond the blow's own lunge; and kept out of reach of every pattern it
// has for CHARGE_AFTER seconds, it stops waiting and comes in at a rush, swinging. (The duel's parry window knows CHASE too.)
export const CHASE = 1.4;
const CHARGE_AFTER = 2.2;
const J_YAW = 0, J_PITCH = 1, J_ROLL = 2, J_HX = 3, J_HY = 4, J_HZ = 5, J_HEADP = 6, J_HEADY = 7, J_GX = 8, J_GY = 9;

export class Foe {
  /**
   * o: { lib, scene, rig (name of the model's rig), moves ({ KEYS, BLOWS, STRINGS, CLIPS, tune }), palette (material overrides),
   *      home: [x,y,z], yaw, size, ground(x, z, yHint) → y, rank, on(event, data) }
   * events: 'step' {pos, heavy} · 'tell' {blow, name, from, red, heavy, pos} (a wind-up is reached) · 'whoosh' {blow, heavy} ·
   *         'thrown' · 'open' / 'broken' · 'recover' · 'rise' · 'kneel' · 'collapse' · 'clatter' {pos, v} · 'groan' {deep} ·
   *         'stepback' {n} (a string of n blows begins) · 'surge' {phase} / 'blast' {phase} (a stage of the fight ends) ·
   *         (a blow marked `slam` carries `slam: {pos, r, power, kind}` in what update() returns: the fight decides whether it
   *          came down — turned aside or caught on a shield it did not; a toll goes out whatever is done about it)
   */
  constructor(o) {
    this.o = o; const rig = o.rig || 'guardian', built = (o.lib.rigDesc(rig).desc.scale || 1.5); this.actor = new Actor(o.lib, rig, o.scene, (o.size || built) / built, { palette: o.palette, unstain: o.unstain }); this.S = this.actor.desc.scale;   // S: its size against an ordinary man
    this.M = o.moves; this.kit = clipKit(this.M.KEYS); this.tune = { pref: 1.85, back: 0.42, walk: [1.5, 2.6], turn: 2.6, gap: 2.1, radius: 0.5, reachBody: 0.62, post: 'kneel', rise: 'rise', down: 'kneelDown', ...(o.moves.tune || {}) };
    this.home = o.home.slice(); this.homeYaw = o.yaw || 0; this.ground = o.ground; this.emit = o.on || (() => {});
    this.root = { pos: this.home.slice(), yaw: this.homeYaw };
    this.vel = [0, 0, 0]; this.time = Math.random() * 10;
    this.feet = {}; for (const s of ['R', 'L']) this.feet[s] = { pos: [0, 0, 0], yaw: 0, pitch: 0, lift: 0, swing: null, cool: 0, force: 0, air: false, full: false, base: [0, 0, 0], baseYaw: 0 };
    this.m = new Motion().play(this.M.CLIPS[this.tune.post]); this.pace = 1; this.sway = 0; this.look = [0, 0]; this.jolt = new Jolt(10); this.tense = 0;
    this.setRank(o.rank || 1);
    this.state = 'dormant'; this.t = 0; this.def = null; this.string = null; this.blow = null; this.blowName = null; this.resolved = false; this.si = 0; this.sk = 0; this.outcome = null; this.wait = 1.2; this.clangs = 0; this.marksOut = [];
    this.slowT = 0; this.loose = null; this.radius = this.tune.radius * this.S; this.reachBody = this.tune.reachBody * this.S; this.trailOn = false; this.glow = 0.35; this.breakAt = null; this.lastDef = null;
    this._plantFeet();
    this._dress(o);
    this.actor.onShade = (on) => { for (const c of this.cloths) if (c.sim.caster) c.sim.caster.visible = on; for (const g of this.dangles) for (const c of g.mesh.userData.casters || []) c.visible = on; };      // (its cloth and what hangs from it cast no sun shadow where it casts none)
    this._show(0);
  }
  /** The cloth it wears and whatever hangs from it, if the model says so. */
  _dress(o) {
    const d = this.actor.desc, K = this.actor.rig.K, lib = o.lib, pal = this.actor.set.palette; this.cloths = []; this.dangles = [];
    const defOf = (mat) => { const def = lib.matDef(mat); return def && pal && pal[mat] ? { ...def, ...pal[mat] } : def; };      // its cloth takes the palette, as its plate does
    for (const [name, c] of Object.entries(d.cloth || {})) {
      const mat = c.mat || (name === 'cape' ? 'cloak' : name), def = defOf(mat); if (!def || !c.anchors || c.anchors.length < 2) continue;
      const liningDef = c.lining ? defOf(c.lining) : null;                                                               // cloth[name].lining in the rig: a material for the inner face (the king's mantle)
      this.cloths.push({ name, part: c.part, anchors: c.anchors, back: name === 'cape', sim: new Cloth({ lib, scene: o.scene, set: this.actor.set, mat, def, cols: c.cols || (name === 'cape' ? 11 : 7), rows: c.rows || (name === 'cape' ? 12 : 8), length: c.length * K, hem: (c.width || c.length * 0.8) * K, shadow: true,
        lining: liningDef ? c.lining : null, liningDef }) });
    }
    for (const g of d.dangles || []) { const mesh = lib.build(g.mesh, this.actor.set, true); if (!mesh) continue; o.scene.add(mesh); this.dangles.push({ part: g.part, pivot: g.pivot, mesh, sim: new Dangle(g.length * K) }); }
  }
  _cloth(dt) {
    if (!this.cloths.length && !this.dangles.length) return;
    const A = this.actor, w = A.rig.w, S = this.S, f = this.facing, gy = this.ground(this.root.pos[0], this.root.pos[2], this.root.pos[1]);
    const bodies = this.state === 'dead' ? [] : [{ a: w.hips, b: w.sternum, r: 0.2 * S }, { a: w.sternum, b: w.head, r: 0.15 * S }, { a: w.hips, b: w.kn.R, r: 0.115 * S }, { a: w.hips, b: w.kn.L, r: 0.115 * S }, { a: w.kn.R, b: w.an.R, r: 0.085 * S }, { a: w.kn.L, b: w.an.L, r: 0.085 * S },
      { a: w.sh.R, b: w.el.R, r: 0.08 * S }, { a: w.sh.L, b: w.el.L, r: 0.08 * S }];
    const wind = [0.9 + Math.sin(this.time * 0.6) * 0.7, 0, 0.5 + Math.sin(this.time * 0.43 + 1) * 0.6];
    for (const c of this.cloths) c.sim.update(dt, c.anchors.map((q) => A.point(c.part, q)), c.back ? [-f[0], 0, -f[2]] : f, bodies, gy, wind);
    for (const g of this.dangles) { const m = g.sim.update(dt, A.point(g.part, g.pivot), f, A.rig.K); g.mesh.matrix.copy(m); g.mesh.matrixWorld.copy(m); g.mesh.matrixWorldNeedsUpdate = true; for (const ch of g.mesh.children) ch.matrixWorld.copy(m); for (const ch of g.mesh.userData.casters) ch.matrixWorld.copy(m); }
  }
  setRank(rank, data) { this.rank = rank; this.wits = this._wits(); this.tally = { held: 0, rush: 0, chain: 0, charge: 0 };      // (tally: what its rank made it do — for tools)
    this.phase = 1; this.poise = 0; this.farT = 0; if (data) this.data = data; if (this.data) { this.hpMax = this.data.hp(rank); this.damage = this.data.damage(rank); } else { this.hpMax = 180; this.damage = 40; } this.hp = this.hpMax; }
  /**
   * What its rank makes of the way it fights, beyond its life and the weight of its blows. Rank 1 is the foe as first met.
   * With each rank it waits less between patterns, comes on and turns faster, lets a blow go sooner and gathers the next
   * one sooner after a parry; from rank 3 it has learnt the pilgrim's rhythm and now and then holds a blow back at the top
   * of its wind-up (a delayed blow: whoever swings on the count is struck), or runs a finished pattern straight on into
   * another; from rank 5 it may also let a chained blow go early. Every one of these is still its own body moving — a held
   * blow is held where it can be seen, a rushed one is the same blow sooner — so it can still be read; it can no longer be
   * counted.
   */
  _wits() {
    const r = Math.max(0, this.rank - 1), q = Math.max(0, this.rank - 2);
    return {
      wait: Math.max(0.35, 1 - 0.09 * r),                                  // the breath taken between patterns
      delay: Math.min(0.32, 0.07 * q),                                     // the chance a blow is held back at the top of its wind-up
      rush: this.rank >= 5 ? Math.min(0.2, 0.05 * (this.rank - 4)) : 0,    // the chance a chained blow is let go early
      chain: Math.min(0.42, 0.07 * q),                                     // the chance a finished pattern runs on into another
      chains: this.rank >= 6 ? 2 : 1,                                      // how many it will run on into, one after another
      strike: Math.max(0.84, 1 - 0.022 * Math.max(0, this.rank - 3)),      // the time from letting a blow go to its arriving
      walk: Math.min(1.3, 1 + 0.04 * r), turn: Math.min(1.3, 1 + 0.045 * r),
      thrown: Math.max(0.7, 1 - 0.05 * r),                                 // how long a parried blow throws it before it gathers the next
    };
  }
  get pos() { return this.root.pos; }
  get facing() { return [Math.sin(this.root.yaw), 0, Math.cos(this.root.yaw)]; }
  get alive() { return this.state !== 'dead'; }
  get engaged() { return !['dormant', 'dead', 'return', 'kneeling', 'staged'].includes(this.state); }
  /** Nothing can touch it while it gathers itself between stages. */
  get surging() { return this.state === 'surge'; }
  /** Is the guard down: 'open' / 'broken' while it reels, 'doomed' when it is beaten but still on its feet. */
  get vulnerable() { return this.state === 'open' || this.state === 'broken' || this.state === 'doomed'; }
  get openFrac() { return this.state === 'open' || this.state === 'broken' ? Math.max(0, 1 - this.t / this.openFor) : this.state === 'doomed' ? 1 : 0; }
  /** The stage its remaining life puts it in: 1 above two thirds, 2 above one third, 3 below. */
  get lifeStage() { const f = this.hp / this.hpMax; return f > 2 / 3 ? 1 : f > 1 / 3 ? 2 : 3; }
  /** A point on the blade (0 = the guard, 1 = the tip), in the world. */
  /** Drawn or not (a foe a long way off, or behind half the citadel, is not: its model, its cloth, what hangs from it, their shadows). */
  get shown() { return this._shown !== false; }
  set shown(v) { v = !!v; if (v === this.shown) return; this._shown = v; this.actor.visible = v; for (const c of this.cloths || []) c.sim.visible = v; for (const g of this.dangles || []) { g.mesh.visible = v; for (const c of g.mesh.userData.casters || []) c.visible = v; } if (this.actor.onShade) this.actor.onShade(v && this.actor.lit !== false); }
  /** The steel that is striking now: the weapon, or what the left hand carries when the blow in the air is marked `hand: 'L'`. { base, tip } in the world. */
  get blade() { const w = this.actor.rig.w; return this.blow && this.blow.hand === 'L' && w.offBlade ? w.offBlade : w.weapon; }
  bladePoint(f = 0.6) { const w = this.blade; return [w.base[0] + (w.tip[0] - w.base[0]) * f, w.base[1] + (w.tip[1] - w.base[1]) * f, w.base[2] + (w.tip[2] - w.base[2]) * f]; }

  // ── body
  _home(s) { const f = this.m.out, i = F.FEET + (s === 'R' ? 0 : 3), x = f[i], z = f[i + 1], c = Math.cos(this.root.yaw), sn = Math.sin(this.root.yaw), S = this.S, px = this.root.pos[0] + (x * c + z * sn) * S, pz = this.root.pos[2] + (-x * sn + z * c) * S; return { pos: [px, this.ground(px, pz, this.root.pos[1]), pz], yaw: this.root.yaw + f[i + 2] }; }
  _plantFeet() { for (const s of ['R', 'L']) { const h = this._home(s), f = this.feet[s]; f.pos = h.pos; f.yaw = h.yaw; f.swing = null; f.pitch = 0; f.lift = 0; f.air = false; f.full = false; } }
  _stepFeet(dt) {
    const sp = Math.hypot(this.vel[0], this.vel[2]), fr = this.m.out, LEG = 0.93 * this.S;      // LEG: hip to ankle
    let pick = null, worst = 0, trail = 0;
    for (const s of ['R', 'L']) {
      const f = this.feet[s], h = this._home(s), ai = F.AIR + (s === 'R' ? 0 : 2), up = fr[ai], a = smooth(up / 0.16); f.cool -= dt;
      if (a > 0.001) {                                                    // carried off the ground (a kick): the foot goes where the stance holds it
        if (!f.air) { f.air = true; f.full = false; f.base = f.pos.slice(); f.baseYaw = f.yaw; f.swing = null; }
        if (a >= 0.999) f.full = true;
        if (f.full) { f.pos = h.pos; f.yaw = h.yaw; } else { f.pos = V.lerp(f.base, h.pos, a); f.yaw = f.baseYaw + wrap(h.yaw - f.baseYaw) * a; }
        f.lift = Math.max(0, up) * this.S; f.pitch = fr[ai + 1] * a; continue;
      }
      if (f.air) { f.air = false; f.full = false; f.lift = 0; f.pitch = 0; f.cool = 0.12; this.emit('step', { pos: f.pos, heavy: true }); this.jolt.kick(J_HY, -1.1); }
      if (f.swing) {
        const w = f.swing; if (!w.heavy && sp > 0.2) w.dur = Math.min(w.dur, Math.max(0.17, 0.95 * LEG / sp));      // (it has sped up since the foot left the ground: the step is finished sooner)
        w.t += dt; const u = Math.min(1, w.t / w.dur), e = smooth(u);
        w.to = [h.pos[0] + this.vel[0] * w.lead, h.pos[1], h.pos[2] + this.vel[2] * w.lead]; w.toYaw = h.yaw;      // the target keeps up with the body while the foot is in the air
        f.pos = V.lerp(w.from, w.to, e); f.yaw = w.fromYaw + wrap(w.toYaw - w.fromYaw) * e;
        f.lift = Math.sin(Math.PI * u) * w.h; f.pitch = Math.sin(Math.PI * u) * (u < 0.5 ? 0.42 : -0.16) * w.roll;
        if (u >= 1) { f.swing = null; f.lift = 0; f.pitch = 0; f.cool = 0.06; this.emit('step', { pos: f.pos, heavy: w.heavy }); this.jolt.kick(J_HY, -0.5); }
      } else {
        const off = Math.hypot(f.pos[0] - h.pos[0], f.pos[2] - h.pos[2]);
        let err = off + Math.abs(wrap(f.yaw - h.yaw)) * 0.35 * this.S + (f.force > 0 ? 9 : 0);
        // of two feet as far from where they belong, the one left behind by the way it is going steps first (else the leading foot goes, and the body is hung between them)
        if (sp > 0.3) err += Math.max(0, -((f.pos[0] - this.root.pos[0]) * this.vel[0] + (f.pos[2] - this.root.pos[2]) * this.vel[2]) / sp) * 0.3;
        if (err > worst) { worst = err; pick = s; trail = off; }
      }
    }
    const other = pick === 'R' ? 'L' : 'R';
    // one foot at a time — unless the planted one has been left farther behind than a leg will stretch: then it comes off the
    // ground though the other is still in the air (it runs), rather than drag the hips down after it
    const busy = this.feet[other].swing || this.feet[other].air, run = busy && !this.feet[other].air && trail > 0.62 * LEG && sp > 1.2;
    if (pick && (!busy || run) && (this.feet[pick].cool <= 0 || run)) {
      const f = this.feet[pick], forced = f.force > 0, thr = (sp > 0.2 ? 0.26 : 0.2) * this.S;
      if (forced || worst > thr) {
        const quick = forced || this.state === 'blow';
        // the faster it goes the shorter a step lasts, and a foot never reaches farther ahead than half a leg
        const dur = quick ? 0.24 : Math.max(0.17, Math.min(0.5, 0.3 + worst * 0.12, sp > 0.2 ? 0.95 * LEG / sp : 9)), lead = quick ? 0.05 : Math.min(0.22, sp > 0.2 ? 0.5 * LEG / sp : 9);
        f.swing = { t: 0, dur, from: f.pos.slice(), fromYaw: f.yaw, to: f.pos, toYaw: f.yaw, h: (quick ? 0.07 : 0.11 * (1 + 0.5 * Math.min(1, sp / 4.5))) * this.S, lead, roll: quick ? 0.5 : 1, heavy: quick };
        f.force = 0;
      }
    }
    const sw = this.feet.R.swing || this.feet.R.air ? 1 : this.feet.L.swing ? -1 : 0; this.sway += (sw * 0.03 - this.sway) * Math.min(1, dt * 7);                          // weight goes over the standing foot
  }
  _show(dt) {
    // while its guard is down its own time runs slow: the knock is quick, and then it hangs there, sagging, for as long as the opening lasts
    const slow = (this.state === 'open' || this.state === 'broken') && this.t > 0.2; this.pace += ((slow ? 0.46 : 1) - this.pace) * Math.min(1, dt * (slow ? 7 : 12));
    const f = this.m.update(dt * this.pace);
    this._stepFeet(dt);
    this.jolt.step(dt); const j = this.jolt.x, tn = this.tense, tr = tn > 0 ? Math.sin(this.time * 47) * 0.003 * tn : 0;
    const br = Math.sin(this.time * 1.5) * (this.vulnerable ? 0.03 : 0.014), idle = this.state === 'guard' ? 1 : 0;
    const extra = { breath: this.state === 'dormant' ? br * 0.3 : br, hips: [this.sway + j[J_HX] + Math.sin(this.time * 0.7) * 0.012 * idle, Math.abs(this.sway) * -0.4 + Math.sin(this.time * 1.5 + 1) * 0.005 + j[J_HY] - tn * 0.012, j[J_HZ]],
      spineYaw: j[J_YAW] + tr + Math.sin(this.time * 0.7 + 0.6) * 0.02 * idle, spinePitch: j[J_PITCH], spineRoll: j[J_ROLL], headYaw: this.look[0] + j[J_HEADY], headPitch: this.look[1] + j[J_HEADP],
      grip: [j[J_GX] + tr + Math.sin(this.time * 1.1) * 0.008 * idle, j[J_GY] + Math.sin(this.time * 1.5 + 0.4) * 0.008 * idle, 0] };
    if (this.tune.gazeMax) { const g = this.tune.gazeMax; extra.headYaw = Math.max(-g, Math.min(g, f[F.HEAD] + extra.headYaw)) - f[F.HEAD]; }      // (tune.gazeMax: a head that cannot turn far — the stance's own turn and the look after the pilgrim together)
    this.actor.pose(framePose(f, this.m.q, this.S, this.root, this.feet, extra));
  }
  _play(clip, hl, o) { this.m.play(clip, hl, o); }
  /** Turn toward a point at up to `rate` rad/s — eased in and out, so the body never snaps round. */
  _turn(dt, toward, rate) {
    const want = Math.atan2(toward[0] - this.root.pos[0], toward[2] - this.root.pos[2]), d = wrap(want - this.root.yaw), v = Math.max(-rate, Math.min(rate, d * 7));
    this.yawV = (this.yawV || 0) + (v - (this.yawV || 0)) * Math.min(1, dt * 9); this.turned = this.time; this.root.yaw += this.yawV * dt; return d;
  }
  _move(dt, to, speed, stopAt = 0) {
    const dx = to[0] - this.root.pos[0], dz = to[2] - this.root.pos[2], d = Math.hypot(dx, dz); let v = [0, 0, 0];
    if (d > stopAt + 0.05) { const s = Math.min(speed, (d - stopAt) * 3); v = [dx / d * s, 0, dz / d * s]; }
    const k = Math.min(1, dt * 5); this.vel = [this.vel[0] + (v[0] - this.vel[0]) * k, 0, this.vel[2] + (v[2] - this.vel[2]) * k];
    this.root.pos[0] += this.vel[0] * dt; this.root.pos[2] += this.vel[2] * dt; this.root.pos[1] = this.ground(this.root.pos[0], this.root.pos[2], this.root.pos[1]);
    return d;
  }
  _still(dt) { const k = Math.min(1, dt * 8); this.vel = [this.vel[0] * (1 - k), 0, this.vel[2] * (1 - k)]; this.root.pos[0] += this.vel[0] * dt; this.root.pos[2] += this.vel[2] * dt; }
  _shove(along, side = 0) { const f = this.facing; this.vel[0] += f[0] * along + f[2] * side; this.vel[2] += f[2] * along - f[0] * side; }
  _advance(d) { const f = this.facing; this.root.pos[0] += f[0] * d; this.root.pos[2] += f[2] * d; this.root.pos[1] = this.ground(this.root.pos[0], this.root.pos[2], this.root.pos[1]); }
  _go(state) { this.state = state; this.t = 0; }
  _guard(wait, hl = 0.25) { this._go('guard'); this.rushing = false; this.farT = 0; this._play(this.M.CLIPS.guard, hl); this.wait = wait + (this.extraWait || 0); this.extraWait = 0; this.chainN = 0;      // (extraWait: something the pilgrim did has put its next pattern off)
    this.def = null; this.string = null; this.blow = null; this.trailOn = false; this.tense = 0; }
  /** The body takes a knock from a swing travelling toward `dir` on the pilgrim's screen (J left, L right, I up, K down). */
  knock(dir, p = 1) {
    const j = this.jolt;
    if (dir === 'L') { j.kick(J_ROLL, -3.2 * p); j.kick(J_YAW, 3.6 * p); j.kick(J_HX, 0.9 * p); j.kick(J_HEADY, 2.4 * p); }
    else if (dir === 'J') { j.kick(J_ROLL, 3.2 * p); j.kick(J_YAW, -3.6 * p); j.kick(J_HX, -0.9 * p); j.kick(J_HEADY, -2.4 * p); }
    else if (dir === 'K') { j.kick(J_PITCH, 4.2 * p); j.kick(J_HY, -1.4 * p); j.kick(J_HEADP, 3.0 * p); }
    else { j.kick(J_PITCH, -3.8 * p); j.kick(J_HEADP, -3.4 * p); j.kick(J_HY, 0.5 * p); }
    j.kick(J_HZ, -1.3 * p); j.kick(J_GY, -1.2 * p);
  }

  // ── what the duel may ask of it
  wake() { if (this.state !== 'dormant') return; this._rung = false; this._go('rising'); this._play(this.M.CLIPS[this.tune.rise], 0.3); this.emit('rise'); }
  /** Hold one stance (a name from KEYS) where it stands, doing nothing else. */
  stage(key) { const c = this.kit.still(key); if (!c) return false; this.def = null; this.string = null; this.blow = null; this.loose = null; this._go('staged'); this._play(c, 0.16); return true; }
  /** Leave the fight and go back to the post (the pilgrim fled or fell). */
  stand_down() { if (!this.alive || this.state === 'dormant') return; this.def = null; this.string = null; this.blow = null; this.breakAt = null; this.trailOn = false; this.tense = 0; this._go('return'); this._play(this.M.CLIPS.guard, 0.3); }
  /** The pilgrim swings at it. Returns 'hit' (the guard is down), 'clang' (stopped by the guard), 'scratch' (it is mid-blow) or 'miss'. */
  struck(dir, inReach) {
    if (!this.alive || !inReach) return 'miss';
    if (this.vulnerable) return 'hit';
    if (this.state === 'surge') { this.jolt.kick(J_GY, 0.5); return 'clang'; }
    // in the middle of its own blow a swing gets past its guard and scratches it — once: after that the harness has turned to it, and
    // more swings at the same blow ring off the plate for nothing (the blow itself is still coming, and is what should be seen to)
    if (this.state === 'blow' || this.state === 'thrown') { const k = this.state + ':' + this.sk; if (this._scr === k) { this.clangs = Math.max(this.clangs, 3); this.jolt.kick(J_GY, 0.5); return 'clang'; } this._scr = k; return 'scratch'; }
    if (['guard', 'parrying', 'recovering', 'flinch'].includes(this.state)) {     // the sword is set in the way of the swing
      this.clangs++; this._go('parrying'); { const C = this.M.CLIPS; this._play(dir === 'J' ? C.blockL : dir === 'L' ? C.blockR : dir === 'K' ? C.blockHigh : C.blockLow, 0.045); }
      this.jolt.kick(J_HZ, -0.6); this.jolt.kick(J_GY, 0.9); this.jolt.kick(dir === 'J' || dir === 'L' ? J_YAW : J_PITCH, dir === 'J' ? -1.2 : dir === 'L' ? 1.2 : dir === 'K' ? 1.2 : -1.0);
      return 'clang';
    }
    return 'miss';
  }
  /** It takes a wound while its guard is down. Returns true if that was the end of it. `heavy`: the last hit of a pattern. */
  wound(amount, dir, heavy = false) {
    this.hp = Math.max(0, this.hp - amount);
    this.knock(dir, heavy ? 1.9 : 1); this._shove(heavy ? -2.4 : -0.9, dir === 'L' ? 0.5 : dir === 'J' ? -0.5 : 0);
    if (this.hp <= 0 && this.state !== 'doomed') { this.def = null; this.string = null; this.blow = null; this.breakAt = null; this._go('doomed'); this._play(this.M.CLIPS.doomed, 0.2); this.emit('groan', { deep: true }); return true; }   // beaten, but still on its feet for a breath
    return false;
  }
  /** A swing stopped by its guard still tells: a little is taken, but never the last of it. */
  chip(amount) { this.hp = Math.max(1, this.hp - amount); }
  /** A weak hit that lands while it is in the middle of its own blow: no flinch, the blow goes on. True if that beat it. */
  scratch(amount) { this.hp = Math.max(0, this.hp - amount); this.jolt.kick(J_HZ, -0.3); if (this.hp <= 0) { this.def = null; this.string = null; this.blow = null; this.breakAt = null; this.trailOn = false; this._go('doomed'); this._play(this.M.CLIPS.doomed, 0.2); return true; } return false; }
  /** A spell strikes it: whatever it was doing is cut short, but its guard is not opened. */
  interrupt() { if (!this.alive || ['dormant', 'rising', 'doomed', 'return', 'kneeling', 'staged', 'surge'].includes(this.state) || this.vulnerable) return; this.def = null; this.string = null; this.blow = null; this.breakAt = null; this.trailOn = false; this.tense = 0; this.knock('I', 1.6); this._shove(-1.6); this._go('flinch'); this._play(this.M.CLIPS.flinch, 0.07); }
  /** The parried blow is thrown back the way it came; after it, the next of the string (if any) is gathered from there. */
  recoil() {
    if (this.state !== 'blow' || !this.blow) return; const b = this.blow; this.trailOn = false; this.tense = 0; this._go('thrown'); this._play(this.M.CLIPS[b.thrown], 0.09, { stop: true });
    this.knock(b.from === 'left' ? 'J' : b.from === 'right' ? 'L' : 'I', 1.3); this._shove(-1.8); this.emit('thrown', {});
  }
  /** Its blow lands on a shield: the blade springs back, the string goes on. */
  bounce() { this.jolt.kick(J_HZ, -0.7); this.jolt.kick(J_GY, 1.4); this._shove(-0.7); }
  /** How the pilgrim met the blow that just landed: 'parry' | 'dodge' | 'block' | 'hit' | 'far'. */
  mark(outcome) { if (this.string) this.marksOut[this.si] = outcome; }
  /** Its guard gives way: 'open' (a stumble) or 'broken' (rocked back on its heels) for `dur` seconds, at once or after `delay`. */
  breakGuard(kind, dur, delay = 0, shove = null) {
    if (!this.alive || this.vulnerable || ['dormant', 'rising', 'staged', 'surge', 'return', 'kneeling'].includes(this.state)) return false;
    const how = kind === 'broken' && this.blow ? (this.blow.stagger || { thrownL: 'staggerL', thrownR: 'staggerR', thrownUp: 'staggerUp' }[this.blow.thrown]) : 'stagger';      // a parried sword is flung first, and drags the body after it
    if (delay > 0) this.breakAt = { kind, dur, shove, how, t: this.time + delay }; else this._open(kind, dur, shove, how); return true;
  }
  /** Break its guard outright (strike of wrath). */
  shatter(dur = 2.2) { if (!this.alive || ['dormant', 'rising', 'staged', 'doomed', 'surge'].includes(this.state)) return false; this.knock('K', 1.6); this._open('broken', dur, -0.9, 'buckle'); return true; }
  slow(dur) { this.slowT = dur; }
  _open(kind, dur, shove = null, how = 'stagger') {
    this.def = null; this.string = null; this.blow = null; this.breakAt = null; this.trailOn = false; this.tense = 0; this.clangs = 0; this.poise = 0; this.dazed = false;
    this._go(kind); this.openFor = dur; this._play(this.M.CLIPS[how] || this.M.CLIPS.stagger, kind === 'broken' ? 0.09 : 0.12, { stop: kind === 'broken' }); this._shove(shove ?? (kind === 'broken' ? -0.9 : -0.4)); this.feet.L.force = 1;      // (it sags where it stands: the opening is for the pilgrim, within their reach)
    this.emit(kind); this.emit('groan', { deep: kind === 'broken' });
  }
  _surge() { this.phase = this.lifeStage; this.def = null; this.string = null; this.blow = null; this.breakAt = null; this.trailOn = false; this.tense = 0; this.blasted = false; this.poise = 0; this._go('surge'); this._play(this.M.CLIPS.surge, 0.12); this.emit('surge', { phase: this.phase }); }

  /** Fall apart: every plate becomes a loose body. */
  collapse(dir) {
    this._go('dead'); this.def = null; this.string = null; this.blow = null; this.breakAt = null; this.trailOn = false; this.emit('collapse');
    const out = this.actor.rig.out, n = this.actor.parts.length, push = dir === 'J' ? [-1.6, 0, 0] : dir === 'L' ? [1.6, 0, 0] : dir === 'K' ? [0, -1, -0.6] : [0, 0.6, -1.4];
    const f = this.facing, side = [f[2], 0, -f[0]], kick = [side[0] * push[0] + f[0] * push[2], push[1], side[2] * push[0] + f[2] * push[2]];
    this.loose = []; this.settled = 0;
    for (let i = 0; i < n; i++) {
      const m = new THREE.Matrix4().fromArray(out, i * 16), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); m.decompose(p, q, s);
      const h = Math.max(0, p.y - this.root.pos[1]), r = () => Math.random() - 0.5;
      this.loose.push({ p, q, s, v: new THREE.Vector3(kick[0] * (0.4 + h * 0.5) + r() * 1.6, kick[1] + 1.2 + r() * 1.5 + h * 0.3, kick[2] * (0.4 + h * 0.5) + r() * 1.6), w: new THREE.Vector3(r() * 7, r() * 7, r() * 7),
        rad: this.actor.parts[i] ? Math.max(0.06, Math.min(0.28, this._partRadius(i))) : 0.1, rest: 0, delay: Math.max(0, (2.6 * this.S - h) * 0.035) + Math.random() * 0.08, hits: 0 });
    }
  }
  _partRadius(i) { const g = this.actor.parts[i]; if (!g || !g.children[0]) return 0.1; const b = g.children[0].geometry.boundingBox, s = new THREE.Vector3(); b.getSize(s); const a = [s.x, s.y, s.z].sort((x, y) => x - y); return (a[0] * 0.5 + a[1] * 0.12) * this.actor.rig.K; }
  _loose(dt) {
    const out = this.actor.rig.out, m = new THREE.Matrix4(), dq = new THREE.Quaternion(); let moving = 0;
    this.loose.forEach((b, i) => {
      if (b.delay > 0) { b.delay -= dt; moving++; return; }
      if (b.rest < 0.6) {
        moving++; b.v.y -= 15 * dt; b.p.addScaledVector(b.v, dt);
        const wl = b.w.length(); if (wl > 1e-4) { dq.setFromAxisAngle(b.w.clone().multiplyScalar(1 / wl), wl * dt); b.q.premultiply(dq); }
        const gy = this.ground(b.p.x, b.p.z, b.p.y + 0.5) + b.rad;
        if (b.p.y < gy) {
          b.p.y = gy; const hard = -b.v.y;
          if (hard > 1.2) { b.v.y = hard * 0.28; b.v.x *= 0.62; b.v.z *= 0.62; b.w.multiplyScalar(0.55); if (b.hits++ < 3) this.emit('clatter', { pos: [b.p.x, b.p.y, b.p.z], v: hard }); }
          else { b.v.y = 0; b.v.x *= Math.max(0, 1 - dt * 9); b.v.z *= Math.max(0, 1 - dt * 9); b.w.multiplyScalar(Math.max(0, 1 - dt * 10)); if (b.v.lengthSq() + b.w.lengthSq() * 0.02 < 0.03) b.rest += dt; }
        }
      }
      m.compose(b.p, b.q, b.s); m.toArray(out, i * 16);
    });
    this.actor.apply(out); this.settled = moving ? 0 : this.settled + dt;
  }
  /** Draw itself back together and kneel at its post (for a rematch). */
  reassemble(rank) {
    this.chill = 0; this.extraWait = 0;
    this.setRank(rank); this.loose = null; this.root = { pos: this.home.slice(), yaw: this.homeYaw }; this.vel = [0, 0, 0]; this.jolt = new Jolt(10); this.tense = 0; this.trailOn = false; this.breakAt = null;
    this.m = new Motion().play(this.M.CLIPS[this.tune.post]); this.pace = 1; this.def = null; this.string = null; this.blow = null; this._plantFeet(); this._go('dormant'); this._show(0);
    for (const c of this.cloths) c.sim.reset(); for (const g of this.dangles) g.sim.reset();
  }

  // ── mind
  /** How far a blow reaches once the body has been carried forward with it. */
  _reach(name) { const b = this.M.BLOWS[name]; return b.reach * (this.S / 1.5) + b.lunge - 0.45; }
  /** The farthest the first blow of any pattern it may begin now (this stage, this rank) reaches. */
  _farReach() {
    const k = this.phase * 1000 + this.rank; if (this._frK === k) return this._fr; this._frK = k;
    return (this._fr = Math.max(0, ...this.M.STRINGS.filter((s) => s.stage <= this.phase && (s.rank || 1) <= this.rank).map((s) => this._reach(s.blows[0]))));
  }
  /** A pattern whose first blow can find the pilgrim at this distance (null: too far for anything — close in first). */
  _pick(dist) {
    const pool = this.M.STRINGS.filter((s) => s.stage <= this.phase && (s.rank || 1) <= this.rank && this._reach(s.blows[0]) >= dist && s !== this.lastDef); if (!pool.length) return null;
    const wt = (s) => s.w * (s.stage === this.phase ? 2.2 : 1) * ((s.rank || 1) === this.rank && this.rank > 1 ? 1.6 : 1); let r = Math.random() * pool.reduce((a, s) => a + wt(s), 0);
    for (const s of pool) { r -= wt(s); if (r <= 0) return s; }
    return pool[0];
  }
  /**
   * At the end of a pattern, a rank that runs patterns together may go straight on into another (null: it does not, this
   * time). The next is one that can begin from where the sword was left: after a cut from one side, not another from the
   * same side (the blade is already over on the other) — and never the one just struck.
   */
  _follow(b, dist, rel) {
    const w = this.wits; if (!(w.chain > 0) || (this.chainN || 0) >= w.chains || this.lifeStage > this.phase || Math.abs(rel) > 0.6 || this.slowT > 0 || Math.random() >= w.chain) return null;
    const side = b.from === 'left' || b.from === 'right' ? b.from : null;
    const pool = this.M.STRINGS.filter((s) => s.stage <= this.phase && (s.rank || 1) <= this.rank && s !== this.lastDef && this._reach(s.blows[0]) >= dist && (!side || this.M.BLOWS[s.blows[0]].from !== side)); if (!pool.length) return null;
    let r = Math.random() * pool.reduce((a, s) => a + s.w, 0); for (const s of pool) { r -= s.w; if (r <= 0) return s; } return pool[0];
  }
  /** How unhurried it is: 1 at first, quicker with each stage and rank; a spell of slowness drags it out. */
  _tempo() { return Math.max(0.62, (1 - 0.07 * (this.phase - 1)) * (1 - 0.045 * (this.rank - 1))) * (this.slowT > 0 ? 1.3 : 1); }
  /**
   * The beats of a pattern as it will be struck this time: as written, but at a rank that has learnt the pilgrim's rhythm a
   * blow may be held back at the top of its wind-up (two at most in a pattern), and a chained one let go early.
   */
  _beats(def, from, chained) {
    const w = this.wits, out = def.blows.slice(from).map((_, i) => (def.beats && def.beats[from + i]) || 1); let held = 0; out.held = out.map(() => false);
    for (let i = 0; i < out.length; i++) {
      if (held < 2 && Math.random() < w.delay) { out[i] *= 1.7 + Math.random() * 0.9; held++; out.held[i] = true; this.tally.held++; }
      else if ((i > 0 || chained) && !(this.M.BLOWS[def.blows[from + i]] || {}).noRush && Math.random() < w.rush) { out[i] *= 0.75; this.tally.rush++; }      // (noRush: a blow whose hold carries a motion of its own — a feint's turn-over — is never hurried)
    }
    return out;      // (out.held[i]: that blow is held back — a delayed blow; the duel may be told, for a helm that reads it)
  }
  /** Begin (or, after a parried blow, take up again) a pattern at its blow number `from`. */
  _string(def, from = 0, fromKey = null, answer = false) {      // answer: thrown back at once at someone hammering on its guard (or run on from a pattern just finished) — its first blow is gathered as a chained one is, and it gives no ground
    const chained = from > 0 || answer, beats = this._beats(def, from, chained);
    const clip = buildString(this.M, def.blows.slice(from), { from: fromKey, chained, beats, tempo: this._tempo() * (answer ? 0.9 : 1), quick: this.wits.strike });
    clip.marks.forEach((m, i) => { m.lunged = 0; m.held = beats.held[i]; });
    this.def = def; this.string = def.blows; this.si = from; this.sk = 0; this.outcome = null; this._play(clip, from > 0 ? 0.12 : 0.2); this._go('blow');
    this.blow = clip.marks[0].b; this.blowName = clip.marks[0].name; this.resolved = false; this.backGoal = from > 0 || answer ? 0 : this.tune.back * (this.S / 1.5); this.clangs = 0; this._scr = null;
    if (from === 0) { this.lastDef = def; this.marksOut = []; this.emit('stepback', { n: def.blows.length }); }
  }
  /**
   * Advance. `pl`: { pos: [x,y,z] (feet), vel: [x,y,z], h: height of the feet above the ground }. Returns, at the instant a blow
   * arrives, { blow, name, hit, near, reason, parried, last, power } for the duel to settle; otherwise null.
   */
  update(dt, pl) {
    if (this.chill) dt *= 1 - this.chill;                                 // (chilled by a cold blade: everything it does comes a little slower)
    this.time += dt; this.t += dt; this.slowT -= dt; let result = null;
    if (this.state === 'dead') { this._loose(dt); this._cloth(dt); this.actor.update(dt); return null; }
    if (this.breakAt && this.time >= this.breakAt.t) { const a = this.breakAt; this._open(a.kind, a.dur, a.shove, a.how); }
    const P = pl.pos, dx = P[0] - this.root.pos[0], dz = P[2] - this.root.pos[2], dist = Math.hypot(dx, dz), f = this.facing;
    // the head follows the pilgrim
    const rel = wrap(Math.atan2(dx, dz) - this.root.yaw), wantLook = (this.state === 'dormant' && dist > 16) || this.vulnerable ? [0, 0] : [Math.max(-0.7, Math.min(0.7, rel)) * 0.8, Math.max(-0.5, Math.min(0.3, Math.atan2(this.S * 1.62 - 1.6 - (P[1] - this.root.pos[1]), Math.max(1.5, dist)) * 0.9))];
    const lk = Math.min(1, dt * 4); this.look = [this.look[0] + (wantLook[0] - this.look[0]) * lk, this.look[1] + (wantLook[1] - this.look[1]) * lk];
    const pref = this.tune.pref * this.S, C = this.M.CLIPS, KEYS = this.M.KEYS; let wantGlow = 0.35, wantTense = 0;      // it fights close: near enough to fill the pilgrim's sight

    switch (this.state) {
      case 'dormant': this._still(dt); wantGlow = dist < 18 ? 0.25 : 0.08; break;
      case 'staged': this._still(dt); break;
      case 'rising': this._still(dt); this._turn(dt, P, 1.2); if (this.tune.ring && !this._rung && this.t >= this.tune.ring) { this._rung = true; const w = this.actor.rig.w; this.emit('ring', { pos: (w.offBlade || w.weapon).tip }); } wantGlow = 0.2 + 0.5 * Math.min(1, this.t / 2); if (this.m.done) this._guard(0.7); break;
      case 'guard': {
        this._turn(dt, P, this.tune.turn * this.wits.turn);
        // kept out of reach of everything it has for a while, it rushes in (a fight is not waited out at a distance)
        this.farT = dist > this._farReach() + 0.5 ? (this.farT || 0) + dt : this.rushing ? this.farT : 0; if (this.farT > CHARGE_AFTER) this.rushing = true; const rush = !!this.rushing;      // (once it rushes, it rushes until it strikes)
        // close to striking distance, give ground a little if crowded
        if (dist > pref + 0.25) this._move(dt, P, (rush ? Math.max(this.tune.walk[1] * 2.2, 5.2 * (this.S / 1.5)) : (dist > pref + 3 ? this.tune.walk[1] : this.tune.walk[0]) * this.wits.walk), pref); else if (dist < pref - 1.0) this._move(dt, [this.root.pos[0] - dx, 0, this.root.pos[2] - dz], 1.1, 0); else this._still(dt);
        this.wait -= dt * (this.slowT > 0 ? 0.6 : 1);
        if (this.lifeStage > this.phase) { this._surge(); break; }
        if (rush && Math.abs(rel) < 0.9) { const def = this._pick(dist); if (def) { this.farT = 0; this.rushing = false; this.tally.charge++; this._string(def, 0, null, true); break; } }      // (it comes in swinging: the first blow gathered as a chained one is, no ground given)
        if (this.wait <= 0 && Math.abs(rel) < 0.5) { const def = this._pick(dist); if (def) this._string(def); }
        else if (this.clangs >= 2 && this.wait > 0.2) this.wait = 0.2;                                         // hammering on its guard only hurries the answer
        break;
      }
      case 'parrying': {
        // its guard stops a swing, but stopping swings is not what it is there for: the time to its next pattern runs on while it
        // blocks, and a second swing on its guard is answered out of the block itself — whoever stands hammering on it is struck
        this._turn(dt, P, Math.max(2, this.tune.turn)); this.wait -= dt;
        if (dist > pref + 0.2) this._move(dt, P, this.tune.walk[0] * 1.2, pref); else this._still(dt);      // (it comes on behind its guard: nobody stands outside its reach and hammers on it)
        if ((this.clangs >= 2 || this.wait <= 0) && this.t > 0.14 && Math.abs(rel) < 0.8 && this.lifeStage <= this.phase) { const def = this._pick(dist); if (def) { this._string(def, 0, null, true); break; } }
        if (this.m.done) this._guard(Math.min(this.wait, 0.3), 0.2); break;
      }
      case 'flinch': this._turn(dt, P, 1); this._still(dt); if (this.m.done) this._guard(0.7, 0.2); break;
      case 'recovering': this._turn(dt, P, 1.6); this._still(dt); if (this.m.done) this._guard((0.45 + Math.random() * 0.6) * this.wits.wait, 0.2); break;
      case 'blow': {
        const c = this.m.clip, t = this.m.t + dt, tp = this.m.t, mk = c.marks[this.sk], b = mk.b, opening = this.sk === 0 && this.backGoal > 0;
        this.blow = b; this.blowName = mk.name; this.resolved = !!mk.resolved;
        // it follows the pilgrim round while it gathers; once it lets go, the line of the blow is set
        if (t < mk.tRelease - 0.05) this._turn(dt, P, (t < mk.tWind ? 2.4 : 1.2) * (this.tune.turn / 2.6) * this.wits.turn);      // (as fast as it is nimble: a slow one can be stepped round while it gathers)
        if (t >= mk.tWind - 0.08 && t < mk.tRelease) { wantTense = 1; wantGlow = 1.15; } else if (t < mk.tHit) wantGlow = 0.85;
        this.vel = [0, 0, 0];
        // a pace is given up as the first blow is gathered…
        if (opening) { const u = (x) => smooth((x - 0.04) / 0.5); this._advance(-(u(t) - u(tp)) * this.backGoal); if (!mk.back && t > 0.05) { mk.back = true; this.feet.R.force = 1; } }
        if (!mk.told && t >= mk.tWind) { mk.told = true; this.emit('tell', { blow: b, name: mk.name, from: b.from, red: !b.parry, heavy: !!b.heavy, pos: this.bladePoint(b.from === 'body' ? 0.05 : 0.62) }); }
        if (!mk.stepped && b.step && t >= mk.tRelease - 0.05) { mk.stepped = true; this.feet[b.step].force = 1; }
        // …and the body is carried forward through each strike as far as it takes to reach the pilgrim — after them, if they draw
        // back while it strikes, up to CHASE beyond the blow's own lunge — but never into them. Gathering, it keeps them in reach.
        const l0 = mk.tRelease - 0.02, l1 = mk.tHit + 0.05, rch = b.reach * (this.S / 1.5), keep = rch + b.lunge + 0.6;
        if (!b.pin && t < l0 && dist > keep) this._advance(Math.min(dist - keep, this.tune.walk[1] * this.wits.walk * 1.15 * dt));
        if (t > l0 && mk.lunged < 1) {
          if (mk.lunged === 0) { mk.goal = b.pin ? 0 : Math.max(b.lunge * 0.4, Math.min(b.lunge + 1.0, dist - (rch - 0.4))); mk.moved = 0; }      // (pin: struck where it is — on its knees, say — and never carried after the pilgrim)
          else if (!b.pin) mk.goal = Math.max(mk.goal, Math.min(b.lunge + 1.0 + CHASE * (this.S / 1.5), mk.moved + dist - (rch - 0.4)));
          const u = smooth((t - l0) / (l1 - l0)); mk.lunged = u;
          const step = Math.min(mk.goal * u - mk.moved, 11 * dt, Math.max(0, dist - (b.gap ?? this.tune.gap) * (this.S / 1.5) - 0.3));
          if (step > 0) { this._advance(step); mk.moved += step; }
        }
        this.trailOn = t > mk.tRelease && t < mk.tHit + 0.14 && b.from !== 'body';
        if (!mk.whooshed && t > mk.tRelease) { mk.whooshed = true; this.emit('whoosh', { blow: mk.name, heavy: !!b.heavy }); }
        if (!mk.resolved && t >= mk.tHit) {
          mk.resolved = true; this.resolved = true;
          // does it find the pilgrim?
          const along = dx * f[0] + dz * f[2], lat = dx * f[2] - dz * f[0], reach = b.reach * (this.S / 1.5), bodyTop = pl.h + 1.75;
          let hit = dist <= reach && (b.arc >= 3 || along > -0.3) && pl.h < b.band[1] && bodyTop > b.band[0];      // (arc ≥ 3: a ring — a stamp, a toll — reaches behind it too)
          if (hit) hit = b.arc < 0.5 ? Math.abs(lat) < 0.5 + 0.32 + (along < 1.2 ? 0.2 : 0) : Math.abs(Math.atan2(lat, along)) <= b.arc;
          const why = dist > reach ? 'range' : (pl.h >= b.band[1] ? 'leap' : 'side'), last = this.sk >= c.marks.length - 1;
          result = { blow: b, name: mk.name, hit, near: dist <= reach + 1.4, reason: hit ? null : why, last, first: this.si === 0 && this.sk === 0, power: b.power, held: !!mk.held };
          if (b.slam) { const tp = b.slamAt === 'footR' ? this.feet.R.pos : b.slamAt && b.slamAt.startsWith('foot') ? this.feet.L.pos : this.bladePoint(1); result.slam = { pos: [tp[0], this.ground(tp[0], tp[2], this.root.pos[1]), tp[2]], r: reach, power: b.power, kind: b.slam }; }      // (slamAt: 'footL' | 'footR' — a stamp lands where the foot does)
        }
        // a rank that runs patterns together goes on from where this one ended, without a breath between
        if (mk.resolved && this.sk >= c.marks.length - 1 && !mk.chainAsked && t >= mk.tDone - 0.04) { mk.chainAsked = true; const nx = this._follow(b, dist, rel); if (nx) { const n = (this.chainN || 0) + 1; this._string(nx, 0, (b.keys[5] && KEYS[b.keys[5]]) || null, true); this.chainN = n; this.tally.chain++; break; } }
        if (this.tune.retreat && mk.resolved && this.sk >= c.marks.length - 1 && t >= mk.tDone - 0.1) { const u = (x) => smooth((x - (mk.tDone - 0.1)) / 0.34); this._advance(-(u(t) - u(tp)) * this.tune.retreat * (this.S / 1.5)); if (!mk.hop) { mk.hop = true; this.feet.L.force = 1; } }   // (a nimble one springs back out of reach)
        if (mk.resolved && t >= mk.tDone && this.sk < c.marks.length - 1) { this.sk++; this.si++; this.outcome = null; }
        else if (this.m.done) this._guard((0.45 + Math.random() * 0.8) * this.wits.wait, 0.2);
        break;
      }
      case 'thrown': {   // reeling from a parry: then on to the next blow of the pattern, gathered from where the sword was thrown
        this._still(dt); this._turn(dt, P, 0.8);
        if (this.t > 0.44 * this.wits.thrown) { const d = this.def; if (d && this.si < d.blows.length - 1) this._string(d, this.si + 1, KEYS[this.blow.thrown]); else this._guard(0.5 * this.wits.wait, 0.24); }
        break;
      }
      case 'open': case 'broken': {
        this._still(dt); this._turn(dt, P, 0.4); wantGlow = 0.12 + 0.1 * Math.random();
        if (!this.dazed && this.m.done) { this.dazed = true; this._play(C.dazed, 0.4); }
        if (this.t >= this.openFor) { if (this.lifeStage > this.phase) this._surge(); else { this._go('recovering'); this._play(C.recover, 0.16); this.emit('recover', {}); } }
        break;
      }
      case 'doomed': this._still(dt); wantGlow = 0.6 * Math.random(); break;
      case 'surge': {   // between stages: it sinks onto its sword, the fire in it gathers — then it is thrown open with a roar, and rises changed
        this._still(dt); wantGlow = this.t < 1.5 ? 0.6 + 1.5 * (this.t / 1.5) + 0.25 * Math.sin(this.time * 31) : 1.2 + 1.2 * Math.max(0, 1 - (this.t - 1.5) / 0.9);
        if (!this.blasted && this.t > 1.5) { this.blasted = true; this.jolt.kick(J_HY, 1.2); this.emit('blast', { phase: this.phase }); }
        if (this.t > 1.9) this._turn(dt, P, 2);
        if (this.m.done) this._guard(0.3, 0.2);
        break;
      }
      case 'return': {
        const d = this._move(dt, this.home, 1.5, 0.1); this._turn(dt, d > 0.6 ? this.home : [this.home[0] + Math.sin(this.homeYaw) * 9, 0, this.home[2] + Math.cos(this.homeYaw) * 9], 2.2);
        this.hp = Math.min(this.hpMax, this.hp + this.hpMax * dt * 0.25);
        if (d < 0.2 && Math.abs(wrap(this.homeYaw - this.root.yaw)) < 0.08) { this._go('kneeling'); this._play(C[this.tune.down], 0.25); this.emit('kneel'); }
        break;
      }
      case 'kneeling': this._still(dt); if (this.m.done) { this._go('dormant'); this._play(C[this.tune.post], 0.2); this.hp = this.hpMax; this.phase = 1; this.poise = 0; } break;
    }
    if (this.turned !== this.time && this.yawV) { this.yawV *= Math.max(0, 1 - dt * 9); this.root.yaw += this.yawV * dt; }
    this.tense += (wantTense - this.tense) * Math.min(1, dt * 10); this.glow += (wantGlow - this.glow) * Math.min(1, dt * 9);
    this._show(dt); this._cloth(dt); this.actor.update(dt);
    return result;
  }
  /** Where the threat stands (for the rules, and for a sparring bot): null, or { dir, t (0..1 to impact), parry, block, key (the swing that meets it head-on), keys (every swing that turns it), eta (s to arrival), released (it has been let go), strike (s from letting go to arriving), hold (0..1 through the wind-up's pause) }. */
  get threat() {
    if (this.state !== 'blow' || !this.m.clip.marks) return null; const mk = this.m.clip.marks[this.sk]; if (!mk || mk.resolved) return null;
    const t = this.m.t, b = mk.b, t0 = mk.tStart + (mk.tWind - mk.tStart) * 0.5; if (t < t0) return null;
    return { dir: b.from, t: Math.min(1, (t - t0) / (mk.tHit - t0)), parry: !!(b.parry && b.parry.length), block: !!b.block, key: b.parry ? b.parry[0] : null, keys: b.parry || [], eta: mk.tHit - t, released: t >= mk.tRelease, strike: mk.tHit - mk.tRelease,
      hold: Math.max(0, Math.min(1, (t - mk.tWind) / (mk.tRelease - mk.tWind))) };
  }
  /** The pattern in progress: null, or { n, i, marks: [...how each blow so far was met] }. */
  get stringInfo() { return this.string ? { n: this.string.length, i: this.si, marks: this.marksOut.slice(), coming: false } : null; }
}

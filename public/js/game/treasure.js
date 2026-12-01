// What lies along the road of a run: chests (E opens them) and purses of gold (taken by walking up to them).
// Each is there once per run — opened or taken, it stays so until the next run begins or this one is walked again.
// What a chest holds is in data.js (TREASURE); what gold is worth follows the run's number (RULES.chestGold).
//
// The models come from assets/props/treasure.* — `chest_body`, `chest_lid` (its origin on the hinge, the hinge along
// its x) and `purse`; the asset may say where the hinge sits and how far the lid opens (props.chest: { hinge, open° }),
// and may carry a material named `chest_glow` (the light that spills out when the lid lifts). Without the asset nothing
// is placed.
import * as THREE from 'three';
import { game } from './state.js';
import { hud } from './bus.js';
import { TREASURE, SECRETS, GROUPS, RULES, ITEMS, ITEM } from './data.js';
import { L, t } from './lang.js';      // (what it tells the pilgrim is said in their language)
import { SUNLESS } from './actor.js';

const GOLD = [10, 7.4, 2.6];
const smooth = (u) => { u = Math.min(1, Math.max(0, u)); return u * u * (3 - 2 * u); };
/** A lid thrown open: fast, a little past where it rests, and back. */
const lift = (u) => { u = Math.min(1, Math.max(0, u)); const e = 1 - Math.pow(1 - u, 3); return e + 0.07 * Math.sin(Math.PI * Math.min(1, u * 1.15)) * (1 - u); };

export class Treasure {
  /** o: { lib (ActorLib), scene, sfx, sparks, ground(x, z, yHint) → y, toast(text, sub), blockers (the walker's list of things in the way) } */
  constructor(o) {
    this.o = o; this.items = []; this.near = null; this.ready = false;
    this._m = new THREE.Matrix4(); this._l = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._v = new THREE.Vector3(); this._one = new THREE.Vector3(1, 1, 1);
    game.on('blood', () => this.reset()); game.on('reset', () => this.reset());
    this._load();
  }
  async _load() {
    const { lib, scene, ground } = this.o;
    this._hidden();                                                       // (the hidden finds are shown with the items' own models: they need nothing else)
    if (!(await lib.loadSet('props/treasure')) || !lib.has('chest_body') || !lib.has('purse')) { this.ready = true; return; }
    const info = lib.propInfo('chest') || {}; this.hinge = info.hinge || [0, 0.42, -0.25]; this.openMax = Math.abs(info.open || 105) * Math.PI / 180;      // (the asset gives the angle signed about its hinge axis: the lid's front lifts)
    for (const def of TREASURE) {
      const set = lib.lightSet(false), y = ground(def.at[0], def.at[2], def.at[1] + 0.2) + 0.012, pos = new THREE.Vector3(def.at[0], y, def.at[2]),      // (the paving that is drawn stands a finger above the ground that is walked on)
        it = { def, kind: def.kind, set, pos, yaw: (def.yaw || 0) * Math.PI / 180, lightT: Math.random() * 0.4, shown: true, t: 0 };
      if (def.kind === 'chest') {
        it.body = lib.build('chest_body', set, true); it.lid = lib.build('chest_lid', set, true); if (!it.body || !it.lid) continue;
        it.openTo = Math.min(this.openMax, (def.open ?? 80) * Math.PI / 180);      // (a lid thrown right back reaches a hand's breadth behind the chest: against a wall it stops at eighty degrees)
        scene.add(it.body); scene.add(it.lid); it.groups = [it.body, it.lid];
        if (this.o.blockers) this.o.blockers.push({ x: pos.x, z: pos.z, r: 0.44, y: pos.y - 0.4, top: pos.y + 0.75 });      // a chest is in the way, like anything else
        it.glow = []; it.bed = []; const bedMat = info.bed || 'chest_bed';
        for (const g of it.groups) for (const c of g.children) { if (c.material.name === 'chest_glow' && c.material.uniforms.uEmit) it.glow.push({ m: c.material, base: c.material.uniforms.uEmit.value }); if (c.material.name === bedMat || c.material.name === 'chest_glow') it.bed.push(c); }      // (the hoard — the bed and the coins on it: gone once the chest has been emptied)
      } else {
        it.yaw = (def.id.charCodeAt(def.id.length - 1) * 2.399) % (2 * Math.PI);      // each purse lies its own way
        it.body = lib.build('purse', set, true); if (!it.body) continue; scene.add(it.body); it.groups = [it.body]; it.scale = new THREE.Vector3(1.5, 1.5, 1.5);      // (a fat purse: it has to be seen from across a courtyard)
      }
      lib.light(set, pos, 1); it.dark = set.uVis.value <= SUNLESS; if (it.dark) for (const g of it.groups) for (const c of g.userData.casters) c.visible = false; this.items.push(it);      // (in a sunless room a chest casts no sun shadow: see Actor._shade)
    }
    this.ready = true; this.reset();
  }
  /**
   * The citadel's hidden things (SECRETS): a sword planted in the ground, a shield leaned on a tree, or nothing to be seen
   * at all — an altar, a tomb, a well that answers to E. Found once, they are not there again.
   */
  _hidden() {
    const { lib, scene, ground } = this.o; this.hidden = [];
    for (const def of SECRETS) {
      const item = ITEM[def.item || def.shows]; if (!item) continue;      // (shows: a token of a set — seen as that item's model, but it gives nothing by itself)
      const y = ground(def.at[0], def.at[2], def.at[1] + 0.2), h = { def, item, kind: 'hidden', pos: new THREE.Vector3(def.at[0], y, def.at[2]), yaw: (def.yaw || 0) * Math.PI / 180, found: game.isFound(def.id), glintT: 1 + Math.random() * 2, lightT: 0, shown: true, grp: null };
      if (def.show !== 'none' && !h.found) {
        const look = lib.itemLook(item), info = lib.itemInfo(look.model) || {}; h.set = lib.lightSet(false); h.grp = lib.build('item/' + look.model, h.set, true, look.skin);
        if (h.grp) {
          scene.add(h.grp); lib.light(h.set, h.pos, 1); h.dark = h.set.uVis.value <= SUNLESS;
          const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
          if (def.show === 'planted') {          // point down, a third of the blade in the ground, leaning a little (a club: more)
            const len = info.length || 0.9, lean = def.lean ?? 0.17; h.top = len * 0.64 * Math.cos(lean);
            q.setFromEuler(e.set(Math.PI - lean, h.yaw, 0, 'YXZ')); m.compose(new THREE.Vector3(h.pos.x, y + h.top, h.pos.z), q, new THREE.Vector3(1, 1, 1));
          } else if (def.show === 'laid') {        // flat on the ground, one edge sunk in it
            h.top = 0.2; q.setFromEuler(e.set(-Math.PI / 2 + 0.16, h.yaw, 0, 'YXZ')); m.compose(new THREE.Vector3(h.pos.x, y + 0.05, h.pos.z), q, new THREE.Vector3(1, 1, 1));
          } else {                                 // on its edge, tipped back against whatever is behind it
            h.top = 0.42; q.setFromEuler(e.set(-0.34, h.yaw, 0, 'YXZ')); m.compose(new THREE.Vector3(h.pos.x, y + 0.36, h.pos.z), q, new THREE.Vector3(1, 1, 1));
          }
          this._put(h.grp, m);
        }
      }
      this.hidden.push(h);
    }
  }
  _hide(h) { if (h.grp) { h.grp.visible = false; for (const c of h.grp.userData.casters) c.visible = false; } }
  /** E at a hidden thing: take it, or pay the well and see. */
  _find(h) {
    const d = h.def, sfx = this.o.sfx, toast = this.o.toast, at = [h.pos.x, h.pos.y + (h.top || 0.9), h.pos.z];
    if (d.cost) {
      if (game.gold < d.cost) { if (sfx.deny) sfx.deny(); toast(t('well.short'), t('well.cost', { n: d.cost })); return; }
      game.addGold(-d.cost); const n = game.wish(); if (sfx.coins) sfx.coins(0.5);
      if (!(Math.random() < d.chance || n >= d.pity)) { const left = d.pity - n; toast(t('well.say.' + (n % 4)), left > 0 ? t('well.pity', { n: left }) : ''); return; }
    }
    h.found = true; game.find(d.id); if (d.item) game.grant(h.item.id); this._hide(h);
    this._glints(at, 30); const sp = this.o.sparks; if (sp) sp.flash(at, 'ring', d.group ? [3, 9, 8] : GOLD, { size: 0.3, grow: 6, life: 0.6, alpha: 0.5, light: false });
    if (sfx.toll) sfx.toll(0, false, 0.4); else if (sfx.coins) sfx.coins(1);
    if (d.group) return this._token(d);
    toast(t('found.item', { name: L.item(h.item).name }), t('found.item.sub'));
  }
  /** One of a set of tokens found (GROUPS): how many are left — and, with the last, what they were all for. */
  _token(d) {
    const G = GROUPS[d.group], all = SECRETS.filter((s) => s.group === d.group), got = all.filter((s) => game.isFound(s.id)).length, toast = this.o.toast;
    if (got < all.length) return toast(t('token.' + d.group, { n: got, of: all.length }), t('token.' + d.group + '.sub'));
    const it = ITEM[G.reward]; if (it && game.grant(it.id)) toast(t('found.item', { name: L.item(it).name }), t('token.' + d.group + '.done'));
  }
  /** Put every chest and purse in the state the save says: taken ones stay open / gone. */
  reset() {
    for (const h of this.hidden || []) { const f = game.isFound(h.def.id); if (f !== h.found) { h.found = f; if (h.grp) { h.grp.visible = !f; for (const c of h.grp.userData.casters) c.visible = !f; } } }      // (a save begun anew hides them again)
    for (const it of this.items) {
      it.taken = game.isTaken(it.def.id); it.opening = null; it.t = 0;
      if (it.kind === 'chest') { it.angle = it.taken ? it.openTo : 0; it.lit = it.taken ? 0.12 : 0; this._pose(it); } else { it.gone = it.taken; this._pose(it); }
    }
  }
  _put(grp, m) { grp.matrix.copy(m); grp.matrixWorld.copy(m); grp.matrixWorldNeedsUpdate = true; for (const ch of grp.children) ch.matrixWorld.copy(m); for (const c of grp.userData.casters) c.matrixWorld.copy(m); }
  _pose(it) {
    const m = this._m.compose(it.pos, this._q.setFromAxisAngle(this._v.set(0, 1, 0), it.yaw), it.scale || this._one); this._put(it.body, m);
    if (it.kind === 'chest') {
      const h = this.hinge, l = this._l.makeRotationX(-it.angle).setPosition(h[0], h[1], h[2]); l.premultiply(m); this._put(it.lid, l);
      for (const g of it.glow) g.m.uniforms.uEmit.value = g.base * it.lit;
      const full = !it.taken || (it.opening && it.opening.t < 0.95); for (const c of it.bed) c.visible = full;
    }
    this._show(it, it.shown);
  }
  _show(it, on) { it.shown = on; const v = on && !(it.kind === 'purse' && it.gone); for (const g of it.groups) { g.visible = v; for (const c of g.userData.casters) c.visible = v && !it.dark; } }

  /**
   * P: where the pilgrim stands ({x, y, z}), yaw: the way they look, can: are their hands free (walking, not fighting).
   * Sets `hud.prompt` when a chest is within reach, and `this.near` to that chest.
   */
  update(dt, P, yaw, can, canFight = false) {
    if (!this.ready) return; this.near = null; let best = 2.3; const { lib } = this.o, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    // the hidden things: nothing marks them but the thing itself, and a glint now and then
    { const mood = this.o.mood ? this.o.mood() : 'dusk'; let hb = 9;
      for (const h of this.hidden || []) {
        if (h.found) continue; const dx = h.pos.x - P.x, dz = h.pos.z - P.z, d = Math.hypot(dx, dz), level = Math.abs(h.pos.y - P.y) < 2.6;
        if (h.grp) { const on = d < 120; if (on !== h.shown) { h.shown = on; h.grp.visible = on; for (const c of h.grp.userData.casters) c.visible = on && !h.dark; } if (on && (h.lightT -= dt) <= 0) { h.lightT = 0.7; lib.light(h.set, h.pos, 0.7); }
          const ill = game.perk('illusory'); if (on && d < (ill ? 75 : 40) && d > 1.5 && (h.glintT -= dt) <= 0) { h.glintT = (ill ? 1.1 : 2.6) + Math.random() * (ill ? 0.8 : 2); const sp = this.o.sparks; if (sp) sp.flash([h.pos.x, h.pos.y + (h.top || 0.5) * 0.8, h.pos.z], 'glint', GOLD, { size: 0.2 * Math.max(0.6, Math.min(2, d / 5)), grow: 1.5, life: 0.55, alpha: 0.8, light: false }); } }
        if (h.def.when && h.def.when !== mood) continue;
        // (in a fight the view is held on the foe, so the pilgrim cannot turn to it: there, being within reach is enough)
        const reach = (h.def.reach || 2.0) + (canFight ? 0.5 : 0); if ((can || (canFight && h.def.inFight)) && level && d < reach && d < hb && (canFight || d < 1.0 || (dx * fx + dz * fz) / d > 0.2)) { hb = d; this.near = h; }
      }
      if (this.near) { hud.prompt = { key: 'E', text: this.near.def.do, en: this.near.def.do_en }; best = 0; } }
    for (const it of this.items) {
      const dx = it.pos.x - P.x, dz = it.pos.z - P.z, d = Math.hypot(dx, dz), level = Math.abs(it.pos.y - P.y) < 2.4, on = d < 110;
      if (on !== it.shown) this._show(it, on); if (!on) continue;
      if ((it.lightT -= dt) <= 0) { it.lightT = 0.6; lib.light(it.set, it.pos, 0.6); }
      // what has not been taken catches the light now and then: gold is found by its glint, not by a mark on the screen
      const ill = game.perk('illusory'); if (!it.taken && d < (ill ? 60 : 34) && d > 1.2 && (it.glintT = (it.glintT ?? 1 + Math.random() * 3) - dt) <= 0) { it.glintT = (it.kind === 'purse' ? 2.4 : 4.2) * (ill ? 0.45 : 1) + Math.random() * 1.6; const sp = this.o.sparks; if (sp) sp.flash(it.kind === 'purse' ? [it.pos.x, it.pos.y + 0.09, it.pos.z] : this._lock(it), 'glint', GOLD, { size: (it.kind === 'purse' ? 0.2 : 0.16) * Math.max(0.5, Math.min(1.6, d / 4)), grow: 1.5, life: 0.5, alpha: 0.75, light: false }); }
      if (it.kind === 'chest') {
        if (it.opening) this._opening(it, dt);
        else if (it.taken && it.lit > 0.12) { it.lit = Math.max(0.12, it.lit - dt * 0.5); this._pose(it); }     // the light inside dies down once it is empty
        else if (!it.taken && can && level && d < best && (d < 0.9 || (dx * fx + dz * fz) / d > 0.35)) { best = d; this.near = it; }
      } else if (!it.gone) {
        if (it.rise) { it.rise.t += dt; const u = it.rise.t / 0.28; it.pos.y = it.rise.y + 0.5 * smooth(u); this._pose(it); if (u >= 1) { it.gone = true; it.pos.y = it.rise.y; it.rise = null; this._show(it, it.shown); } }
        else if (can && level && d < 1.35) this._purse(it);
      }
    }
    if (this.near && this.near.kind !== 'hidden') hud.prompt = { key: 'E', text: '打开', en: 'Open' };
  }
  /** E: open the chest in front of the pilgrim, if there is one. Returns whether there was. */
  interact() {
    const it = this.near; if (it && it.kind === 'hidden') { this.near = null; this._find(it); return true; }
    if (!it || it.taken || it.opening) return false;
    it.opening = { t: 0, paid: false }; it.taken = true; game.take(it.def.id); this.near = null;
    if (this.o.sfx.chest) this.o.sfx.chest(); return true;
  }
  _opening(it, dt) {
    const o = it.opening; o.t += dt; it.angle = it.openTo * lift(o.t / 0.75); it.lit = smooth(o.t / 0.5); this._pose(it);
    if (!o.paid && o.t >= 0.34) { o.paid = true; this._pay(it); }
    if (o.t >= 1.6) { it.opening = null; it.angle = it.openTo; this._pose(it); }
  }
  _lock(it) { const s = Math.sin(it.yaw), c = Math.cos(it.yaw); return [it.pos.x + s * 0.29, it.pos.y + 0.3, it.pos.z + c * 0.29]; }
  /** What the worn gear adds to gold found along the road (a scavenger's hat, a lucky ring). */
  _luck(what) { const g = game.perk('goblin'), r = game.perk('rng'), k = game.perk('keys'), m = what === 'chest' ? game.perk('mimic') : null; return (1 + (g ? g[what] : 0)) * (1 + (r ? r.gold : 0)) * (1 + (k ? k.gold : 0)) * (m ? m.gold : 1); }
  _mouth(it) { const s = Math.sin(it.yaw), c = Math.cos(it.yaw); return [it.pos.x + s * 0.05, it.pos.y + 0.45, it.pos.z + c * 0.05]; }
  _glints(at, n) { const sp = this.o.sparks; if (!sp) return; sp.burst(at, [0, 1, 0], n, GOLD, { speed: 2.2, spread: 0.7, life: 0.9, size: 1.0, gravity: 3.2 }); sp.flash(at, 'burst', [GOLD[0] * 0.6, GOLD[1] * 0.6, GOLD[2] * 0.6], { size: 0.35, grow: 1.8, life: 0.22 }); }
  /** What the opened chest gives. */
  _pay(it) {
    const d = it.def, blood = game.blood, worth = d.worth ?? 1, sfx = this.o.sfx, gold = (k = 1) => Math.max(10, Math.round(RULES.chestGold(blood) * worth * k * (0.85 + 0.3 * Math.random()) * this._luck('chest') / 10) * 10);
    this._glints(this._mouth(it), 26);
    { const m = game.perk('mimic'); if (m && this.o.bite && Math.random() < m.bite) this.o.bite(m.cut); }      // (the ring was warned about: some chests bite)
    const give = (n) => { game.addGold(n); if (sfx.coins) sfx.coins(1); this.o.toast(t('b.gold', { n }), t('b.chest')); };
    if (d.holds === 'potion') {
      if (game.addPotion(1)) { if (sfx.cast) sfx.cast('heal'); this.o.toast(t('b.draught'), t('b.draught.sub', { n: game.potions })); const n = gold(0.4); game.addGold(n); return; }
      return give(gold(1.6));                                                  // no room for another draught: gold instead
    }
    if (d.holds === 'item') {
      // something not yet owned, of a worth that suits the run: the dearest of what the run's number allows
      const top = Math.min(5, blood + 1), pool = ITEMS.filter((i) => !game.owned(i.id) && i.tier >= 1 && i.tier <= top).sort((a, b) => b.tier - a.tier || b.price - a.price), best = pool.filter((i) => i.tier === (pool[0] && pool[0].tier));
      const pick = best.length ? best[Math.floor(Math.random() * best.length)] : null;
      if (pick && game.grant(pick.id)) { if (sfx.coins) sfx.coins(0.6); this.o.toast(L.item(pick).name, t('b.toPack')); return; }
      return give(gold(1.5));
    }
    give(gold(1));
  }
  _purse(it) {
    const n = Math.max(10, Math.round(RULES.purseGold(game.blood) * (it.def.worth ?? 1) * (0.8 + 0.4 * Math.random()) * this._luck('purse') / 10) * 10);
    it.taken = true; game.take(it.def.id); game.addGold(n); it.rise = { t: 0, y: it.pos.y };
    this._glints([it.pos.x, it.pos.y + 0.15, it.pos.z], 12); if (this.o.sfx.coins) this.o.sfx.coins(0.7); this.o.toast(t('b.gold', { n }), t('b.purse'));
  }
}

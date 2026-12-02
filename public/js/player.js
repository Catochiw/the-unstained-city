// First-person walker: capsule against a BVH of the collision mesh. Pointer-lock look, with drag-to-look as a fallback.
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';

const R = 0.32, EYE = 1.68, WALK = 3.1, RUN = 6.4;
// In a fight (dashOn) the pilgrim keeps to a duelling pace: a walk at DUEL of its speed and no run — a blow is not outwalked,
// it is met (a parry, a block) or slipped (the quick step, which tires when it is leaned on: a third within FAG s waits longer).
const DUEL = 0.4, FAG = 1.6;

export class Player {
  constructor(camera, dom, collideGeometry) {
    this.cam = camera; this.dom = dom;
    this.bvh = new MeshBVH(collideGeometry, { maxLeafTris: 8 });
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.yaw = 0; this.pitch = 0;
    this.onGround = false; this.fly = false; this.keys = new Set(); this.locked = false; this.enabled = false;
    this.stick = null;      // a controller's left stick while it leans, { f, s } in -1…1 (gamepad.js): how far, not only which way
    this.safe = new THREE.Vector3(); this.safeT = 0; this.bob = 0; this.bobAmt = 0; this.stepCb = null;
    // for the duel: bodies that cannot be walked through, a quick side / back step on Space, a view that keeps to a foe
    this.blockers = []; this.dashOn = false; this.dash = null; this.dashCool = 0; this.lock = null; this.kick = new THREE.Vector3(); this.slow = 1; this.dashCb = null;
    this._seg = new THREE.Line3(); this._box = new THREE.Box3(); this._a = new THREE.Vector3(); this._b = new THREE.Vector3(); this._d = new THREE.Vector3();
    this._ray = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));
    addEventListener('keydown', (e) => {
      if (!this.enabled) return;
      if (e.code === 'Space' && !e.repeat && this.dashOn && !this.fly) this.tryDash();
      this.keys.add(e.code); if (e.code === 'KeyF' && e.altKey) this.fly = !this.fly; if (e.code === 'Space' || e.code === 'Tab') e.preventDefault();
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    dom.addEventListener('click', () => { if (this.enabled && !this.locked && dom.requestPointerLock) { try { const p = dom.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch { /* fallback to drag look */ } } });
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === dom; });
    let drag = false;
    dom.addEventListener('mousedown', () => { drag = true; }); addEventListener('mouseup', () => { drag = false; });
    addEventListener('mousemove', (e) => {
      if (!this.enabled || !(this.locked || drag) || this.lock) return;
      const k = 0.0021 * (this.sens ?? 1); this.yaw -= e.movementX * k; this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch - e.movementY * k));
    });
  }
  /** Space with a sideways or backward key held: a quick step out of the way instead of a leap. (way: { sx, back } given
   *  outright — touch.js's button steps the stick's way, else back — instead of read from the keys.) */
  tryDash(way = null) {
    const k = this.keys, sx = way ? way.sx : (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0), back = way ? way.back : k.has('KeyS') ? 1 : 0, fwd = way ? 0 : k.has('KeyW') ? 1 : 0;
    if ((!sx && !back) || fwd || !this.onGround || this.dashCool > 0) return false;
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw); let wx = cy * sx + sy * back, wz = -sy * sx + cy * back; const l = Math.hypot(wx, wz); wx /= l; wz /= l;
    const now = this.clock || 0; this.dashes = (this.dashes || []).filter((t) => now - t < FAG); this.dashes.push(now);
    this.dash = { t: 0, dur: 0.24, x: wx, z: wz }; this.dashCool = this.dashes.length >= 3 ? 0.9 : 0.55; this.evadeT = 0.3 + (this.evadeMore || 0);      // (evadeMore: something worn that makes the quick step safe a little longer)
    if (this.dashCb) this.dashCb(sx, back); return true;
  }
  /** True for the first part of a dodge step: a blow passing through the body then does not find it. */
  get evading() { return this.evadeT > 0; }      // the quick step, and a breath after it
  place(x, y, z, yaw = 0, pitch = 0) { this.pos.set(x, y, z); this.vel.set(0, 0, 0); this.yaw = yaw; this.pitch = pitch; this.safe.copy(this.pos); this.sync(0); }
  /** Push the capsule out of the world; returns the correction applied. */
  collide() {
    const seg = this._seg, p = this.pos;
    seg.start.set(p.x, p.y + R, p.z); seg.end.set(p.x, p.y + EYE - R + 0.12, p.z);
    this._box.makeEmpty(); this._box.expandByPoint(seg.start); this._box.expandByPoint(seg.end); this._box.min.addScalar(-R); this._box.max.addScalar(R);
    const a = this._a, b = this._b;
    this.bvh.shapecast({
      intersectsBounds: (box) => box.intersectsBox(this._box),
      intersectsTriangle: (tri) => {
        const dist = tri.closestPointToSegment(seg, a, b);
        if (dist < R) { const depth = R - dist; const dir = b.sub(a).normalize(); seg.start.addScaledVector(dir, depth); seg.end.addScaledVector(dir, depth); }
      },
    });
    this._d.set(seg.start.x - p.x, seg.start.y - R - p.y, seg.start.z - p.z);
    p.add(this._d);
    return this._d;
  }
  update(dt) {
    this.clock = (this.clock || 0) + dt;
    if (!this.enabled) return;
    const k = this.keys, st = this.stick, f = st ? st.f : (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0), s = st ? st.s : (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    const run = k.has('ShiftLeft') || k.has('ShiftRight');
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    let wx = -sy * f + cy * s, wz = -cy * f - sy * s; const l = Math.hypot(wx, wz); if (l > 1) { wx /= l; wz /= l; }
    if (this.fly) {
      const sp = (run ? 40 : 12); const up = (k.has('Space') || k.has('KeyE') ? 1 : 0) - (k.has('KeyQ') || k.has('KeyC') ? 1 : 0);
      const cp = Math.cos(this.pitch), spi = Math.sin(this.pitch);
      this.pos.x += (-sy * f * cp + cy * s) * sp * dt; this.pos.z += (-cy * f * cp - sy * s) * sp * dt; this.pos.y += (f * spi + up) * sp * dt;
      this.vel.set(0, 0, 0); this.sync(dt); return;
    }
    const speed = (run && !this.dashOn ? RUN : WALK) * this.slow * (this.dashOn ? DUEL : 1), acc = this.onGround ? 12 : 3;
    this.dashCool -= dt; this.evadeT = (this.evadeT || 0) - dt;
    if (this.dash) {
      const d = this.dash; d.t += dt; const u = d.t / d.dur, v = 6.4 * (1 - u * u * 0.75);      // a pace to the side, not a leap: the foe stays within reach of the answer
      this.vel.x = d.x * v; this.vel.z = d.z * v; if (u >= 1) this.dash = null;
    } else {
      this.vel.x += (wx * speed - this.vel.x) * Math.min(1, acc * dt); this.vel.z += (wz * speed - this.vel.z) * Math.min(1, acc * dt);
      if (this.onGround && k.has('Space') && this.dashCool <= 0.3) { this.vel.y = 4.4; this.onGround = false; }
    }
    if (this.kick.lengthSq() > 1e-4) { this.vel.x += this.kick.x; this.vel.z += this.kick.z; this.kick.set(0, 0, 0); }
    const steps = 4, h = dt / steps;
    let grounded = false;
    for (let i = 0; i < steps; i++) {
      this.vel.y -= 16 * h;
      this.pos.addScaledVector(this.vel, h);
      for (const b of this.blockers) { const bx = this.pos.x - b.x, bz = this.pos.z - b.z, bd = Math.hypot(bx, bz), min = b.r + R; if (bd < min && bd > 1e-4 && this.pos.y < b.top && this.pos.y + EYE > b.y) { this.pos.x = b.x + bx / bd * min; this.pos.z = b.z + bz / bd * min; } }
      const d = this.collide();
      if (d.y > Math.abs(h * this.vel.y * 0.25) || (d.y > 1e-5 && d.y > Math.hypot(d.x, d.z) * 0.6)) { grounded = true; this.vel.y = Math.max(this.vel.y, 0) * 0; }
      else if (d.lengthSq() > 1e-10) { const n = d.clone().normalize(); const vn = this.vel.dot(n); if (vn < 0) this.vel.addScaledVector(n, -vn); }
    }
    this.onGround = grounded;
    // stick to stairs and slopes when walking down
    if (!grounded && this.vel.y <= 0 && this.wasGround) {
      // look straight down and step onto whatever is just below; a purely vertical move, so slopes never push back
      this._ray.origin.set(this.pos.x, this.pos.y + 0.45, this.pos.z);
      const hit = this.bvh.raycastFirst(this._ray, THREE.DoubleSide);
      if (hit && hit.distance < 0.45 + 0.34) { this.pos.y = this._ray.origin.y - hit.distance; this.onGround = true; this.vel.y = 0; }
    }
    this.wasGround = this.onGround;
    if (this.onGround) { this.safeT += dt; if (this.safeT > 0.8) { this.safe.copy(this.pos); this.safeT = 0; } }
    if (this.pos.y < -71) { this.pos.copy(this.safe); this.vel.set(0, 0, 0); if (this.onFall) this.onFall(); }
    const hs = Math.hypot(this.vel.x, this.vel.z);
    const prev = this.bob; this.bob += hs * dt * 1.9; this.bobAmt += ((this.onGround ? Math.min(1, hs / WALK) : 0) - this.bobAmt) * Math.min(1, dt * 8);
    if (this.onGround && Math.floor(prev / Math.PI) !== Math.floor(this.bob / Math.PI) && hs > 0.5 && this.stepCb) this.stepCb(run);
    this.sync(dt);
  }
  sync() {
    const b = Math.sin(this.bob * 2) * 0.022 * this.bobAmt - (this.dash ? Math.sin(Math.PI * Math.min(1, this.dash.t / this.dash.dur)) * 0.09 : 0);
    this.cam.position.set(this.pos.x, this.pos.y + EYE + b, this.pos.z);
    this.cam.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    this.cam.updateMatrixWorld(true);
  }
}

// Cloth that hangs from a moving figure (a cloak, a tabard) and things that swing from it (a bell on a chain):
// a small grid of points pulled by gravity, held to each other at fixed distances, pinned along one edge, pushed out
// of the body's limbs. Rebuilt into a mesh every frame and lit like the rest of the figure.
import * as THREE from 'three';

export class Cloth {
  /**
   * o: { lib, scene, set (the figure's light set), mat (material name), def (its definition), cols (points across), rows (points down),
   *      length (m), hem (width at the bottom, m), shadow: bool, lining + liningDef (optional: a second material for its inner face) }
   * anchors are given every frame to update(): world points across the pinned edge (any number ≥ 2; resampled to `cols`).
   */
  constructor(o) { this.t = 0;
    this.o = o; const nx = this.nx = o.cols || 9, ny = this.ny = o.rows || 10, n = nx * ny;
    this.p = new Float32Array(n * 3); this.q = new Float32Array(n * 3); this.init = false; this.len = o.length; this.hem = o.hem;
    this.pos = new Float32Array(n * 3); this.nrm = new Float32Array(n * 4); const uv = new Float32Array(n * 2), aM = new Uint8Array(n * 4), idx = [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; uv[k * 2] = i / (nx - 1); uv[k * 2 + 1] = 1 - j / (ny - 1); aM[k * 4] = 128; aM[k * 4 + 1] = 255 - Math.round(40 * (1 - j / (ny - 1))); aM[k * 4 + 2] = 128; }
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1; idx.push(a, c, b, b, c, d); }
    const g = this.geo = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aN', new THREE.BufferAttribute(this.nrm, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('aM', new THREE.BufferAttribute(aM, 4, true)); g.setIndex(idx);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    this.mesh = new THREE.Mesh(g, o.lib.materials.get(o.mat, o.def, o.set)); this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; o.scene.add(this.mesh);
    // a lined cloth (o.lining: the lining's material name, o.liningDef: its definition): its own stuff is then seen from outside
    // only — the outer face is the front of this grid: the side seen from behind for a cape, from before for anything else —
    // and a second mesh on the same points shows the lining from inside. (The two faces share the materials' uniforms.)
    if (o.lining && o.liningDef) {
      const face = (m, side) => { const f = new THREE.ShaderMaterial({ vertexShader: m.vertexShader, fragmentShader: m.fragmentShader, uniforms: m.uniforms, defines: m.defines, side }); f.alphaToCoverage = m.alphaToCoverage; f.name = m.name; return f; };
      this.mesh.material = face(this.mesh.material, THREE.FrontSide);
      this.lin = new THREE.Mesh(g, face(o.lib.materials.get(o.lining, o.liningDef, o.set), THREE.BackSide)); this.lin.frustumCulled = false; this.lin.matrixAutoUpdate = false; o.scene.add(this.lin);
    }
    this.caster = o.shadow ? o.lib.shadows.addDynamic(g) : null;
    this.pin = new Float32Array(nx * 3);
  }
  set visible(v) { this.mesh.visible = v; if (this.lin) this.lin.visible = v; if (this.caster) this.caster.visible = v; }
  _pins(anchors) {
    // resample the anchor line to one pin per column, evenly by length
    const nx = this.nx, L = [0]; for (let i = 1; i < anchors.length; i++) L.push(L[i - 1] + Math.hypot(anchors[i][0] - anchors[i - 1][0], anchors[i][1] - anchors[i - 1][1], anchors[i][2] - anchors[i - 1][2]));
    const tot = L[L.length - 1] || 1; let s = 0;
    for (let i = 0; i < nx; i++) { const d = tot * i / (nx - 1); while (s < anchors.length - 2 && L[s + 1] < d) s++; const u = (d - L[s]) / Math.max(1e-6, L[s + 1] - L[s]), a = anchors[s], b = anchors[s + 1]; this.pin[i * 3] = a[0] + (b[0] - a[0]) * u; this.pin[i * 3 + 1] = a[1] + (b[1] - a[1]) * u; this.pin[i * 3 + 2] = a[2] + (b[2] - a[2]) * u; }
    this.top = tot;
  }
  /**
   * anchors: world points across the pinned edge; out: unit vector pointing away from the body there (so the cloth starts
   * off hanging clear of it); bodies: [{ a:[x,y,z], b:[x,y,z], r }] capsules to stay out of; groundY; wind: [x,y,z] m/s².
   */
  update(dt, anchors, out, bodies, groundY, wind = [0, 0, 0]) {
    const nx = this.nx, ny = this.ny, p = this.p, q = this.q, seg = this.len / (ny - 1); this._pins(anchors);
    if (!this.init) { for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = (j * nx + i) * 3; p[k] = this.pin[i * 3] + out[0] * 0.02 * j; p[k + 1] = this.pin[i * 3 + 1] - seg * j; p[k + 2] = this.pin[i * 3 + 2] + out[2] * 0.02 * j; } q.set(p); this.init = true; }
    const h = Math.min(dt, 1 / 30), steps = dt > 1 / 45 ? 2 : 1, hh = h / steps;
    for (let st = 0; st < steps; st++) {
      // move: what it was doing, plus gravity and a little wind that grows toward the hem
      for (let j = 1; j < ny; j++) for (let i = 0; i < nx; i++) {
        const k = (j * nx + i) * 3, f = j / (ny - 1), gust = 0.5 + 0.5 * Math.sin(this.t * 1.7 + i * 0.9 + j * 0.4);
        for (let c = 0; c < 3; c++) { const v = (p[k + c] - q[k + c]) * 0.972; q[k + c] = p[k + c]; p[k + c] += v + ((c === 1 ? -9.8 : 0) + wind[c] * f * gust) * hh * hh; }
      }
      for (let i = 0; i < nx; i++) { p[i * 3] = this.pin[i * 3]; p[i * 3 + 1] = this.pin[i * 3 + 1]; p[i * 3 + 2] = this.pin[i * 3 + 2]; }
      // hold the weave together
      for (let it = 0; it < 5; it++) {
        for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
          const k = j * nx + i;
          if (j < ny - 1) this._link(k, k + nx, seg, j === 0);
          if (i < nx - 1) { const w = (this.top + (this.hem - this.top) * (j / (ny - 1))) / (nx - 1); this._link(k, k + 1, w, false, 0.6); }
          if (j < ny - 1 && i < nx - 1 && it < 2) { const w = (this.top + (this.hem - this.top) * ((j + 0.5) / (ny - 1))) / (nx - 1), d = Math.hypot(seg, w); this._link(k, k + nx + 1, d, j === 0, 0.25); this._link(k + 1, k + nx, d, j === 0, 0.25); }
        }
        // stay out of the body and off the ground
        for (let k = nx; k < nx * ny; k++) {
          const x = p[k * 3], y = p[k * 3 + 1], z = p[k * 3 + 2];
          for (const b of bodies) {
            const ax = b.a[0], ay = b.a[1], az = b.a[2], dx = b.b[0] - ax, dy = b.b[1] - ay, dz = b.b[2] - az, l2 = dx * dx + dy * dy + dz * dz || 1e-6;
            let u = ((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / l2; u = u < 0 ? 0 : u > 1 ? 1 : u;
            const cx = ax + dx * u, cy = ay + dy * u, cz = az + dz * u, ex = p[k * 3] - cx, ey = p[k * 3 + 1] - cy, ez = p[k * 3 + 2] - cz, d = Math.hypot(ex, ey, ez);
            if (d < b.r && d > 1e-5) { const s = (b.r - d) / d; p[k * 3] += ex * s; p[k * 3 + 1] += ey * s; p[k * 3 + 2] += ez * s; }
          }
          if (p[k * 3 + 1] < groundY + 0.03) { p[k * 3 + 1] = groundY + 0.03; q[k * 3] += (p[k * 3] - q[k * 3]) * 0.5; q[k * 3 + 2] += (p[k * 3 + 2] - q[k * 3 + 2]) * 0.5; }
        }
      }
      this.t = (this.t || 0) + hh;
    }
    // mesh
    this.pos.set(p); const N = this.nrm;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i, l = j * nx + Math.max(0, i - 1), r = j * nx + Math.min(nx - 1, i + 1), u = Math.max(0, j - 1) * nx + i, d = Math.min(ny - 1, j + 1) * nx + i;
      const ax = p[r * 3] - p[l * 3], ay = p[r * 3 + 1] - p[l * 3 + 1], az = p[r * 3 + 2] - p[l * 3 + 2], bx = p[d * 3] - p[u * 3], by = p[d * 3 + 1] - p[u * 3 + 1], bz = p[d * 3 + 2] - p[u * 3 + 2];
      let x = by * az - bz * ay, y = bz * ax - bx * az, z = bx * ay - by * ax; const ll = Math.hypot(x, y, z) || 1; N[k * 4] = x / ll; N[k * 4 + 1] = y / ll; N[k * 4 + 2] = z / ll;
    }
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.aN.needsUpdate = true;
  }
  _link(a, b, rest, aPinned, stiff = 1) {
    const p = this.p, dx = p[b * 3] - p[a * 3], dy = p[b * 3 + 1] - p[a * 3 + 1], dz = p[b * 3 + 2] - p[a * 3 + 2], d = Math.hypot(dx, dy, dz) || 1e-6;
    if (stiff < 1 && d < rest) return;                       // cross links only resist stretching: the cloth may fold
    const s = (d - rest) / d * stiff, wa = aPinned ? 0 : 0.5, wb = aPinned ? 1 : 0.5;
    p[a * 3] += dx * s * wa; p[a * 3 + 1] += dy * s * wa; p[a * 3 + 2] += dz * s * wa; p[b * 3] -= dx * s * wb; p[b * 3 + 1] -= dy * s * wb; p[b * 3 + 2] -= dz * s * wb;
  }
  /** Start again from hanging straight (after the figure has been moved in one jump). */
  reset() { this.init = false; }
}

/** Something rigid hanging from a point: swings as a pendulum. Writes the matrix of its mesh (pivot at the origin, hanging toward −Y). */
export class Dangle {
  constructor(length) { this.len = length; this.p = null; this.q = null; this.m = new THREE.Matrix4(); }
  /** pivot: world [x,y,z]; fwd: a horizontal direction to keep its front toward; k: uniform scale of the mesh. Returns the matrix. */
  update(dt, pivot, fwd, k = 1) {
    if (!this.p) { this.p = [pivot[0], pivot[1] - this.len, pivot[2]]; this.q = this.p.slice(); }
    const h = Math.min(dt, 1 / 30), p = this.p, q = this.q;
    for (let c = 0; c < 3; c++) { const v = (p[c] - q[c]) * 0.985; q[c] = p[c]; p[c] += v + (c === 1 ? -9.8 * h * h : 0); }
    let dx = p[0] - pivot[0], dy = p[1] - pivot[1], dz = p[2] - pivot[2]; const d = Math.hypot(dx, dy, dz) || 1; dx /= d; dy /= d; dz /= d;
    p[0] = pivot[0] + dx * this.len; p[1] = pivot[1] + dy * this.len; p[2] = pivot[2] + dz * this.len;
    // frame: −Y along the rod, Z as near to `fwd` as that allows
    const Y = [-dx, -dy, -dz]; let Z = [fwd[0] - Y[0] * (fwd[0] * Y[0] + fwd[2] * Y[2]), -Y[1] * (fwd[0] * Y[0] + fwd[2] * Y[2]), fwd[2] - Y[2] * (fwd[0] * Y[0] + fwd[2] * Y[2])]; const zl = Math.hypot(Z[0], Z[1], Z[2]) || 1; Z = [Z[0] / zl, Z[1] / zl, Z[2] / zl];
    const X = [Y[1] * Z[2] - Y[2] * Z[1], Y[2] * Z[0] - Y[0] * Z[2], Y[0] * Z[1] - Y[1] * Z[0]];
    this.m.set(X[0] * k, Y[0] * k, Z[0] * k, pivot[0], X[1] * k, Y[1] * k, Z[1] * k, pivot[1], X[2] * k, Y[2] * k, Z[2] * k, pivot[2], 0, 0, 0, 1);
    return this.m;
  }
  reset() { this.p = null; }
}

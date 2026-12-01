// Flat BVH over a triangle soup (binned SAH). Arrays live in SharedArrayBuffers so workers can traverse them.
const shared = (Type, n) => new Type(new SharedArrayBuffer(Type.BYTES_PER_ELEMENT * Math.max(1, n)));

/**
 * P: Float32Array (9 per triangle), n triangles.
 * Returns { NB (6/node bounds), NL (left child | first tri), NC (tri count, 0 = internal), TP (9/tri, reordered), order (new → original), nodes }
 */
export function buildBVH(P, n) {
  const cent = new Float32Array(n * 3), tb = new Float32Array(n * 6), order = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    order[i] = i; const o = i * 9;
    for (let a = 0; a < 3; a++) {
      const v0 = P[o + a], v1 = P[o + 3 + a], v2 = P[o + 6 + a], lo = Math.min(v0, v1, v2), hi = Math.max(v0, v1, v2);
      tb[i * 6 + a] = lo; tb[i * 6 + 3 + a] = hi; cent[i * 3 + a] = (lo + hi) * 0.5;
    }
  }
  const NB = shared(Float32Array, n * 2 * 6), NL = shared(Uint32Array, n * 2), NC = shared(Uint32Array, n * 2);
  let nodes = 1;
  const K = 12, binN = new Uint32Array(K), binB = new Float32Array(K * 6), lA = new Float32Array(K), lN = new Uint32Array(K);
  const stack = [0, 0, n];
  const area = (b, o) => { const x = b[o + 3] - b[o], y = b[o + 4] - b[o + 1], z = b[o + 5] - b[o + 2]; return x * y + y * z + z * x; };
  while (stack.length) {
    const count = stack.pop(), start = stack.pop(), node = stack.pop();
    let x0 = 1e30, y0 = 1e30, z0 = 1e30, x1 = -1e30, y1 = -1e30, z1 = -1e30, c0 = [1e30, 1e30, 1e30], c1 = [-1e30, -1e30, -1e30];
    for (let i = start; i < start + count; i++) {
      const t = order[i], o = t * 6;
      if (tb[o] < x0) x0 = tb[o]; if (tb[o + 1] < y0) y0 = tb[o + 1]; if (tb[o + 2] < z0) z0 = tb[o + 2];
      if (tb[o + 3] > x1) x1 = tb[o + 3]; if (tb[o + 4] > y1) y1 = tb[o + 4]; if (tb[o + 5] > z1) z1 = tb[o + 5];
      for (let a = 0; a < 3; a++) { const c = cent[t * 3 + a]; if (c < c0[a]) c0[a] = c; if (c > c1[a]) c1[a] = c; }
    }
    const nb = node * 6; NB[nb] = x0; NB[nb + 1] = y0; NB[nb + 2] = z0; NB[nb + 3] = x1; NB[nb + 4] = y1; NB[nb + 5] = z1;
    const ext = [c1[0] - c0[0], c1[1] - c0[1], c1[2] - c0[2]];
    const ax = ext[0] > ext[1] ? (ext[0] > ext[2] ? 0 : 2) : (ext[1] > ext[2] ? 1 : 2);
    if (count <= 4 || ext[ax] < 1e-7) { NL[node] = start; NC[node] = count; continue; }
    // binned SAH along the longest centroid axis
    binN.fill(0); for (let k = 0; k < K; k++) { binB[k * 6] = binB[k * 6 + 1] = binB[k * 6 + 2] = 1e30; binB[k * 6 + 3] = binB[k * 6 + 4] = binB[k * 6 + 5] = -1e30; }
    const sc = K / ext[ax] * 0.9999;
    for (let i = start; i < start + count; i++) {
      const t = order[i], k = Math.floor((cent[t * 3 + ax] - c0[ax]) * sc), o = t * 6, q = k * 6; binN[k]++;
      for (let a = 0; a < 3; a++) { if (tb[o + a] < binB[q + a]) binB[q + a] = tb[o + a]; if (tb[o + 3 + a] > binB[q + 3 + a]) binB[q + 3 + a] = tb[o + 3 + a]; }
    }
    const acc = new Float32Array(6); acc[0] = acc[1] = acc[2] = 1e30; acc[3] = acc[4] = acc[5] = -1e30; let cn = 0;
    for (let k = 0; k < K - 1; k++) { for (let a = 0; a < 3; a++) { acc[a] = Math.min(acc[a], binB[k * 6 + a]); acc[3 + a] = Math.max(acc[3 + a], binB[k * 6 + 3 + a]); } cn += binN[k]; lA[k] = cn ? area(acc, 0) : 0; lN[k] = cn; }
    acc[0] = acc[1] = acc[2] = 1e30; acc[3] = acc[4] = acc[5] = -1e30; cn = 0; let best = 1e30, bk = -1;
    for (let k = K - 1; k > 0; k--) {
      for (let a = 0; a < 3; a++) { acc[a] = Math.min(acc[a], binB[k * 6 + a]); acc[3 + a] = Math.max(acc[3 + a], binB[k * 6 + 3 + a]); } cn += binN[k];
      if (!cn || !lN[k - 1]) continue;
      const cost = lA[k - 1] * lN[k - 1] + area(acc, 0) * cn; if (cost < best) { best = cost; bk = k; }
    }
    let mid;
    if (bk < 0) mid = start + (count >> 1);
    else {
      let i = start, j = start + count - 1;
      while (i <= j) { if (Math.floor((cent[order[i] * 3 + ax] - c0[ax]) * sc) < bk) i++; else { const t = order[i]; order[i] = order[j]; order[j] = t; j--; } }
      mid = i; if (mid === start || mid === start + count) mid = start + (count >> 1);
    }
    const left = nodes; nodes += 2; NL[node] = left; NC[node] = 0;
    stack.push(left, start, mid - start, left + 1, mid, start + count - mid);
  }
  const TP = shared(Float32Array, n * 9);
  for (let i = 0; i < n; i++) { const s = order[i] * 9; for (let k = 0; k < 9; k++) TP[i * 9 + k] = P[s + k]; }
  return { NB, NL, NC, TP, order, nodes };
}

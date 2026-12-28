import { emptyMesh } from './geo.js';

/**
 * AI — sculpting toolkit. Bodies, faces, hands and clothing are described as
 * signed distance fields (metres, actor bind space) and turned into meshes by
 * surface nets, so a shoulder flows into a chest and cloth creases are real
 * relief. `geo.js` is still what builds hard, machined parts.
 */
const { abs, min, max, sqrt, hypot } = Math;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export const ell = (cx, cy, cz, rx, ry, rz) => (x, y, z) => {
  const a = (x - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz;
  const k0 = sqrt(a * a + b * b + c * c);
  const k1 = hypot(a / rx, b / ry, c / rz);
  return k1 < 1e-9 ? -min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
};

/** Tapered capsule. `flat` squashes it along `z`. */
export const cone = (a, b, r1, r2) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const l2 = dx * dx + dy * dy + dz * dz || 1;
  return (x, y, z) => {
    const px = x - a[0], py = y - a[1], pz = z - a[2];
    const t = clamp((px * dx + py * dy + pz * dz) / l2, 0, 1);
    return hypot(px - dx * t, py - dy * t, pz - dz * t) - (r1 + (r2 - r1) * t);
  };
};

/** Polyline of tapered capsules. */
export const chain = (pts, radii, k = 0.01) => U(k, ...pts.slice(1).map((p, i) => cone(pts[i], p, radii[i], radii[i + 1])));

export const box = (cx, cy, cz, hx, hy, hz, r = 0.01) => (x, y, z) => {
  const a = abs(x - cx) - hx + r, b = abs(y - cy) - hy + r, c = abs(z - cz) - hz + r;
  return hypot(max(a, 0), max(b, 0), max(c, 0)) + min(max(a, b, c), 0) - r;
};

export const smin = (a, b, k) => {
  const h = max(k - abs(a - b), 0) / k;
  return min(a, b) - h * h * k * 0.25;
};
export const smax = (a, b, k) => -smin(-a, -b, k);

export function U(k, ...f) {
  if (f.length === 1) return f[0];
  return (x, y, z) => {
    let d = f[0](x, y, z);
    for (let i = 1; i < f.length; i++) d = smin(d, f[i](x, y, z), k);
    return d;
  };
}
export const cut = (k, f, ...g) => (x, y, z) => {
  let d = f(x, y, z);
  for (let i = 0; i < g.length; i++) d = smax(d, -g[i](x, y, z), k);
  return d;
};
export const mirror = (f) => (x, y, z) => f(abs(x), y, z);
export const grow = (f, r) => (x, y, z) => f(x, y, z) - r;
/** Keep the part of `f` inside `g`. */
export const within = (k, f, g) => (x, y, z) => smax(f(x, y, z), g(x, y, z), k);

const UNSET = 1e9;
const B = 4;

/**
 * Mesh a field.
 * @param f    base distance
 * @param o    { min, max, cell, relief(x,y,z,d), keep(x,y,z), rough }
 *   relief  displacement added near the surface (positive = outward)
 *   keep    vertices to keep; quads touching a dropped one are removed
 */
export function sculpt(f, o) {
  const c = o.cell;
  const [x0, y0, z0] = o.min;
  const nx = Math.ceil((o.max[0] - x0) / c / B) * B;
  const ny = Math.ceil((o.max[1] - y0) / c / B) * B;
  const nz = Math.ceil((o.max[2] - z0) / c / B) * B;
  const X = nx + 1, Y = ny + 1;
  const val = new Float32Array(X * Y * (nz + 1)).fill(UNSET);
  const vid = new Int32Array(X * Y * (nz + 1)).fill(-1);
  const relief = o.relief;
  const g = relief ? (x, y, z) => {
    const d = f(x, y, z);
    return abs(d) < 0.035 ? d - relief(x, y, z, d) : d;
  } : f;
  const at = (i, j, k) => {
    const n = i + X * (j + Y * k);
    let v = val[n];
    if (v === UNSET) val[n] = v = g(x0 + i * c, y0 + j * c, z0 + k * c);
    return v;
  };
  const reach = B * c * 0.87 * 1.25 + (relief ? 0.014 : 0.004);
  const P = [], N = [];
  const cells = [];
  const v8 = new Float64Array(8);
  for (let bk = 0; bk < nz; bk += B) for (let bj = 0; bj < ny; bj += B) for (let bi = 0; bi < nx; bi += B) {
    if (abs(f(x0 + (bi + B / 2) * c, y0 + (bj + B / 2) * c, z0 + (bk + B / 2) * c)) > reach) continue;
    for (let k = bk; k < bk + B; k++) for (let j = bj; j < bj + B; j++) for (let i = bi; i < bi + B; i++) {
      let mask = 0;
      for (let q = 0; q < 8; q++) {
        v8[q] = at(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2));
        if (v8[q] < 0) mask |= 1 << q;
      }
      if (mask === 0 || mask === 255) continue;
      let sx = 0, sy = 0, sz = 0, n = 0;
      for (let e = 0; e < 12; e++) {
        const a = EA[e], b = EB[e];
        if (((mask >> a) & 1) === ((mask >> b) & 1)) continue;
        const t = v8[a] / (v8[a] - v8[b]);
        sx += (a & 1) + ((b & 1) - (a & 1)) * t;
        sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
        sz += (a >> 2) + ((b >> 2) - (a >> 2)) * t;
        n++;
      }
      const px = x0 + (i + sx / n) * c, py = y0 + (j + sy / n) * c, pz = z0 + (k + sz / n) * c;
      if (o.keep && !o.keep(px, py, pz)) continue;
      vid[i + X * (j + Y * k)] = P.length / 3;
      P.push(px, py, pz);
      cells.push(i, j, k);
    }
  }
  // normals from the field itself: finer than the mesh
  const e = o.eps ?? c * 0.4;
  for (let i = 0; i < P.length; i += 3) {
    const x = P[i], y = P[i + 1], z = P[i + 2];
    let a = g(x + e, y, z) - g(x - e, y, z);
    let b = g(x, y + e, z) - g(x, y - e, z);
    let d = g(x, y, z + e) - g(x, y, z - e);
    const l = hypot(a, b, d) || 1;
    a /= l; b /= l; d /= l;
    N.push(a, b, d);
    // one step onto the true surface
    const v = clamp(g(x, y, z), -c * 0.3, c * 0.3);
    P[i] -= a * v; P[i + 1] -= b * v; P[i + 2] -= d * v;
  }
  // quads, with box-projected UVs in metres; seams split the vertex
  const out = emptyMesh();
  const split = new Map();
  const vert = (v, axis) => {
    const key = v * 3 + axis;
    let r = split.get(key);
    if (r === undefined) {
      r = out.p.length / 3;
      split.set(key, r);
      const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2];
      out.p.push(x, y, z);
      out.n.push(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]);
      if (axis === 0) out.uv.push(z, y);
      else if (axis === 1) out.uv.push(x, z);
      else out.uv.push(x, y);
    }
    return r;
  };
  const quad = (a, b, d, h, flip) => {
    if (a < 0 || b < 0 || d < 0 || h < 0) return;
    const ax = abs(N[a * 3] + N[b * 3] + N[d * 3] + N[h * 3]);
    const ay = abs(N[a * 3 + 1] + N[b * 3 + 1] + N[d * 3 + 1] + N[h * 3 + 1]) * 0.75;
    const az = abs(N[a * 3 + 2] + N[b * 3 + 2] + N[d * 3 + 2] + N[h * 3 + 2]);
    const axis = ax > ay && ax > az ? 0 : ay > az ? 1 : 2;
    const q = [vert(a, axis), vert(b, axis), vert(d, axis), vert(h, axis)];
    if (flip) out.i.push(q[0], q[2], q[1], q[0], q[3], q[2]);
    else out.i.push(q[0], q[1], q[2], q[0], q[2], q[3]);
  };
  const id = (i, j, k) => (i < 0 || j < 0 || k < 0 ? -1 : vid[i + X * (j + Y * k)]);
  for (let n = 0; n < cells.length; n += 3) {
    const i = cells[n], j = cells[n + 1], k = cells[n + 2];
    const s = at(i, j, k) < 0;
    if (s !== at(i + 1, j, k) < 0) quad(id(i, j, k), id(i, j - 1, k), id(i, j - 1, k - 1), id(i, j, k - 1), s);
    if (s !== at(i, j + 1, k) < 0) quad(id(i, j, k), id(i, j, k - 1), id(i - 1, j, k - 1), id(i - 1, j, k), s);
    if (s !== at(i, j, k + 1) < 0) quad(id(i, j, k), id(i - 1, j, k), id(i - 1, j - 1, k), id(i, j - 1, k), s);
  }
  return out;
}
const EA = [0, 2, 4, 6, 0, 1, 4, 5, 0, 1, 2, 3];
const EB = [1, 3, 5, 7, 2, 3, 6, 7, 4, 5, 6, 7];

/** March from `from` along `dir` to the surface of `f`: { p, n }. */
export function land(f, from, dir, limit = 0.6) {
  const p = [...from];
  for (let i = 0, t = 0; i < 60 && t < limit; i++) {
    const d = f(p[0], p[1], p[2]);
    if (d < 4e-4) break;
    const s = max(d * 0.8, 3e-4);
    p[0] += dir[0] * s; p[1] += dir[1] * s; p[2] += dir[2] * s;
    t += s;
  }
  const e = 0.012;
  const n = [f(p[0] + e, p[1], p[2]) - f(p[0] - e, p[1], p[2]), f(p[0], p[1] + e, p[2]) - f(p[0], p[1] - e, p[2]), f(p[0], p[1], p[2] + e) - f(p[0], p[1], p[2] - e)];
  const l = hypot(...n) || 1;
  return { p, n: n.map((v) => v / l) };
}

/** A box with a real chamfer: 6 faces, 12 bevels, 8 corners. */
export function block(hx, hy, hz, b = 0.004) {
  const m = emptyMesh();
  b = min(b, hx * 0.9, hy * 0.9, hz * 0.9);
  const H = [hx, hy, hz];
  const face = (pts, n) => {
    const s = m.p.length / 3;
    const ax = abs(n[0]) > 0.6 ? 0 : abs(n[1]) > 0.6 ? 1 : 2;
    for (const p of pts) {
      m.p.push(...p);
      m.n.push(...n);
      m.uv.push(ax === 0 ? p[2] : p[0], ax === 1 ? p[2] : p[1]);
    }
    const [A, Bb, C] = pts;
    const u = [Bb[0] - A[0], Bb[1] - A[1], Bb[2] - A[2]], v = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
    const k = (u[1] * v[2] - u[2] * v[1]) * n[0] + (u[2] * v[0] - u[0] * v[2]) * n[1] + (u[0] * v[1] - u[1] * v[0]) * n[2];
    for (let i = 1; i + 1 < pts.length; i++) m.i.push(s, k > 0 ? s + i : s + i + 1, k > 0 ? s + i + 1 : s + i);
  };
  const at = (a, s) => [0, 1, 2].map((q) => s[q] * (H[q] - (q === a ? 0 : b)));
  for (let a = 0; a < 3; a++) {
    const u = (a + 1) % 3, v = (a + 2) % 3;
    for (const s of [-1, 1]) {
      const mk = (p, q) => { const t = [0, 0, 0]; t[a] = s; t[u] = p; t[v] = q; return at(a, t); };
      const n = [0, 0, 0]; n[a] = s;
      face([mk(-1, -1), mk(1, -1), mk(1, 1), mk(-1, 1)], n);
    }
    for (const p of [-1, 1]) for (const q of [-1, 1]) {
      const e = (ax, w) => { const t = [0, 0, 0]; t[a] = w; t[u] = p; t[v] = q; return at(ax, t); };
      const n = [0, 0, 0]; n[u] = p * 0.7071; n[v] = q * 0.7071;
      face([e(u, -1), e(u, 1), e(v, 1), e(v, -1)], n);
    }
  }
  for (const a of [-1, 1]) for (const c of [-1, 1]) for (const d of [-1, 1]) face([0, 1, 2].map((q) => at(q, [a, c, d])), [a * 0.577, c * 0.577, d * 0.577]);
  return m;
}

"""Shared by the scripts that make soldier parts: the rig, the texture tiles, and `add`, which skins and simplifies a part."""
import os, json, math
import bpy, numpy as np
from mathutils import kdtree
RIG = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'rig.json')))
NAMES = RIG['names']; TP = {n: np.array(p) for n, p in zip(NAMES, RIG['pos'])}
unit = lambda v: v / max(np.linalg.norm(v), 1e-9)
UP = np.array([0, 1.0, 0]); FWD = np.array([0, 0, 1.0])

# ---- atlases: name -> (sheet, x, y, size) in a 2048 sheet ------------------
TILES = {
    'uniform': (0, 0, 0, 1024), 'helmet': (0, 1024, 0, 1024), 'boots': (0, 0, 1024, 512), 'pouch': (0, 512, 1024, 512), 'nvg': (0, 1024, 1024, 512),
    'mask': (0, 512, 1536, 256), 'gloves': (0, 0, 1536, 512), 'face': (0, 1024, 1536, 512), 'skull': (0, 1536, 1024, 512), 'mag': (0, 768, 1536, 256), 'eyes': (0, 1536, 1536, 256),
    'weave': (0, 1792, 1536, 256), 'hard': (0, 1536, 1792, 256), 'net': (0, 1792, 1792, 256),
    'suit': (1, 0, 0, 1024), 'details': (1, 1024, 0, 1024), 'gasmask': (1, 0, 1024, 512), 'filter': (1, 512, 1024, 512), 'device': (1, 0, 1536, 512), 'pocket': (1, 512, 1536, 512),
    'flecktarn': (1, 1024, 1024, 1024),
}
sheets = [[np.ones((2048, 2048, 3), np.float32) * c for c in ([.2, .2, .2], [.5, .5, 1], [1, .8, 0])] for _ in range(2)]

# ---- parts --------------------------------------------------------------------
parts = []
def simplify(P, uv, idx, target):
    """Blender's edge collapse; returns positions and UVs per corner."""
    if target >= len(idx): return P[idx], uv[idx]
    key, first, inv = np.unique(np.round(P, 5), axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); f = inv[idx]; ok = (f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])
    me = bpy.data.meshes.new('t'); me.from_pydata(key.tolist(), [], f[ok].tolist()); u = me.uv_layers.new(); u.data.foreach_set('uv', uv[idx[ok].ravel()].ravel())
    o = bpy.data.objects.new('t', me); bpy.context.scene.collection.objects.link(o); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = target / len(f); m.use_collapse_triangulate = True
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); q = e.to_mesh(); q.calc_loop_triangles(); n = len(q.loop_triangles)
    V = np.empty(len(q.vertices) * 3); q.vertices.foreach_get('co', V); V = V.reshape(-1, 3); L = np.empty(n * 3, int); q.loop_triangles.foreach_get('loops', L); I = np.empty(n * 3, int); q.loop_triangles.foreach_get('vertices', I)
    UV = np.empty(len(q.loops) * 2); q.uv_layers[0].data.foreach_get('uv', UV); r = V[I].reshape(-1, 3, 3), UV.reshape(-1, 2)[L].reshape(-1, 3, 2)
    e.to_mesh_clear(); bpy.data.objects.remove(o); return r

def rounder(P, N, W, uv, idx, n):
    """Curved (PN) triangles: every face becomes n*n smaller ones on a smooth surface, so low-poly sleeves turn round."""
    inv = np.unique(np.round(P, 4), axis=0, return_inverse=True)[1].ravel(); S_ = np.zeros((inv.max() + 1, 3)); np.add.at(S_, inv, N); S_ = (S_ / np.maximum(np.linalg.norm(S_, axis=1, keepdims=True), 1e-9))[inv]
    p, m = P[idx], S_[idx]; e = lambda i, j: (2 * p[:, i] + p[:, j] - ((p[:, j] - p[:, i]) * m[:, i]).sum(1, keepdims=True) * m[:, i]) / 3
    b = {(3, 0, 0): p[:, 0], (0, 3, 0): p[:, 1], (0, 0, 3): p[:, 2], (2, 1, 0): e(0, 1), (1, 2, 0): e(1, 0), (0, 2, 1): e(1, 2), (0, 1, 2): e(2, 1), (1, 0, 2): e(2, 0), (2, 0, 1): e(0, 2)}
    E = sum(v for k, v in b.items() if max(k) == 2) / 6; b[(1, 1, 1)] = E + (E - p.mean(1)) / 2; F = math.factorial; at = {}; Q, M_, B = [], [], []; count = 0
    for i in range(n + 1):
        for j in range(n + 1 - i):
            u, v, w = 1 - (i + j) / n, i / n, j / n; flat = u * p[:, 0] + v * p[:, 1] + w * p[:, 2]; c = sum(6 / (F(a) * F(b_) * F(c_)) * u ** a * v ** b_ * w ** c_ * q for (a, b_, c_), q in b.items())
            Q.append(flat + (c - flat) * .85); B.append((u, v, w)); at[i, j] = count; count += 1
    k = np.array(B); lin = lambda A: np.einsum('ck,tk...->ct...', k, A[idx]).reshape(-1, A.shape[1]); T = len(idx); tri = []
    for i in range(n):
        for j in range(n - i):
            tri.append((at[i, j], at[i + 1, j], at[i, j + 1])); 
            if i + j < n - 1: tri.append((at[i + 1, j], at[i + 1, j + 1], at[i, j + 1]))
    out = np.concatenate([np.stack([np.arange(T) + c * T for c in t], 1) for t in tri]); NN = lin(N); return np.concatenate(Q), NN / np.maximum(np.linalg.norm(NN, axis=1, keepdims=True), 1e-9), lin(W), lin(uv), out
ROUND = {'jacket': 3, 'trouserL': 3, 'trouserR': 3, 'balaclava': 2, 'fleck_jacket': 3, 'fleck_trousers': 3, 'gloveL': 3, 'gloveR': 3, 'vest41': 2, 'vest43': 3, 'vest47': 2, 'vest49': 2, 'vest51': 2, 'vest53': 2, 'vest55': 2, 'suit': 2}

def add(name, P, N, W, uv, idx, tilename, near, far, col=None, **extra):
    if name in ROUND: P, N, W, uv, idx = rounder(P, N, W, uv, idx, ROUND[name]); near = 7000 if name == 'suit' else len(idx)
    s, x, y, n = TILES[tilename]
    # wrap each triangle's UVs into the tile, then into the sheet
    T = uv[idx]; T = T - np.floor(T.mean(1, keepdims=True) + 1e-9); 
    P0, N0 = P, N; kd = kdtree.KDTree(len(P))
    for i, p in enumerate(P): kd.insert(p, i)
    kd.balance(); verts = {}; V = []; lods = []
    flat = np.arange(len(idx) * 3).reshape(-1, 3); cu = T.reshape(-1, 2); cp = P[idx.ravel()]
    for target in (near, far):
        A, U = simplify(cp, cu, flat, target); out = []
        fn = np.cross(A[:, 1] - A[:, 0], A[:, 2] - A[:, 0]); fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12)
        for t in range(len(A)):
            tri = []
            for c in range(3):
                near_ = kd.find_n(A[t, c], 5); d0 = near_[0][2]
                best = max((q for q in near_ if q[2] < d0 + .004), key=lambda q: float(N0[q[1]] @ fn[t]))[1]
                q = np.clip(U[t, c], .002, .998); u = ((q[0] * n + x) / 2048, (q[1] * n + y) / 2048)
                nn = N0[best] if N0[best] @ fn[t] > .1 else fn[t]
                k = (*np.round(A[t, c], 4), *np.round(u, 4), *(np.round(nn, 1) if name not in ROUND else ())); i = verts.get(k)
                if i is None: i = verts[k] = len(V); V.append((A[t, c], nn, u, W[near_[0][1]], None if col is None else col[best]))
                tri.append(i)
            if len(set(tri)) == 3: out.append(tri)
        lods.append(np.array(out, int).reshape(-1, 3))
    w = np.array([v[3] for v in V]); o = np.argsort(-w, 1)[:, :4]; jw = np.take_along_axis(w, o, 1); jw = np.round(jw / jw.sum(1, keepdims=True) * 255); jw[:, 0] += 255 - jw.sum(1)
    parts.append(dict(name=name, mat=s, pos=np.array([v[0] for v in V]), nrm=np.array([v[1] for v in V]), uv=np.array([v[2] for v in V]), ji=o, jw=jw, lods=lods, col=None if col is None else np.array([v[4] for v in V]), extra=dict(tile=tilename, **extra)))
    print('PART', name, [len(l) for l in lods], 'of', len(idx), 'verts', len(V))


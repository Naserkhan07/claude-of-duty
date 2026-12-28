"""Shared Blender helpers: texture sheets, simplification, simple solids."""
import os, math
import bpy, bmesh, numpy as np
from mathutils import kdtree, Vector, Matrix
from glbread import load
import pack
srgb = lambda h: np.array([(lambda v: v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4)(int(h[i:i + 2], 16) / 255) for i in (1, 3, 5)])
bpy.ops.wm.read_factory_settings(use_empty=True)

class Sheet:
    def __init__(s, n): s.n = n; s.maps = [np.ones((n, n, 3), np.float32) * np.array(c, np.float32) for c in ([.3, .3, .3], [.5, .5, 1], [1, .6, .5])]; s.done = set()
    def px(s, G, t, size):
        b, m = G['image'](G['j']['textures'][t['index']]['source']); f = os.path.join(bpy.app.tempdir, 't.' + ('png' if 'png' in m else 'jpg')); open(f, 'wb').write(b)
        im = bpy.data.images.load(f, check_existing=False); im.colorspace_settings.name = 'Non-Color'; im.scale(size, size); a = np.empty(size * size * 4, np.float32); im.pixels.foreach_get(a); bpy.data.images.remove(im); return a.reshape(size, size, 4)[::-1, :, :3]
    def tile(s, G, mat, x, y, n):
        if (x, y) in s.done: return
        s.done.add((x, y)); m = G['j']['materials'][mat]; p = m['pbrMetallicRoughness']; s.maps[0][y:y + n, x:x + n] = s.px(G, p['baseColorTexture'], n)
        if 'normalTexture' in m: s.maps[1][y:y + n, x:x + n] = s.px(G, m['normalTexture'], n)
        r = s.maps[2][y:y + n, x:x + n]; r[..., 1] = p.get('roughnessFactor', 1); r[..., 2] = p.get('metallicFactor', 1)
        if 'metallicRoughnessTexture' in p: q = s.px(G, p['metallicRoughnessTexture'], n); r[..., 1] *= q[..., 1]; r[..., 2] *= q[..., 2]
    def plain(s, x, y, n, base, rough, metal, seed=5):
        r = np.random.default_rng(seed); g = r.random((n, n)); k = r.random((n // 32, n // 32)).repeat(32, 0).repeat(32, 1); k = sum(np.roll(np.roll(k, i * 5, 0), i * 7, 1) for i in range(8)) / 8
        s.maps[0][y:y + n, x:x + n] = np.clip(base * 2.2 * (1 + (g - .5) * .10 + (k - .5) * .35), 0, 1)[..., None]
        s.maps[1][y:y + n, x:x + n] = [.5, .5, 1]; s.maps[1][y:y + n, x:x + n, 0] += (g - .5) * .05; s.maps[1][y:y + n, x:x + n, 1] += (np.roll(g, 7) - .5) * .05
        s.maps[2][y:y + n, x:x + n] = [1, rough, metal]; s.maps[2][y:y + n, x:x + n, 1] += (k - .5) * .25
    def save(s, path):
        for k, a in zip(('base', 'normal', 'orm'), s.maps):
            im = bpy.data.images.new('o', s.n, s.n); im.colorspace_settings.name = 'Non-Color'; im.pixels.foreach_set(np.concatenate([a[::-1], np.ones((s.n, s.n, 1))], 2).astype(np.float32).ravel()); im.filepath_raw = f'{path}_{k}.webp'; im.file_format = 'WEBP'; im.save(quality=84 if k != 'normal' else 88); print(path, k, os.path.getsize(im.filepath_raw)); bpy.data.images.remove(im)

def simplify_part(P, uv, idx, target):
    """Edge collapse on welded positions; returns positions and UVs per corner."""
    if target >= len(idx): return P[idx], uv[idx]
    key, inv = np.unique(np.round(P, 5), axis=0, return_inverse=True); inv = inv.ravel(); f = inv[idx]; ok = (f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])
    me = bpy.data.meshes.new('t'); me.from_pydata(key.tolist(), [], f[ok].tolist()); u = me.uv_layers.new(); u.data.foreach_set('uv', uv[idx[ok].ravel()].ravel())
    o = bpy.data.objects.new('t', me); bpy.context.scene.collection.objects.link(o); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = target / ok.sum(); m.use_collapse_triangulate = True
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); q = e.to_mesh(); q.calc_loop_triangles(); n = len(q.loop_triangles)
    V = np.empty(len(q.vertices) * 3); q.vertices.foreach_get('co', V); V = V.reshape(-1, 3); A = np.empty(n * 3, int); q.loop_triangles.foreach_get('loops', A); I = np.empty(n * 3, int); q.loop_triangles.foreach_get('vertices', I)
    U = np.empty(len(q.loops) * 2); q.uv_layers[0].data.foreach_get('uv', U); r = V[I].reshape(-1, 3, 3), U.reshape(-1, 2)[A].reshape(-1, 3, 2); e.to_mesh_clear(); bpy.data.objects.remove(o); return r

def corner_normals(T, limit=.6):
    fn = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); ln = np.linalg.norm(fn, axis=1, keepdims=True); un = fn / np.maximum(ln, 1e-14); P = T.reshape(-1, 3)
    o = np.lexsort(np.round(P, 5).T); q = np.round(P, 5)[o]; cut = np.flatnonzero(np.r_[True, (q[1:] != q[:-1]).any(1)]); N = np.zeros_like(P)
    for a, b in zip(cut, np.r_[cut[1:], len(P)]):
        ids = o[a:b]; f = ids // 3; N[ids] = ((un[f] @ un[f].T) > limit) @ fn[f]
    return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-14)

class Builder:
    """Collects triangles, then writes one part per texture sheet with two detail levels."""
    def __init__(s): s.q = {}
    def raw(s, P, N, uv, f, sheet, tile):
        T = uv[f]; T = T - np.floor(T.mean(1, keepdims=True) + 1e-9); T = np.clip(T, .001, .999) * tile[2] + [tile[0], tile[1]]
        c = None; s.q.setdefault(sheet, []).append((P[f], N[f], T, np.ones((len(f), 3, 3))))
    def solid(s, kind, a, shade, sheet, tile, colour=None):
        b = bmesh.new()
        if kind == 'rod':
            p, q, r, seg = a; p, q = Vector(p), Vector(q); d = q - p; bmesh.ops.create_cone(b, cap_ends=True, segments=seg, radius1=r, radius2=r, depth=d.length)
            bmesh.ops.bevel(b, geom=[e for e in b.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-6], offset=min(r * .12, d.length * .3), segments=1, affect='EDGES'); b.transform(Matrix.Translation((p + q) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4())
        else:
            c, z, bv = a; bmesh.ops.create_cube(b, size=1); bmesh.ops.scale(b, vec=z, verts=b.verts); bmesh.ops.bevel(b, geom=b.edges[:], offset=bv, segments=2, affect='EDGES'); b.transform(Matrix.Translation(c))
        bmesh.ops.triangulate(b, faces=b.faces[:]); T = np.array([[v.co[:] for v in f.verts] for f in b.faces]); b.free(); s.tris(T, shade, sheet, tile, colour)
    def tris(s, T, shade, sheet, tile, colour=None, scale=5):
        T = np.asarray(T, float); fn = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); T = T[np.linalg.norm(fn, axis=1) > 1e-12]; fn = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); ax = np.abs(fn).argmax(1)[:, None, None]
        q = T * scale; U = np.where(ax == 0, q[..., [2, 1]], np.where(ax == 1, q[..., [0, 2]], q[..., [0, 1]])); U = U - np.floor(U.min(1, keepdims=True)); U = U / np.maximum(1, U.max((1, 2), keepdims=True)); U = np.clip(U, .002, .998) * tile[2] + [tile[0], tile[1]]
        c = np.ones(3) * shade if colour is None else np.asarray(colour) * shade; s.q.setdefault(sheet, []).append((T, corner_normals(T).reshape(-1, 3, 3), U, np.tile(c, (len(T), 3, 1))))
    def finish(s, name, near, far, extra=None):
        total = sum(len(t[0]) for v in s.q.values() for t in v); out = []
        for sh, v in s.q.items():
            P, N, U, C = (np.concatenate([t[k] for t in v]) for k in range(4)); P, N, U, C = P.reshape(-1, 3), N.reshape(-1, 3), U.reshape(-1, 2), C.reshape(-1, 3); share = len(P) / 3 / total
            kd = kdtree.KDTree(len(P)); [kd.insert(p, i) for i, p in enumerate(P)]; kd.balance(); verts = {}; V = []; lods = []; flat = np.arange(len(P)).reshape(-1, 3)
            for target in (int(near * share), int(far * share)):
                A, W = simplify_part(P, U, flat, max(8, target)); fn = np.cross(A[:, 1] - A[:, 0], A[:, 2] - A[:, 0]); fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-14); I = []
                for t in range(len(A)):
                    tri = []
                    for c in range(3):
                        nn = kd.find_n(A[t, c], 6); d0 = nn[0][2]; best = max((q for q in nn if q[2] < d0 + .0015), key=lambda q: float(N[q[1]] @ fn[t]))[1]; nm = N[best] if N[best] @ fn[t] > .1 else fn[t]
                        k = (*np.round(A[t, c], 5), *np.round(W[t, c], 4), *np.round(nm, 1)); i = verts.get(k)
                        if i is None: i = verts[k] = len(V); V.append((A[t, c], nm, W[t, c], C[best]))
                        tri.append(i)
                    if len(set(tri)) == 3: I.append(tri)
                lods.append(np.array(I, int).reshape(-1, 3))
            col = np.c_[np.sqrt(np.clip(np.array([v[3] for v in V]) / 2, 0, 1)), np.ones(len(V))]
            out.append(dict(name=name if len(s.q) == 1 else f'{name}.{sh}', mat=sh, pos=np.array([v[0] for v in V]), nrm=np.array([v[1] for v in V]), uv=np.array([v[2] for v in V]), col=col, lods=lods, extra=dict(extra or {}, group=name)))
            print('PART', name, sh, [len(l) for l in lods], 'of', len(P) // 3, 'verts', len(V))
        return out

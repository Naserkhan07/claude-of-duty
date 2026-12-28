"""Hard-surface modelling helpers: profiles, lofts, booleans, bevels, baked shade.

Space is the game's own: +Y up, forward is -Z. Profiles are [forward, up] points.
Each face carries a surface from S: colour, roughness, metalness, and whether the
game paints it with the body colour.
"""
import math, random
import bpy, bmesh, numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
from mathutils import kdtree
from soldierlib import srgb, simplify_part, corner_normals

S = {}
def surf(name, hexa, rough, metal=0, paint=0): S[name] = (len(S), srgb(hexa) if isinstance(hexa, str) else np.ones(3) * hexa, rough, metal, paint)
for a in (('paint', 1, .42, 0, 1), ('paint2', .62, .55, 0, 1), ('dark', '#1c1f21', .72), ('rubber', '#141516', .92), ('plastic', '#25282a', .6), ('steel', '#8a8f92', .38, 1), ('gun', '#3a3d40', .42, .9), ('chrome', '#d5d8da', .14, 1), ('glass', '#0a1317', .05), ('lamp', '#f6f1dc', .12), ('red', '#9c1410', .2), ('amber', '#d07a14', .25), ('canvas', '#6b6548', .95), ('canvas2', '#4b5238', .95), ('seat', '#26282a', .85), ('wood', '#7a5a38', .8), ('yellow', '#c79a22', .5), ('white', '#d9dad5', .6), ('black', '#050606', .95), ('rust', '#5e3a24', .85, .3)): surf(*a)
_names = None

def link(bm, mat):
    for f in bm.faces: f.material_index = S[mat][0]
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); me = bpy.data.meshes.new('m'); bm.to_mesh(me); bm.free()
    global _names
    _names = _names or [bpy.data.materials.new(n) for n in S]
    for m in _names: me.materials.append(m)
    o = bpy.data.objects.new('o', me); bpy.context.scene.collection.objects.link(o); return o

def prism(pts, w, mat='paint', x=0, taper=None):
    """Side profile extruded across. taper=(y0, k): narrower by k metres per metre above y0."""
    bm = bmesh.new(); rows = []
    for s in (-1, 1): rows.append([bm.verts.new((x + s * (w / 2 - (max(0, u - taper[0]) * taper[1] if taper else 0)), u, -f)) for f, u in pts])
    bm.faces.new(rows[0]); bm.faces.new(rows[1][::-1])
    for i in range(len(pts)): j = (i + 1) % len(pts); bm.faces.new((rows[0][i], rows[1][i], rows[1][j], rows[0][j]))
    return link(bm, mat)

def plan(pts, y0, y1, mat='paint'):
    """Top view [x, forward] extruded upward."""
    bm = bmesh.new(); a = [bm.verts.new((x, y0, -f)) for x, f in pts]; b = [bm.verts.new((x, y1, -f)) for x, f in pts]; bm.faces.new(a); bm.faces.new(b[::-1])
    for i in range(len(pts)): j = (i + 1) % len(pts); bm.faces.new((a[i], b[i], b[j], a[j]))
    return link(bm, mat)

def loft(rings, mat='paint', smooth=1, mirror=True):
    """rings: [(z, [(x, y)...])], half sections from bottom centre to top centre when mirrored."""
    bm = bmesh.new(); R = []
    for z, half in rings:
        q = half + [(-x, y) for x, y in half[::-1] if abs(x) > 1e-6] if mirror else half
        R.append([bm.verts.new((x, y, z)) for x, y in q])
    n = len(R[0])
    for a, b in zip(R, R[1:]):
        for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bm.faces.new(R[0]); bm.faces.new(R[-1][::-1]); o = link(bm, mat)
    if smooth: m = o.modifiers.new('s', 'SUBSURF'); m.levels = m.render_levels = smooth
    return o

def box(w, h, d, x, y, z, mat='dark', rx=0, ry=0, rz=0):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=(w, h, d), verts=bm.verts)
    bm.transform(Matrix.Translation((x, y, z)) @ Matrix.Rotation(ry, 4, 'Y') @ Matrix.Rotation(rx, 4, 'X') @ Matrix.Rotation(rz, 4, 'Z')); return link(bm, mat)

def rod(a, b, r, mat='dark', seg=12, r2=None):
    a, b = Vector(a), Vector(b); d = b - a; bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=d.length)
    bm.transform(Matrix.Translation((a + b) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4()); return link(bm, mat)

def ball(r, c, mat='paint', scale=(1, 1, 1), seg=20):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=seg * 2 // 3, radius=r); bmesh.ops.scale(bm, vec=scale, verts=bm.verts); bm.transform(Matrix.Translation(c)); return link(bm, mat)

def pipe(pts, r, mat='dark', seg=8, bend=.12, closed=False):
    """A bent tube through the points, corners rounded."""
    P = [Vector(p) for p in pts]; path = []
    for i, p in enumerate(P):
        if not closed and i in (0, len(P) - 1): path.append(p); continue
        a, b = P[i - 1], P[(i + 1) % len(P)]; k = min(bend, (a - p).length * .45, (b - p).length * .45); s, e = p + (a - p).normalized() * k, p + (b - p).normalized() * k
        path += [s.lerp(p, t).lerp(p.lerp(e, t), t) for t in (0, .33, .67, 1)]
    bm = bmesh.new(); R = []; n = len(path); side = None
    for i, p in enumerate(path):
        d = (path[(i + 1) % n] - path[i - 1]).normalized() if closed or 0 < i < n - 1 else (path[1] - path[0] if i == 0 else path[-1] - path[-2]).normalized()
        side = (side - d * side.dot(d)).normalized() if side else d.orthogonal().normalized(); up = d.cross(side); R.append([bm.verts.new(p + (side * math.cos(t) + up * math.sin(t)) * r) for t in (k * math.tau / seg for k in range(seg))])
    for a, b in zip(R, R[1:] + (R[:1] if closed else [])):
        for i in range(seg): bm.faces.new((a[i], a[(i + 1) % seg], b[(i + 1) % seg], b[i]))
    if not closed: bm.faces.new(R[0]); bm.faces.new(R[-1][::-1])
    return link(bm, mat)

def lathe(prof, mat, seg=32, axis='X', at=(0, 0, 0), a0=0, a1=math.tau):
    """prof: [(along axis, radius)] closed outline spun about the axis."""
    bm = bmesh.new(); full = a1 - a0 > 6.28; n = seg if full else seg + 1; R = []
    for i in range(n): t = a0 + (a1 - a0) * i / seg; R.append([bm.verts.new((x, r * math.cos(t), r * math.sin(t)) if axis == 'X' else (r * math.cos(t), x, r * math.sin(t)) if axis == 'Y' else (r * math.cos(t), r * math.sin(t), x)) for x, r in prof])
    for i in range(seg):
        a, b = R[i], R[(i + 1) % n]
        for k in range(len(prof)): j = (k + 1) % len(prof); bm.faces.new((a[k], a[j], b[j], b[k]))
    if not full: bm.faces.new(R[0]); bm.faces.new(R[-1][::-1])
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-5); bmesh.ops.translate(bm, vec=at, verts=bm.verts); return link(bm, mat)

def cut(o, *cutters, op='DIFFERENCE'):
    for c in cutters:
        m = o.modifiers.new('b', 'BOOLEAN'); m.object = c; m.operation = op; m.solver = 'EXACT'; c['tool'] = 1; c.hide_render = True
    return o

def bevel(o, w=.012, seg=2, angle=32):
    m = o.modifiers.new('v', 'BEVEL'); m.width = w; m.segments = seg; m.limit_method = 'ANGLE'; m.angle_limit = math.radians(angle); m.use_clamp_overlap = True; return o

def flip(f): return [f(-1), f(1)]

class Model:
    def __init__(s, name): s.name = name; s.P = []; s.N = []; s.M = []
    def add(s, *items, bv=.008, seg=1, limit=.55, split=.7, keep=False):
        """Flattens nested lists, applies the modifiers and keeps the triangles."""
        dg = bpy.context.evaluated_depsgraph_get(); flat = []
        def walk(q):
            for i in q: walk(i) if isinstance(i, (list, tuple)) else flat.append(i)
        walk(items)
        if bv:
            for o in flat:
                if not any(m.type in ('BEVEL', 'SUBSURF') for m in o.modifiers): bevel(o, bv, seg)
        dg.update()
        for o in flat:
            bm = bmesh.new(); bm.from_object(o, dg); bmesh.ops.triangulate(bm, faces=bm.faces[:])
            for _ in range(3):
                e = [e for e in bm.edges if e.calc_length() > split]
                if not e: break
                bmesh.ops.subdivide_edges(bm, edges=e, cuts=1); bmesh.ops.triangulate(bm, faces=bm.faces[:])
            T = np.array([[v.co[:] for v in f.verts] for f in bm.faces]).reshape(-1, 3, 3); M = np.array([f.material_index for f in bm.faces], int); bm.free()
            k = np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1) > 1e-9; T, M = T[k], M[k]
            s.P.append(T); s.N.append(corner_normals(T, limit).reshape(-1, 3, 3)); s.M.append(M)
        if not keep: [bpy.data.objects.remove(o) for o in list(bpy.data.objects)]
        return s
    def shade(s, P, N, T, rays, reach, ground):
        q = np.concatenate([T.reshape(-1, 3), [[-9, ground, -9], [9, ground, -9], [9, ground, 9], [-9, ground, 9]]]) if ground is not None else T.reshape(-1, 3); f = np.arange(len(T) * 3).reshape(-1, 3).tolist() + ([[len(T) * 3 + i for i in range(4)]] if ground is not None else [])
        tree = BVHTree.FromPolygons(q.tolist(), f); rng = random.Random(4); D = []
        while len(D) < rays: v = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1))); D += [v.normalized()] if .05 < v.length < 1 else []
        out = np.ones(len(P)); seen = {}
        for i, (p, n) in enumerate(zip(P, N)):
            k = (*np.round(p, 3), *np.round(n, 1))
            if k in seen: out[i] = seen[k]; continue
            n = Vector(n); o = Vector(p) + n * .006; hit = 0
            for d in D:
                h = (d + n * 1.02).normalized(); r = tree.ray_cast(o, h, reach)
                if r[0] is not None: hit += 1 - .75 * r[3] / reach
            seen[k] = out[i] = 1 - hit / rays
        return out
    def finish(s, near=9000, far=700, rays=22, reach=.9, ground=0, extra=None):
        T, N, M = np.concatenate(s.P), np.concatenate(s.N), np.concatenate(s.M); table = sorted(S.values(), key=lambda v: v[0])
        def index(T, N, M):
            P, n, m = T.reshape(-1, 3), N.reshape(-1, 3), np.repeat(M, 3); _, first, inv = np.unique(np.c_[np.round(P, 4), np.round(n, 1), m], axis=0, return_index=True, return_inverse=True); return P[first], n[first], m[first], inv.ravel().reshape(-1, 3)
        V, W, vm, ix = index(T, N, M); ao = s.shade(V, W, T, rays, reach, ground); seen = (ao[ix] > .03).any(1); raw = len(T); T, N, M, A3 = T[seen], N[seen], M[seen], ao[ix][seen].ravel()  # what nothing can see goes
        P, n, m = T.reshape(-1, 3), N.reshape(-1, 3), np.repeat(M, 3); kd = kdtree.KDTree(len(P)); [kd.insert(p, i) for i, p in enumerate(P)]; kd.balance(); verts = {}; out = []; lods = []
        for target in (near, far):
            A = T if target >= len(T) else simplify_part(P, np.zeros((len(P), 2)), np.arange(len(P)).reshape(-1, 3), target)[0]
            fn = np.cross(A[:, 1] - A[:, 0], A[:, 2] - A[:, 0]); fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12); I = []
            for t in range(len(A)):
                if A is T: q = [t * 3, t * 3 + 1, t * 3 + 2]; surface = M[t]; nm = [n[i] for i in q]
                else:
                    around = [q for k in range(3) for q in kd.find_n(A[t, k], 10)]; vote = {}
                    for _, i, d in around: vote[m[i]] = vote.get(m[i], 0) + max(0, float(n[i] @ fn[t])) ** 3 / (.004 + d)
                    surface = max(vote, key=vote.get); q = [max(around[k * 10:k * 10 + 10], key=lambda q: float(n[q[1]] @ fn[t]) - q[2] * 12 + (.8 if m[q[1]] == surface else 0))[1] for k in range(3)]; nm = [n[i] if n[i] @ fn[t] > .55 else fn[t] for i in q]
                tri = []
                for k in range(3):
                    key = (*np.round(A[t, k], 4), *np.round(nm[k], 1), int(surface)); i = verts.get(key)
                    if i is None: i = verts[key] = len(out); out.append((A[t, k], nm[k], surface, A3[q[k]]))
                    tri.append(i)
                if len(set(tri)) == 3: I.append(tri)
            lods.append(np.array(I, int).reshape(-1, 3))
        vm = [o[2] for o in out]; sh = np.array([o[3] for o in out]); col = np.array([table[i][1] for i in vm]) * (.12 + .88 * sh[:, None]); print('PART', s.name, 'made', raw, 'seen', len(T), 'kept', [len(l) for l in lods], 'verts', len(out), 'shade', sh.mean().round(2))
        return dict(name=s.name, pos=np.array([o[0] for o in out]), nrm=np.array([o[1] for o in out]), uv=np.array([[table[i][2], table[i][3]] for i in vm]), col=np.c_[np.sqrt(np.clip(col / 2, 0, 1)), [table[i][4] for i in vm]], lods=lods, extra=extra or {})

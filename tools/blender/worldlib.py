"""World models: hard.py's shapes, but every face names one of the seamless surfaces of
surfaces.py (or glass, lamp, plain paint) plus a tint. Written for src/materials/world.js.
Each vertex carries the surface id and the axis its texture is projected along."""
import numpy as np, hard, bpy, bmesh, math
from hard import *
from hard import S, Model, corner_normals
S.clear(); hard._names = None
LAYER = {n: i for i, n in enumerate('stucco stucco_worn brick concrete precast block corrugated paint rust steel roofing rooftile planks asphalt pavers tiles grass dirt rock snow gravel tread canvas bark'.split())}
LAYER.update(glass=24, matte=25, gloss=26, lamp=27, leaf=28, glassin=29, WALL=30, TRIM=31, INNER=32, TINT=33)
FACT = {}
def ws(name, layer, tint=1, turn=0):
    """tint: hex (sRGB) or a grey multiplier; turn=1 runs the texture the other way."""
    surf(name, 1, .5); t = srgb(tint) if isinstance(tint, str) else np.ones(3) * tint; FACT[S[name][0]] = (LAYER[layer], t, turn)
for a in (('WALL', 'WALL'), ('TRIM', 'TRIM'), ('INNER', 'INNER'), ('TINT', 'TINT'), ('conc', 'concrete'), ('concd', 'concrete', .55), ('precast', 'precast'), ('block', 'block'), ('stucco', 'stucco'), ('brick', 'brick'), ('steel', 'steel'), ('steeld', 'steel', .35), ('rust', 'rust'), ('corr', 'corrugated'), ('corrd', 'corrugated', .45), ('corrh', 'corrugated', 1, 1),
          ('white', 'paint', .95), ('grey', 'paint', .45), ('dark', 'paint', .10), ('green', 'paint', '#5a6b4c'), ('teal', 'paint', '#4c7076'), ('blue', 'paint', '#3f5f86'), ('red', 'paint', '#9a3a2c'), ('yellow', 'paint', '#c99a2e'), ('orange', 'paint', '#c4622a'), ('olive', 'paint', '#5d5f43'), ('brown', 'paint', '#6b4a35'), ('sand', 'paint', '#a8977a'),
          ('wood', 'planks'), ('woodx', 'planks', 1, 1), ('woodd', 'planks', .5), ('woodl', 'planks', 1.5), ('roof', 'roofing'), ('tile', 'rooftile'), ('floor', 'tiles'), ('paver', 'pavers'), ('asphalt', 'asphalt'), ('gravel', 'gravel'), ('dirt', 'dirt'), ('rock', 'rock'), ('snow', 'snow'), ('grass', 'grass'), ('tread', 'tread'),
          ('canvas', 'canvas'), ('canvasg', 'canvas', '#6e7150'), ('canvasb', 'canvas', '#4f6682'), ('canvasr', 'canvas', '#9c4436'), ('sack', 'canvas', '#b59f73'), ('bark', 'bark'), ('glass', 'glass', '#1b2a30'), ('glassl', 'glass', '#7d98a0'), ('glassin', 'glassin'), ('black', 'matte', .012), ('rubber', 'matte', .022), ('cream', 'matte', '#cfc6ae'), ('curtain', 'matte', '#a59a86'), ('cloth', 'matte', '#5d6470'), ('leafd', 'matte', '#33451f'), ('chrome', 'gloss', .8), ('lamp', 'lamp', '#fff0cf'), ('lampr', 'lamp', '#ff3a20'), ('lampg', 'lamp', '#7dff90')): ws(*a)
parts = []
sm = lambda a, b, v: np.clip((v - a) / (b - a), 0, 1)

def tris(items, bv, seg, limit, split):
    m = Model('t'); m.add(items, bv=bv, seg=seg, limit=limit, split=split, keep=True)
    return m
def decimate(items, k):
    for o in items:
        if isinstance(o, (list, tuple)): decimate(o, k)
        elif len(o.data.polygons) > 12 or o.modifiers: m = o.modifiers.new('d', 'DECIMATE'); m.ratio = k
def out(name, near, far=None, *, dec=None, dfar=None, bv=0, seg=1, limit=.55, split=9, rays=18, reach=.7, ground=0, extra=None, shade=.85):
    """near/far: lists of shapes. far=None makes the near mesh serve both. Origin and scale are kept."""
    P, N, M, A, I = [], [], [], [], []; verts = {}; lods = []; col = []
    if dec: decimate(near, dec)
    built = [tris(near, bv, seg, limit, split)]
    if dfar: decimate(near, dfar); far = near
    if far is not None: built.append(tris(far, 0, 1, limit, 99))
    [bpy.data.objects.remove(o) for o in list(bpy.data.objects)]
    for m in built:
        T, Nm, Ms = np.concatenate(m.P), np.concatenate(m.N), np.concatenate(m.M); fn = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); ax = np.abs(fn).argmax(1)
        Pq = T.reshape(-1, 3); nq = Nm.reshape(-1, 3); ao = m.shade(Pq, nq, T, rays, reach, ground); ix = []
        for t in range(len(T)):
            lay, tint, turn = FACT[Ms[t]]; tri = []
            for k in range(3):
                q = t * 3 + k; key = (*np.round(Pq[q], 3), *np.round(nq[q], 1), int(Ms[t]), int(ax[t])); i = verts.get(key)
                if i is None: i = verts[key] = len(P); P.append(Pq[q]); N.append(nq[q]); M.append((lay, ax[t] + 3 * turn)); col.append((*tint, 1 - shade * (1 - ao[q])))
                tri.append(i)
            if len(set(tri)) == 3: ix.append(tri)
        lods.append(np.array(ix, int))
    if len(lods) == 1: lods *= 2
    col = np.array(col); M = np.array(M); c = np.c_[np.sqrt(np.clip(col[:, :3] / 2, 0, 1)), np.clip(col[:, 3], 0, 1)]
    print('PART', name, [len(l) for l in lods], 'verts', len(P)); parts.append(dict(name=name, pos=np.array(P), nrm=np.array(N), uv=M / 255., col=c, lods=lods, extra=extra or {}))

def quads(Q, mat):
    """Loose quads / triangles given as point lists (front side counter-clockwise)."""
    bm = bmesh.new()
    for q in Q: bm.faces.new([bm.verts.new(p) for p in q])
    for f in bm.faces: f.material_index = S[mat][0]
    me = bpy.data.meshes.new('m'); bm.to_mesh(me); bm.free(); hard._names = hard._names or [bpy.data.materials.new(n) for n in S]; [me.materials.append(m) for m in hard._names]; o = bpy.data.objects.new('o', me); bpy.context.scene.collection.objects.link(o); return o
def panel(xs, ys, holes, t=.24, out_='WALL', in_='INNER', reveal='TRIM', z=0, back=True):
    """A wall seen from +Z, front face at z, cut on the lines xs, ys; holes = set of (i, j) cells left open."""
    F, B, R = [], [], []; nx, ny = len(xs) - 1, len(ys) - 1; b = z - t
    for i in range(nx):
        for j in range(ny):
            x0, x1, y0, y1 = xs[i], xs[i + 1], ys[j], ys[j + 1]
            if (i, j) in holes:
                if (i - 1, j) not in holes: R.append([(x0, y0, b), (x0, y0, z), (x0, y1, z), (x0, y1, b)][::-1])
                if (i + 1, j) not in holes: R.append([(x1, y0, b), (x1, y0, z), (x1, y1, z), (x1, y1, b)])
                if (i, j - 1) not in holes: R.append([(x0, y0, z), (x1, y0, z), (x1, y0, b), (x0, y0, b)])
                if (i, j + 1) not in holes: R.append([(x0, y1, z), (x1, y1, z), (x1, y1, b), (x0, y1, b)][::-1])
            else:
                F.append([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)])
                if back: B.append([(x0, y0, b), (x1, y0, b), (x1, y1, b), (x0, y1, b)][::-1])
    return [quads(F, out_)] + ([quads(B, in_)] if B else []) + ([quads(R, reveal)] if R else [])
def write(path):
    import pack; print('bytes', pack.write(path, parts, {}))

# ---- shapes shared by props.py and sets.py
pi = math.pi; tau = math.tau
B = lambda x0, x1, y0, y1, z0, z1, m, bv=0: (lambda o: bevel(o, bv, 1) if bv else o)(box(x1 - x0, y1 - y0, z1 - z0, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, m))
both = lambda *f: [g(s) for g in f for s in (-1, 1)]
ringp = lambda n, r, a0=0: [(r * math.cos(a0 + i * tau / n), r * math.sin(a0 + i * tau / n)) for i in range(n)]
def tube(prof, mat, seg=32): return lathe([(y, r) for y, r in prof], mat, seg, 'Y')      # solid outline [(y, r)]
def skin(prof, mat, seg=32, thick=.06): return lathe([(y, r) for y, r in prof] + [(y, r - thick) for y, r in prof[::-1]], mat, seg, 'Y')
def ladder(x, z, y0, y1, face=1, cage=True):
    r = [rod((x + s * .22, y0, z), (x + s * .22, y1, z), .018, 'yellow', 5) for s in (-1, 1)] + [rod((x - .22, y, z), (x + .22, y, z), .012, 'yellow', 4) for y in np.arange(y0 + .3, y1, .3)]
    if cage: r += [pipe([(x - .3, y, z), (x - .3, y, z + face * .55), (x + .3, y, z + face * .55), (x + .3, y, z)], .012, 'yellow', 4, .25) for y in np.arange(y0 + 2.2, y1, .9)] + [rod((x + d, y0 + 2.2, z + face * .55), (x + d, y1, z + face * .55), .01, 'yellow', 4) for d in (-.2, 0, .2)]
    return r
def rails(pts, y, h=1.0, m='yellow', step=1.2):
    r = []
    for a, b in zip(pts, pts[1:]):
        L = math.dist(a, b); n = max(1, round(L / step)); r += [rod((a[0], y + k, a[1]), (b[0], y + k, b[1]), .02, m, 5) for k in (h, h * .5)] + [rod((a[0] + (b[0] - a[0]) * i / n, y, a[1] + (b[1] - a[1]) * i / n), (a[0] + (b[0] - a[0]) * i / n, y + h, a[1] + (b[1] - a[1]) * i / n), .02, m, 5) for i in range(n + 1)]
    return r
def truss(a, b, h, w, n, m, r=.07, d=.045):
    """Square lattice beam from a to b."""
    a, b = Vector(a), Vector(b); t = (b - a).normalized(); up = Vector((0, 1, 0)) if abs(t.y) < .9 else Vector((1, 0, 0)); s = t.cross(up).normalized(); u = s.cross(t); C = [s * (i * w / 2) + u * (j * h / 2) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; o = []
    o += [rod(a + c, b + c, r, m, 5) for c in C]
    for i in range(n):
        p, q = a.lerp(b, i / n), a.lerp(b, (i + 1) / n)
        for k in range(4): c, e = C[k], C[(k + 1) % 4]; c, e = (c, e) if i % 2 else (e, c); o.append(rod(p + c, q + e, d, m, 4))
    return o

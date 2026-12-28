"""Gear modelled from scratch around the finished balaclava head and vest, in the game's bind pose, in metres.
Colour alpha 1 means "takes the operator's tint"; 0 keeps the colour given here."""
import math, bmesh, numpy as np
from mathutils import Matrix, Euler, Vector
from partlib import *
PART = {}  # finished parts by name, for `faces`
rng = np.random.default_rng(11)
srgb = lambda h: np.array([(lambda v: v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4)(int(h[i:i + 2], 16) / 255) for i in (1, 3, 5)])
def paint(h, tinted=False): return np.r_[np.sqrt(np.clip(srgb(h) * .57, 0, 1)), 1.0 if tinted else 0.0]  # .57: tile brightness and the shader's gain

class Gear:
    def __init__(s, name, tile='hard', scale=5): s.name, s.tile, s.scale, s.T, s.C, s.W, s.uv = name, tile, scale, [], [], [], []
    def tris(s, T, colour, bones, uv=None):
        T = np.asarray(T, float).reshape(-1, 3, 3); w = np.zeros(len(NAMES))
        for b, k in ({bones: 1} if isinstance(bones, str) else bones).items(): w[NAMES.index(b)] = k
        s.T.append(T); s.C.append(np.tile(colour, (len(T) * 3, 1))); s.W.append(np.tile(w / w.sum(), (len(T) * 3, 1)))
        s.uv.append(uv if uv is not None else np.full((len(T), 3, 2), np.nan)); return s
    def bm(s, b, colour, bones, m=None):
        if m is not None: b.transform(m)
        bmesh.ops.triangulate(b, faces=b.faces[:]); T = [[v.co[:] for v in f.verts] for f in b.faces]; b.free(); return s.tris(T, colour, bones)
    def box(s, c, size, colour, bones, rot=(0, 0, 0), bevel=.01, seg=2, taper=1.0):
        b = bmesh.new(); bmesh.ops.create_cube(b, size=1); bmesh.ops.scale(b, vec=size, verts=b.verts)
        for v in b.verts:
            if v.co.y > 0: v.co.x *= taper; v.co.z *= taper
        if bevel: bmesh.ops.bevel(b, geom=b.edges[:], offset=min(bevel, min(size) * .49), segments=seg, affect='EDGES', profile=.5)
        return s.bm(b, colour, bones, Matrix.Translation(c) @ Euler([math.radians(a) for a in rot]).to_matrix().to_4x4())
    def rod(s, a, b_, r, colour, bones, r2=None, seg=10):
        a, b_ = Vector(a), Vector(b_); d = b_ - a; b = bmesh.new(); bmesh.ops.create_cone(b, cap_ends=True, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=d.length)
        return s.bm(b, colour, bones, Matrix.Translation((a + b_) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4())
    def ball(s, c, size, colour, bones, rot=(0, 0, 0), keep=None, seg=16):
        b = bmesh.new(); bmesh.ops.create_uvsphere(b, u_segments=seg, v_segments=seg // 2 + 2, radius=1)
        if keep: bmesh.ops.delete(b, geom=[f for f in b.faces if not keep(f.calc_center_median())], context='FACES')
        return s.bm(b, colour, bones, Matrix.Translation(c) @ Euler([math.radians(a) for a in rot]).to_matrix().to_4x4() @ Matrix.Diagonal((*size, 1)))
    def grid(s, f, nu, nv, colour, bones, two=False, closed=False):
        P = np.array([[f(i / nu, j / nv) for j in range(nv + 1)] for i in range(nu + 1)]); T = []
        for i in range(nu):
            for j in range(nv):
                a, b, c, d = P[i, j], P[i + 1, j], P[i + 1, j + 1], P[i, j + 1]; T += [[a, b, c], [a, c, d]]
                if two: T += [[a, c, b], [a, d, c]]
        return s.tris(T, colour, bones)
    def done(s, near=None, far=.25, body='gear'):
        T = np.concatenate(s.T); C = np.concatenate(s.C); W = np.concatenate(s.W); U = np.concatenate(s.uv)
        fn = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); ok = np.linalg.norm(fn, axis=1) > 1e-10; T, U, fn = T[ok], U[ok], fn[ok]; k = np.repeat(ok, 3); C, W = C[k], W[k]
        un = fn / np.linalg.norm(fn, axis=1, keepdims=True); P = T.reshape(-1, 3); key = {}
        for i, q in enumerate(map(tuple, np.round(P, 5))): key.setdefault(q, []).append(i)
        N = np.zeros_like(P)
        for ids in key.values():
            f = np.array(ids) // 3; d = un[f] @ un[f].T
            for a, i in enumerate(ids): N[i] = (fn[f] * (d[a] > .6)[:, None]).sum(0)
        N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
        ax = np.abs(un).argmax(1); q = T * s.scale  # box-mapped where no UV was given
        B = np.where(ax[:, None, None] == 0, q[..., [2, 1]], np.where(ax[:, None, None] == 1, q[..., [0, 2]], q[..., [0, 1]])); B = B - np.floor(B.min(1, keepdims=True)); B = B / np.maximum(1, B.max((1, 2), keepdims=True))
        U = np.where(np.isnan(U), B, U); n = len(T)
        add(s.name, P, N, W, U.reshape(-1, 2), np.arange(n * 3).reshape(-1, 3), s.tile, n if near is None else near, max(8, int(n * far)), col=C, body=body)

def faces(name, keep, off, lod=0):
    """Triangles of a finished part, pushed outward: the way to make things that fit."""
    p = PART[name]; I = p['lods'][lod]; key = np.unique(np.round(p['pos'], 4), axis=0, return_inverse=True)[1].ravel(); N = np.zeros((key.max() + 1, 3)); np.add.at(N, key, p['nrm']); N = (N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9))[key]
    P = p['pos']; o = off(P) if callable(off) else off; Q = P + N * np.reshape(o, (-1, 1) if np.ndim(o) else ()); return Q[I[keep(P[I].mean(1))]]

def clip(T, field):
    """Cut triangles along field(points) = 0 and keep the positive side: clean edges on a coarse mesh."""
    out = []
    for t, d in zip(T, field(T.reshape(-1, 3)).reshape(-1, 3)):
        if (d > 0).all(): out.append(t); continue
        if (d <= 0).all(): continue
        q = []
        for i in range(3):
            j = (i + 1) % 3
            if d[i] > 0: q.append(t[i])
            if (d[i] > 0) != (d[j] > 0): q.append(t[i] + (t[j] - t[i]) * d[i] / (d[i] - d[j]))
        out += [np.array([q[0], q[k], q[k + 1]]) for k in range(1, len(q) - 1)]
    return np.array(out)
def split4(T): a, b, c = T[:, 0], T[:, 1], T[:, 2]; m, n, o = (a + b) / 2, (b + c) / 2, (a + c) / 2; return np.concatenate([np.stack(q, 1) for q in ((a, m, o), (m, b, n), (o, n, c), (m, n, o))])
def rim(T, depth):
    """Closes the open edge of a sheet with a short wall going inward."""
    key = np.unique(np.round(T.reshape(-1, 3), 4), axis=0, return_inverse=True)[1].reshape(-1, 3); E = {}
    for t in range(len(T)):
        for i in range(3): a, b = key[t, i], key[t, (i + 1) % 3]; E[a, b] = (T[t, i], T[t, (i + 1) % 3])
    out = []
    for (a, b), (p, q) in E.items():
        if a == b or (b, a) in E: continue
        c = np.array([0, 1.63, .0]); p2, q2 = (v - unit((v - c) * [1, .5, 1]) * depth for v in (p, q)); out += [[p, p2, q], [q, p2, q2]]
    return np.array(out)

WHITE = np.array([.75, .75, .75, 0]); BLACK, DARK, STEEL, STRAP = paint('#17181a'), paint('#26282b'), paint('#5b6066'), paint('#3b382f'); TINT = paint('#808080', True)
def lens(r, h, y, drop=0): return lambda u, v: ((lambda a: (math.sin(a) * (.083 + r), y + (v - .5) * h * (1 - .5 * abs(u - .5) ** 1.5) - (max(0, .10 - abs(u - .5)) * drop * (1 - v)) * -1, .012 + math.cos(a) * (.114 + r)))((u - .5) * 2.35))
WORN = np.array([1.38, 1.38, 1.38, 1])
def plate(G_, f, colour, bones, t=.012, r=.22, nu=12, nv=6):
    """A solid plate on the surface f(u, v), corners rounded by r, edges rolled over and rubbed bright."""
    def at(u, v):
        e = max(0, (abs(v - .5) - (.5 - r)) / r); k = 1 - r * (1 - math.sqrt(max(0, 1 - e * e))) * 1.3; return np.array(f(.5 + (u - .5) * k, v), float)
    us, vs = (np.r_[0, .012, .05, np.linspace(.12, .88, n - 3), .95, .988, 1] for n in (nu, nv)); us, vs = us, vs; P = np.array([[at(u, v) for v in vs] for u in us]); N = np.cross(np.gradient(P, axis=0), np.gradient(P, axis=1)); N /= np.maximum(np.linalg.norm(N, axis=2, keepdims=True), 1e-9); mid = P.mean((0, 1)); N *= np.sign((N * (P - np.array([0 if abs(mid[0]) < .05 else mid[0] * .75, mid[1], -.02 if abs(mid[0]) < .05 else mid[2] - .1]))).sum(2).mean() or 1)
    ed = lambda n, a: np.minimum(np.arange(n), n - 1 - np.arange(n)); H = np.minimum(ed(len(us), 0)[:, None], ed(len(vs), 0)[None, :]); O = P + N * (t * np.choose(np.minimum(H, 3), [.0, .62, .95, 1.0]))[..., None]; T, C = [], []
    for i in range(len(us) - 1):
        for j in range(len(vs) - 1):
            q = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]; a, b, c, d = (O[k] for k in q); out = np.cross(b - a, c - a) @ N[i, j] > 0
            for tri in ((0, 1, 2), (0, 2, 3)): w = tri if out else tri[::-1]; T.append([O[q[k]] for k in w]); C += [colour * WORN if H[q[k]] in (1, 2) else colour * [.7, .7, .7, 1] if H[q[k]] == 0 else colour for k in w]; T.append([P[q[k]] for k in w[::-1]]); C += [BLACK] * 3
    w = np.zeros(len(NAMES))
    for b, k in ({bones: 1} if isinstance(bones, str) else bones).items(): w[NAMES.index(b)] = k
    T = np.array(T); G_.T.append(T); G_.C.append(np.clip(np.array(C), 0, 1)); G_.W.append(np.tile(w / w.sum(), (len(T) * 3, 1))); G_.uv.append(np.full((len(T), 3, 2), np.nan))
def limb(a, b, out, R, s0, s1, arc, ridge=0, flare=0):
    d = unit(b - a); o = unit(out - d * (out @ d)); k = np.cross(d, o); L_ = np.linalg.norm(b - a)
    return lambda u, v: (lambda t: a + d * (s0 + (s1 - s0) * v) * L_ + (o * math.cos(t) + k * math.sin(t)) * (R + flare * (v - .5) + ridge * math.exp(-(t / .22) ** 2)))((u - .5) * arc)

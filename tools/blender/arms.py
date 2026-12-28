"""The first-person arms: jacket sleeve, rolled sleeve over a bare forearm, watch, steel guard.

  blender -b --factory-startup -P tools/blender/arms.py -- sim <work folder> <fore|upper|roll>
  blender -b --factory-startup -P tools/blender/arms.py -- pack <work folder> <out folder>

Arm space: joint at the origin, bone along -Z, back of the hand +Y, thumb +X (a
left arm; the game mirrors it). The cloth is simulated: a sleeve cut longer and
wider than the arm is pushed down it until it gathers. Every piece is a grid of
(around, along), so its texture is computed from the full simulation directly.
"""
import sys, os, math, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, numpy as np
import pack
A = sys.argv[sys.argv.index('--') + 1:]; MODE, WORK = A[0], os.path.abspath(A[1]); T0 = time.time()
say = lambda *a: print(*a, f'{time.time() - T0:.1f}s', flush=True)
pi = math.pi; UP, FORE = .33, .30
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
bump = lambda x, w: np.exp(-(x / w) ** 2)
turn = lambda a: (a + .5) % 1 - .5  # signed distance around, in turns

def ring(u, rx, ry, cx=0, cy=0):
    """Around the limb from the seam underneath: u .25 = thumb side, .5 = back of the hand."""
    a = 2 * pi * u; return np.stack([cx + np.sin(a) * rx, cy - np.cos(a) * ry], -1)

# ---- the arm inside ---------------------------------------------------------------
def flesh(u, z):
    """Bare forearm surface: wrist at z -FORE, elbow at 0."""
    t = np.clip(-z / FORE, -.2, 1.05); k = [0, .12, .28, .45, .62, .80, .92, 1.05]
    rx = np.interp(t, k, [.0425, .0455, .0470, .0440, .0385, .0325, .0300, .0300]); ry = np.interp(t, k, [.0415, .0425, .0420, .0385, .0325, .0262, .0232, .0228])
    e = lambda at, w, zc, zw: np.exp(-(turn(u - at) / w) ** 2 - ((t - zc) / zw) ** 2)
    h = .0052 * e(.32, .070, .24, .22) + .0032 * e(.47, .055, .33, .20) + .0040 * e(.02, .085, .32, .20) + .0030 * e(.86, .07, .28, .24)      # brachioradialis, extensors, flexors
    h -= .0022 * e(.40, .018, .42, .26) + .0016 * e(.55, .016, .48, .26) + .0020 * e(.19, .018, .40, .26)                                 # grooves between them
    h += .0016 * e(.66, .020, .55, .45) + .0030 * np.exp(-(turn(u - .62) / .035) ** 2 - ((t - .945) / .030) ** 2)                          # ulna and its knob at the wrist
    h += .0013 * (e(-.02, .010, .92, .12) + e(.035, .009, .92, .12))                                                                      # tendons
    return rx, ry, h
def bare(u, z):
    rx, ry, h = flesh(u, z); p = ring(u, rx + h, ry + h); return np.concatenate([p, z[..., None]], -1)

SIM = dict(  # rest length and girth against where the ends finish; (z, rx, ry) of both ends
    fore=dict(z0=.050, z1=-.262, long=1.26, r0=(.0600, .0585), r1=(.0385, .0310), wide=(.0640, .0580), nu=100, nv=100, twist=.20),
    upper=dict(z0=.075, z1=-.375, long=1.12, r0=(.0760, .0760), r1=(.0600, .0590), wide=(.0740, .0660), nu=72, nv=72, twist=.12),
    roll=dict(z0=.050, z1=-.108, long=1.34, r0=(.0600, .0585), r1=(.0530, .0500), wide=(.0640, .0610), nu=100, nv=56, twist=.10))

if MODE == 'sim':
    name = A[2]; C = SIM[name]; K = 10.; nu, nv = C['nu'], C['nv']; rng = np.random.default_rng(len(name)); bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
    u = np.arange(nu) / nu; v = np.linspace(0, 1, nv); U, V = np.meshgrid(u, v); L = C['z0'] - C['z1']; mid = (C['z0'] + C['z1']) / 2
    def tube(long, w0, w1, twist, ends):
        z = mid + L * long * (.5 - V); k = V; rx = w0[0] + (w1[0] - w0[0]) * k; ry = w0[1] + (w1[1] - w0[1]) * k
        if ends: q = np.maximum(sm(.10, 0, V), sm(.86, 1, V)); bx, by = C['r0'][0] + (C['r1'][0] - C['r0'][0]) * V, C['r0'][1] + (C['r1'][1] - C['r0'][1]) * V; rx, ry = rx + (bx - rx) * q, ry + (by - ry) * q
        p = ring(U + twist * V / (2 * pi) * 2, rx, ry); return np.concatenate([p, z[..., None]], -1)
    big = tube(C['long'], C['wide'], C['wide'] if name != 'fore' else (.056, .049), 0, False); wob = sum(np.sin(2 * pi * (a * U + b * V) + rng.random() * 9) for a, b in ((2, 3), (3, 5), (5, 4), (4, 9), (1, 7))) * .00035; big[..., :2] *= (1 + wob / .05)[..., None]
    end = tube(1, C['wide'], C['wide'] if name != 'fore' else (.056, .049), C['twist'], True)
    idx = np.arange(nu * nv).reshape(nv, nu); F = np.stack([idx[:-1], np.roll(idx, -1, 1)[:-1], np.roll(idx, -1, 1)[1:], idx[1:]], -1).reshape(-1, 4)
    me = bpy.data.meshes.new('s'); me.from_pydata((big.reshape(-1, 3) * K).tolist(), [], F.tolist()); o = bpy.data.objects.new('s', me); sc.collection.objects.link(o)
    o.shape_key_add(name='Basis'); k = o.shape_key_add(name='in'); k.data.foreach_set('co', (end.reshape(-1, 3) * K).ravel()); k.value = 0; k.keyframe_insert('value', frame=1); k.value = 1; k.keyframe_insert('value', frame=34)
    g = o.vertex_groups.new(name='pin'); [g.add(idx[r].tolist(), 1., 'REPLACE') for r in (0, 1, nv - 2, nv - 1)]
    # the arm it slides on
    zz = np.linspace(.12, -.40, 70); a = np.arange(48) / 48; UU, ZZ = np.meshgrid(a, zz); q = bare(UU, ZZ)
    if name == 'upper': r = np.interp(-ZZ, [-.12, 0, .12, .33, .4], [.058, .057, .054, .044, .043]); q = np.concatenate([ring(UU, r, r * 1.05), ZZ[..., None]], -1)
    i2 = np.arange(q.shape[0] * 48).reshape(-1, 48); mb = bpy.data.meshes.new('b'); mb.from_pydata((q.reshape(-1, 3) * K).tolist(), [], np.stack([i2[:-1], np.roll(i2, -1, 1)[:-1], np.roll(i2, -1, 1)[1:], i2[1:]], -1).reshape(-1, 4).tolist()); b = bpy.data.objects.new('b', mb); sc.collection.objects.link(b); bpy.context.view_layer.update()
    if np.einsum('ij,ij->i', np.array([p.normal[:] for p in mb.polygons]), np.array([p.center[:] for p in mb.polygons]) * [1, 1, 0]).mean() < 0: mb.flip_normals()
    b.modifiers.new('c', 'COLLISION'); b.collision.thickness_outer = .012; b.collision.cloth_friction = 12
    m = o.modifiers.new('c', 'CLOTH'); s = m.settings; s.quality = 4; s.mass = .22; s.tension_stiffness = s.compression_stiffness = 18; s.shear_stiffness = 6; s.bending_stiffness = .9; s.tension_damping = s.compression_damping = 9; s.shear_damping = 6; s.bending_damping = .6; s.air_damping = 2; s.vertex_group_mass = 'pin'
    cs = m.collision_settings; cs.collision_quality = 2; cs.distance_min = .012; cs.use_self_collision = True; cs.self_distance_min = .012
    sc.gravity = (0, -5, 0); m.point_cache.frame_start = 1; m.point_cache.frame_end = 50; sc.frame_end = 50
    for f in range(1, 51):
        sc.frame_set(f)
        if f % 10 == 0: say('frame', f)
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); P = np.empty(len(e.vertices) * 3); e.vertices.foreach_get('co', P); P = P.reshape(nv, nu, 3) / K; r = np.hypot(P[..., 0], P[..., 1]); say(name, 'radius', r.min().round(4), r.max().round(4), 'z', P[..., 2].min().round(3), P[..., 2].max().round(3)); np.save(f'{WORK}/{name}.npy', P); sys.exit()

# ======================================================================= pack
OUT = os.path.abspath(A[2]).replace('\\', '/'); SIZE = 2048; maps = {k: np.zeros((SIZE, SIZE, 3), np.float32) for k in ('nrm', 'col', 'orm')}; maps['nrm'][:] = [.5, .5, 1]; maps['col'][:] = .4; maps['orm'][:] = [1, .9, 0]; parts = []; PAD = 6
def cubic(P, V, U):
    """Smooth sampling of a (along, around) grid; around wraps."""
    nv, nu = P.shape[:2]; y = V * (nv - 1); x = U * nu; iy = np.clip(np.floor(y).astype(int), 0, nv - 2); ix = np.floor(x).astype(int); fy, fx = y - iy, x - ix
    w = lambda t: ((-t ** 3 + 3 * t ** 2 - 3 * t + 1) / 6, (3 * t ** 3 - 6 * t ** 2 + 4) / 6, (-3 * t ** 3 + 3 * t ** 2 + 3 * t + 1) / 6, t ** 3 / 6); wy, wx = w(fy), w(fx); out = 0
    for a in range(4):
        r = np.clip(iy + a - 1, 0, nv - 1)
        for b in range(4): out = out + P[r, (ix + b - 1) % nu] * (wy[a] * wx[b])[..., None]
    return out
def noise(u, v, fu, fv, seed, oct_=4):
    """Value noise that wraps around the limb."""
    r = np.random.default_rng(seed); out = 0; amp = .5; tot = 0
    for o in range(oct_):
        g = r.random((fv + 2, fu)); x, y = u * fu, v * fv; i, j = np.floor(x).astype(int), np.clip(np.floor(y).astype(int), 0, fv); s, t = x - i, y - np.floor(y); s, t = s * s * (3 - 2 * s), t * t * (3 - 2 * t)
        out = out + amp * ((g[j, i % fu] * (1 - s) + g[j, (i + 1) % fu] * s) * (1 - t) + (g[j + 1, i % fu] * (1 - s) + g[j + 1, (i + 1) % fu] * s) * t); tot += amp; amp *= .55; fu *= 2; fv *= 2
    return out / tot
def soft(a, k):
    for _ in range(k): a = (np.roll(a, 1, 1) + np.roll(a, -1, 1) + np.concatenate([a[:1], a[:-1]]) + np.concatenate([a[1:], a[-1:]]) + 2 * a) / 6
    return a
def far(a):
    """Wide blur, worked out on every fourth texel."""
    h, w = a.shape; q = soft(a[::4, ::4], 10); return soft(np.repeat(np.repeat(q, 4, 0), 4, 1)[:h, :w], 5)
unit = lambda n: n / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-9)
def normals(P, wrap=True):
    du = (np.roll(P, -1, 1) - np.roll(P, 1, 1)) if wrap else np.gradient(P, axis=1); dv = np.gradient(P, axis=0); n = unit(np.cross(dv, du)); return n * (1 if np.einsum('ijk,ijk->', n, P * [1, 1, 0]) > 0 else -1), du, dv
def piece(name, kind, x0, y0, w, h, nu, nv, surface, paint):
    """`surface(U, V, fine)` gives points; `paint` turns their shape into colour and roughness. x0.. is its place on the sheet."""
    ww, hh = w - 2 * PAD, h - 2 * PAD; U, V = np.meshgrid((np.arange(w) - PAD + .5) / ww, np.clip((np.arange(h) - PAD + .5) / hh, 0, 1))
    P, hgt = surface(U % 1, V, True); st = 1 / ww; P2, _ = surface((U + st) % 1, V, False); P1, _ = surface((U - st) % 1, V, False)
    base, _ = surface(U % 1, V, False); du = P2 - P1; dv = np.gradient(base, axis=0); N = unit(np.cross(dv, du)); N *= 1 if np.einsum('ijk,ijk->', N, base * [1, 1, 0]) > 0 else -1
    # fine relief is a height in metres on top of the surface
    lu = np.linalg.norm(du, axis=-1) / 2; lv = np.linalg.norm(dv, axis=-1); gu = np.gradient(hgt, axis=1) / np.maximum(lu, 1e-6); gv = np.gradient(hgt, axis=0) / np.maximum(lv, 1e-6)
    n = unit(N - unit(du) * gu[..., None] - unit(dv) * gv[..., None])
    # the mesh the game draws, and its own interpolated normals under every texel
    gu_, gv_ = np.meshgrid(np.arange(nu + 1) / nu, np.linspace(0, 1, nv + 1)); low, _ = surface(gu_ % 1, gv_, False); ln, _, _ = normals(low[:, :-1]); ln = np.concatenate([ln, ln[:, :1]], 1)
    X, Y = np.clip(U, 0, 1) * nu, V * nv; i, j = np.clip(X.astype(int), 0, nu - 1), np.clip(Y.astype(int), 0, nv - 1); s, t = (X - i)[..., None], (Y - j)[..., None]
    lerp = lambda G: (G[j, i] * (1 - s) + G[j, i + 1] * s) * (1 - t) + (G[j + 1, i] * (1 - s) + G[j + 1, i + 1] * s) * t
    M = unit(lerp(ln)); tu = low[j, i + 1] - low[j, i]; T = unit(tu - M * np.einsum('ijk,ijk->ij', tu, M)[..., None]); tv = low[j + 1, i] - low[j, i]; B = unit(tv - M * np.einsum('ijk,ijk->ij', tv, M)[..., None])
    tn = np.stack([np.einsum('ijk,ijk->ij', n, T), -np.einsum('ijk,ijk->ij', n, B), np.maximum(np.einsum('ijk,ijk->ij', n, M), .05)], -1); tn = unit(tn)
    r = np.linalg.norm(base[..., :2], axis=-1); wide = r - far(r); near = r - soft(r, 30); ao = np.clip(1 + np.minimum(wide, 0) * 260 + np.minimum(near, 0) * 520, .22, 1); col, rough = paint(U % 1, V, base, hgt, wide * 900, near * 1500)
    q = (slice(y0, y0 + h), slice(x0, x0 + w)); maps['nrm'][q] = tn * .5 + .5; maps['col'][q] = col * (.30 + .70 * ao)[..., None]; maps['orm'][q] = np.stack([ao, rough, np.zeros_like(ao)], -1)
    for m in maps.values(): m[y0:y0 + PAD, x0:x0 + w] = m[y0 + PAD, x0:x0 + w]; m[y0 + h - PAD - 1:y0 + h, x0:x0 + w] = m[y0 + h - PAD - 2, x0:x0 + w]
    g = np.arange((nu + 1) * (nv + 1)).reshape(nv + 1, nu + 1); a, b, c, d = g[:-1, :-1].ravel(), g[:-1, 1:].ravel(), g[1:, 1:].ravel(), g[1:, :-1].ravel(); F = np.concatenate([np.c_[a, b, c], np.c_[a, c, d]])
    fn = np.cross(low.reshape(-1, 3)[F[:, 1]] - low.reshape(-1, 3)[F[:, 0]], low.reshape(-1, 3)[F[:, 2]] - low.reshape(-1, 3)[F[:, 0]]); F = F if np.einsum('ij,ij->', fn, ln.reshape(-1, 3)[F[:, 0]]) > 0 else F[:, ::-1]
    uv = np.stack([(x0 + PAD + gu_ * ww) / SIZE, (y0 + PAD + gv_ * hh) / SIZE], -1).reshape(-1, 2); parts.append(dict(name=name, mat=kind, pos=low.reshape(-1, 3), nrm=ln.reshape(-1, 3), uv=uv, lods=[F])); say(name, len(F), 'tris, wide', np.abs(wide).max().round(4))

# ---- cloth --------------------------------------------------------------------------
STITCH = lambda along, across, w=.00045: bump(across, w) * (np.sin(along * 2 * pi / .0030) > -.3)
def cloth(P, girth, length, extra=None, seam=.0):
    P = np.stack([soft(P[..., c], 1) for c in range(3)], -1)
    def f(U, V, fine):
        p = cubic(P, V, U); s, z = turn(U - seam) * girth, V * length; h = np.zeros(U.shape)
        if fine:
            h = .00010 * np.sin(s * 2 * pi / .00125) * np.sin(z * 2 * pi / .00125) + .00016 * np.maximum(bump((s / .0062 + .5) % 1 - .5, .07), bump((z / .0062 + .5) % 1 - .5, .07))   # ripstop
            h += .0011 * sm(.0072, .0064, np.abs(s - .0075)) - .0005 * (STITCH(z, s - .0018) + STITCH(z, s - .0128)) + .0003 * (noise(U, V, 40, 40, 5) - .5)              # felled seam under the arm
            if extra: h = h + extra(U, V, s, z)
        return p, h
    return f
def dye(seed, extra=None):
    def f(U, V, P, h, wide, near):
        a, b = noise(U, V, 5, 6, seed), noise(U, V, 60, 60, seed + 1); k = .46 * (1 + (a - .5) * .30 + (b - .5) * .18 + np.clip(near, -1, 1) * .16 + np.clip(wide * .05, -.12, .10)); thread = np.clip(h / .00016, -1, 1) * .05
        k = k * (1 + thread); soil = sm(.52, .80, a) * .16; c = np.stack([k, k, k], -1); c = c + (np.array([.33, .29, .23]) - c) * soil[..., None]
        if extra: c = extra(U, V, c)
        return np.clip(c, 0, 1), np.clip(.88 + (b - .5) * .12 - np.clip(near, 0, 1) * .05, .6, 1)
    return f
fore = np.load(f'{WORK}/fore.npy'); L = .312
piece('fore', 0, 0, 0, 1024, 1024, 44, 60, cloth(fore, .30, L), dye(1))
upper = np.load(f'{WORK}/upper.npy'); piece('upper', 0, 0, 1024, 1024, 640, 28, 30, cloth(upper, .42, .45), dye(3))
# cuff band with a hook-and-loop tab, closed around the end of the sleeve
Z0, Z1 = -.236, -.276
def cuff(U, V, fine):
    z = Z0 + (Z1 - Z0) * V; e = np.minimum(V, 1 - V) * (Z0 - Z1); lip = np.sqrt(np.clip(e / .0022, 0, 1) * (2 - np.clip(e / .0022, 0, 1))); s = turn(U - .30) * .235; w = .0013 * np.sin(2 * pi * U * 3 + 1) * V + .0008 * np.sin(2 * pi * U * 7 + 4 * V)
    tab = sm(.0008, -.0008, np.maximum(np.abs(s) - .036, np.abs(z - (Z0 + Z1) / 2) - .0125) + .012 * sm(.030, .036, s) * (np.abs(z - (Z0 + Z1) / 2) / .0125) ** 2)
    k = .0030 * lip + w + .0021 * tab; p = np.concatenate([ring(U, .0378 - .02 * (V - .5) * .1 + k, .0308 + k), z[..., None]], -1); h = np.zeros(U.shape)
    if fine:
        a = U * .235; h = .00010 * np.sin(a * 2 * pi / .00125) * np.sin(z * 2 * pi / .00125) + .00016 * np.maximum(bump((a / .0062 + .5) % 1 - .5, .07), bump((z / .0062 + .5) % 1 - .5, .07)) * (1 - tab); d = np.maximum(np.abs(s) - .036, np.abs(z - (Z0 + Z1) / 2) - .0125)
        h -= .0006 * (STITCH(a, z - Z0 + .0040) + STITCH(a, z - Z1 - .0040) + STITCH(a, z - Z1 - .0062)) * (1 - tab) + .0006 * STITCH(s + z, d + .0030)
    return p, h
piece('cuff', 0, 0, 1664, 1024, 256, 40, 8, cuff, dye(7))
# rolled sleeve: the gathered cloth, then three turns of it
roll = np.load(f'{WORK}/roll.npy'); piece('roll', 0, 1024, 1024, 1024, 420, 44, 26, cloth(roll, .33, .158), dye(9))
def band(U, V, fine):
    prof = np.array([[-.092, .0505], [-.0935, .0545], [-.0990, .0572], [-.1100, .0580], [-.1210, .0572], [-.1300, .0556], [-.1345, .0530], [-.1335, .0490], [-.1270, .0470]]); q = np.linspace(0, 1, len(prof)); sag = .0016 * np.sin(2 * pi * U * 2 + .7) + .0012 * np.sin(2 * pi * U * 5 + 2)
    z = np.interp(V, q, soft(prof[:, :1], 0)[:, 0]) + sag; r = np.interp(V, q, prof[:, 1]); mid = sm(.12, .3, V) * sm(.9, .75, V); r = r + mid * (.0010 * np.sin(2 * pi * (U * 9 + V * 1.4)) + .0007 * np.sin(2 * pi * (U * 17 - V * 2)) + .0012 * (noise(U, V, 14, 4, 8) - .5)) - .0016 * bump(V - .56 - .02 * np.sin(2 * pi * U * 3), .018)
    p = np.concatenate([ring(U, r, r * .945), z[..., None]], -1); h = np.zeros(U.shape)
    if fine: a = U * .35; b = V * .075; h = .00010 * np.sin(a * 2 * pi / .00125) * np.sin(b * 2 * pi / .00125) + .00016 * np.maximum(bump((a / .0062 + .5) % 1 - .5, .07), bump((b / .0062 + .5) % 1 - .5, .07)) - .0006 * (STITCH(a, b - .0125) + STITCH(a, b - .052))
    return p, h
piece('band', 0, 1024, 1444, 1024, 300, 44, 14, band, dye(11))
# ---- skin -----------------------------------------------------------------------------
VEINS = [([.44, .47, .43, .46, .41], 0), ([.55, .52, .54, .50, .47], 1), ([.33, .37, .36, .43, .44], 2), ([.60, .57, .535, .52, .50], 3), ([.10, .08, .11, .07, .05], 4)]
zb = lambda V: -.045 + (-.2725 + .045) * V
def vein(U, V):
    o = np.zeros(U.shape)
    for path, i in VEINS: c = np.interp(V, np.linspace(0, 1, 5), path); c = soft(c.reshape(c.shape), 40) + .006 * np.sin(V * 23 + i * 2) + .003 * np.sin(V * 51 + i); o = np.maximum(o, bump(turn(U - c), .0085 - .0010 * i) * sm(0, .12, V) * sm(1, .9, V) * (.65 + .35 * np.sin(V * 9 + i * 1.7)))
    return o
def skin(U, V, fine):
    z = zb(V); p = bare(U, z); h = np.zeros(U.shape)
    if fine:
        h = .00075 * vein(U, V) + .00016 * (noise(U, V, 210, 210, 21, 3) - .5) + .00010 * (np.abs(noise(U, V, 150, 60, 22, 2) - .5) * 2) + .0004 * (noise(U, V, 18, 14, 23) - .5)
        for c, a in ((.962, .0006), (.978, .0005), (.945, .0003)): h -= a * bump(V - c - .008 * np.sin(2 * pi * U * 2), .0030) * sm(.30, .1, np.abs(turn(U)))
    return p, h
def tone(U, V, P, h, wide, near):
    a, b, c = noise(U, V, 7, 7, 31), noise(U, V, 36, 36, 32), noise(U, V, 190, 190, 33, 2); base = np.array([.50, .285, .195]); C = base * (1 + (a - .5)[..., None] * [.16, .24, .26] + (b - .5)[..., None] * [.12, .20, .20] + (c - .5)[..., None] * .16)
    under = sm(.22, .10, np.abs(turn(U)))[..., None]; C = C * (1 + under * [.10, .16, .20]); ve = vein(U, V)[..., None]; C = C * (1 - ve * [.17, .06, .02]); fr = sm(.70, .78, noise(U, V, 70, 70, 34, 2)) * .5 * (1 - under[..., 0]); C = C * (1 - fr[..., None] * [.16, .24, .28])
    # fine hair lying along the arm, thickest on the back
    hr = np.zeros(U.shape)
    H, W = U.shape; r = np.random.default_rng(4)
    for _ in range(2300):
        x = (r.normal(.52, .13) % 1) * W; y = r.uniform(.02, .93) * H; n = int(r.uniform(18, 42)); lean = r.normal(.20, .22); t = np.arange(n); ix = ((x + t * lean + .006 * t * t * r.normal(0, 1)) % W).astype(int); iy = np.clip(y + t, 0, H - 1).astype(int); hr[iy, ix] = np.maximum(hr[iy, ix], np.sin(pi * (t + 1) / (n + 1)) ** .5 * r.uniform(.4, 1))
    C = C * (1 - .42 * hr[..., None] * [.85, 1, 1.1]); dirt = sm(.55, .85, a * .6 + b * .4) * .22; C = C + (np.array([.17, .13, .095]) - C) * dirt[..., None]
    return np.clip(C, 0, 1), np.clip(.50 + (b - .5) * .20 + (c - .5) * .22 + dirt * .5, .3, 1)
piece('bare', 1, 1024, 0, 1024, 1024, 36, 44, skin, tone)

# ---- to files ---------------------------------------------------------------------------
srgb = lambda v: np.where(v < .0031308, v * 12.92, 1.055 * np.maximum(v, 1e-6) ** (1 / 2.4) - .055)
def save(name, a, size, q):
    i = bpy.data.images.new(name, SIZE, SIZE); i.colorspace_settings.name = 'Non-Color'; i.pixels.foreach_set(np.concatenate([np.clip(a, 0, 1), np.ones((SIZE, SIZE, 1), np.float32)], 2)[::-1].astype(np.float32).ravel()); i.scale(size, size) if size != SIZE else None
    i.filepath_raw = f'{OUT}/{name}.webp'; i.file_format = 'WEBP'; i.save(quality=q); say(name, os.path.getsize(f'{OUT}/{name}.webp') // 1024, 'kB')
save('arm_base', srgb(maps['col']), 2048, 82); save('arm_normal', maps['nrm'], 2048, 84); save('arm_orm', maps['orm'], 1024, 84)

# ---- hard pieces: watch and forearm guard, in the guns' own finish ------------------------
from gunlib import *
surf('strap', '#141414', .80); surf('case', '#2a2c2e', .38, .7); surf('face', '#030506', .06, .2); surf('steel', '#6a6f72', .46, .75, 1); surf('steeld', '#33373a', .6, .5, 1); surf('digits', '#8fb7a0', .5); surf('web', '#2a2a24', .95)
def go(name, near, far, *items, limit=.6, split=.05): m = Model(name); m.add(*items, bv=0, limit=limit, split=split); p = m.finish(near, far, 18, .05, None); parts.append(p); say(name, [len(l) for l in p['lods']])
def shell(z0, z1, a0, a1, grow, thick, mat, n=28, k=10, lift=lambda a, t: 0):
    """A plate following the forearm between two angles (turns) and two stations."""
    bm = bmesh.new(); V = []
    for side in (0, 1):
        for j in range(k + 1):
            t = j / k; z = z0 + (z1 - z0) * t
            for i in range(n + 1): u = a0 + (a1 - a0) * i / n; rx, ry, _ = flesh(np.array(u % 1), np.array(z)); g = grow + side * thick + lift(i / n, t); p = ring(np.array(u), float(rx) + g, float(ry) + g); V.append(bm.verts.new((float(p[0]), float(p[1]), z)))
    at = lambda s, j, i: V[s * (k + 1) * (n + 1) + j * (n + 1) + i]
    for j in range(k):
        for i in range(n): bm.faces.new((at(1, j, i), at(1, j, i + 1), at(1, j + 1, i + 1), at(1, j + 1, i))); bm.faces.new((at(0, j, i), at(0, j + 1, i), at(0, j + 1, i + 1), at(0, j, i + 1)))
        bm.faces.new((at(0, j, 0), at(1, j, 0), at(1, j + 1, 0), at(0, j + 1, 0))); bm.faces.new((at(0, j, n), at(0, j + 1, n), at(1, j + 1, n), at(1, j, n)))
    for i in range(n): bm.faces.new((at(0, 0, i), at(0, 0, i + 1), at(1, 0, i + 1), at(1, 0, i))); bm.faces.new((at(0, k, i), at(1, k, i), at(1, k, i + 1), at(0, k, i + 1)))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return link(bm, mat)
w = -.246; rx, ry, _ = flesh(np.array(.5), np.array(w)); top = float(ry)
case = edge(lathe([(0, 0), (0, .0195), (.0020, .0215), (.0070, .0215), (.0092, .0190), (.0092, .0165), (.0080, .0162), (.0080, 0)], 'case', 40, 'Y', (0, top + .0012, w)), .0006)
go('watch', 3200, 700, shell(w + .0105, w - .0105, 0, 1, .0006, .0024, 'strap', 40, 3), case, rod((0, top + .0088, w), (0, top + .0094, w), .0158, 'face', 32), [box(.0016, .0008, .0044, -.006 + i * .0042, top + .0096, w, 'digits') for i in range(4)], [edge(box(.0150, .0044, .0070, 0, top + .0014, w + s * .0195, 'strap'), .001) for s in (-1, 1)], [edge(rod((s * .0205, top + .0055, w + d), (s * .0238, top + .0055, w + d), .0022, 'case', 12), .0004) for s in (-1, 1) for d in (-.008, .008)], [box(.0200, .0006, .0018, 0, -top - .0036, w + i * .005, 'case') for i in (-1, 1)])
ridge = lambda a, t: .0034 * sm(.16, .10, abs(a - .5)) + .0030 * sm(.05, .02, t) + .0030 * sm(.955, .985, t) - .0016 * sum(math.exp(-((t - c) / .012) ** 2) for c in (.30, .52, .74)) * (abs(a - .5) > .17)
plate = edge(shell(-.050, -.230, .27, .73, .0140, .0030, 'steel', 44, 40, ridge), .0010, 2)
at = lambda a, z, g: (lambda q, f: (float(q[0]) , float(q[1])))(ring(np.array(a), float(flesh(np.array(a % 1), np.array(z))[0]) + g, float(flesh(np.array(a % 1), np.array(z))[1]) + g), 0)
def rivet(a, z, g=.0172):
    x, y = at(a, z, g); x2, y2 = at(a, z, g + .0020); return edge(rod((x, y, z), (x2, y2, z), .0036, 'worn', 12), .0008, 2)
go('guard', 6400, 1300, plate, [edge(shell(z + .011, z - .011, .715, 1.285, .0165, .0026, 'web', 34, 2), .0005) for z in (-.085, -.190)], [rivet(a, z) for a in (.30, .70) for z in (-.066, -.112, -.166, -.215)], [edge(shell(z + .015, z - .015, .955, 1.045, .0180, .0040, 'steeld', 8, 2), .0010) for z in (-.085, -.190)])
say('bytes', pack.write(f'{OUT}/arms.owm', parts, {}))

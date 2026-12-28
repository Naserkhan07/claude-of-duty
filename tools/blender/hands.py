"""The first-person gloved hand: one continuous sculpt, skinned to the game's finger joints.

  blender -b --factory-startup -P tools/blender/hands.py -- <out folder> [preview.png]

Hand space: wrist at the origin, fingers along -Z, back of the hand +Y, thumb +X.
The sculpt is a distance field (tendons, knuckles, armour, seams), turned into a
dense mesh, reduced, and its fine detail baked into the texture sheet.
"""
import sys, os, math, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, numpy as np, openvdb
from mathutils import kdtree
import pack
A = sys.argv[sys.argv.index('--') + 1:]; OUT = os.path.abspath(A[0]).replace('\\', '/'); SHOW = A[1] if len(A) > 1 else None
bpy.ops.wm.read_factory_settings(use_empty=True)
T0 = time.time(); say = lambda *a: print(*a, f'{time.time() - T0:.1f}s', flush=True)

# ---- joints: shared with the game through the pack header --------------------------
FINGERS = [  # root, splay while sculpting, bone lengths, radii at each joint and the tip
    dict(at=[.0285, .0005, -.0920], yaw=-.17, len=[.046, .027, .0235], r=[.0108, .0101, .0094, .0083]),
    dict(at=[.0092, .0025, -.0965], yaw=-.035, len=[.050, .031, .0245], r=[.0110, .0104, .0096, .0085]),
    dict(at=[-.0098, .0010, -.0915], yaw=.105, len=[.046, .029, .0240], r=[.0105, .0099, .0092, .0082]),
    dict(at=[-.0272, -.0030, -.0830], yaw=.255, len=[.036, .022, .0210], r=[.0096, .0090, .0084, .0075]),
]
THUMB = dict(at=[.0230, -.0085, -.0230], rot=[.10, -.72, -.85], len=[.040, .033, .0290], r=[.0125, .0112, .0104, .0088])
def euler(x, y, z):
    c, s = math.cos, math.sin
    X = np.array([[1, 0, 0], [0, c(x), -s(x)], [0, s(x), c(x)]]); Y = np.array([[c(y), 0, s(y)], [0, 1, 0], [-s(y), 0, c(y)]]); Z = np.array([[c(z), -s(z), 0], [s(z), c(z), 0], [0, 0, 1]]); return X @ Y @ Z
for f in FINGERS: f['R'] = euler(0, f['yaw'], 0)
THUMB['R'] = euler(*THUMB['rot']); DIGITS = FINGERS + [THUMB]
for f in DIGITS: f['a'] = np.array(f['at']); f['L'] = sum(f['len']); f['s'] = np.r_[0, np.cumsum(f['len'])]

# ---- the field ---------------------------------------------------------------------
H = float(os.environ.get("HAND_VOXEL", ".00055")); LO = np.array([-.062, -.042, -.216]); HI = np.array([.112, .040, .072]); LO = LO.astype(np.float32); N = np.ceil((HI - LO) / H).astype(int)
ax = [(LO[i] + np.arange(N[i]) * H).astype(np.float32) for i in range(3)]
X, Y, Z = np.meshgrid(*ax, indexing='ij', copy=True); say('grid', N)
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1).astype(np.asarray(x).dtype if np.asarray(x).dtype.kind == 'f' else float))
def smin(a, b, k): h = np.maximum(k - np.abs(a - b), 0) / k; return np.minimum(a, b) - h * h * k * .25
def smax(a, b, k): return -smin(-a, -b, k)
def bump(x, w): return np.exp(-(x / w) ** 2)
def cone(a, b, r0, r1, flat=1.):
    a, b = np.array(a, np.float32), np.array(b, np.float32); d = b - a; L = float(d @ d); px, py, pz = X - a[0], Y - a[1], Z - a[2]
    t = np.clip((px * d[0] + py * d[1] + pz * d[2]) / L, 0, 1); return np.sqrt((px - d[0] * t) ** 2 + ((py - d[1] * t) * flat) ** 2 + (pz - d[2] * t) ** 2) - (r0 + (r1 - r0) * t)
def egg(c, r, R=None):
    p = [X - c[0], Y - c[1], Z - c[2]]
    if R is not None: p = [p[0] * R[0, i] + p[1] * R[1, i] + p[2] * R[2, i] for i in range(3)]
    k = np.sqrt((p[0] / r[0]) ** 2 + (p[1] / r[1]) ** 2 + (p[2] / r[2]) ** 2); return (k - 1) * min(r)

FABRIC, LEATHER, RUBBER, HARD, STRAP, SKIN, THREAD = range(7)
palm = None
for i, f in enumerate(FINGERS):
    c = cone([f['at'][0] * .60, .0005, -.008], f['at'], .0128, f['r'][0] + .0014, 1.0); palm = c if palm is None else smin(palm, c, .011)
wrist = np.sqrt(X ** 2 / (.0285 + .05 * np.clip(Z, 0, 1)) ** 2 + (Y + .001) ** 2 / (.0205 + .05 * np.clip(Z, 0, 1)) ** 2); wrist = (wrist - 1) * .0205
body = smin(palm, smax(wrist, -(Z + .012), .012), .018)
body = smin(body, egg([.0225, -.0125, -.044], [.0150, .0125, .031], euler(.05, -.42, 0)), .013)   # thumb muscle
body = smin(body, egg([-.0245, -.0105, -.036], [.0115, .0120, .033], euler(0, .10, 0)), .012)     # heel of the hand
body = smin(body, egg([.0365, -.0050, -.0665], [.0085, .0050, .0170], euler(0, -.45, 0)), .012)   # web of the thumb
body += .0032 * np.exp(-((X - .001) ** 2 / .017 ** 2 + (Y + .020) ** 2 / .012 ** 2 + (Z + .058) ** 2 / .022 ** 2))  # hollow of the palm
up = sm(-.001, .006, Y)
for i, f in enumerate(FINGERS):                                                                   # tendons and knuckles
    t = cone([f['at'][0] * .34, .0165, -.012], [f['at'][0] * .97, .0135 + f['at'][1], f['at'][2] + .014], .0012, .0015); body = smin(body, t, .0075)
    body = smin(body, egg([f['at'][0], f['at'][1] + .0052, f['at'][2] + .002], [.0082, .0078, .0098]), .006)
for z0, w in ((-.016, .0012), (-.0215, .0010), (-.027, .0009)): body += .0006 * up * bump(Z - z0 + X * .10 + .0012 * np.sin(X * 210), w)  # creases where the wrist bends
for a, b, c in ((.55, -.050, 1), (-.25, -.074, 1)): body += .0009 * (1 - up) * bump(Z - b + X * a, .0011) * sm(.034, .024, np.abs(X))
say('palm')

d = np.full(X.shape, 1., np.float32); mat = np.zeros(X.shape, np.uint8); thread = np.zeros(X.shape, np.float32); D = body.astype(np.float32)
digit = []
for i, f in enumerate(DIGITS):
    R = f['R'].astype(np.float32); end = f['a'] - f['R'][:, 2] * f['L']; m = .021 if i < 4 else .027; c0 = np.clip(((np.minimum(f['a'], end) - m - LO) / H).astype(int), 0, N); c1 = np.clip(((np.maximum(f['a'], end) + m - LO) / H).astype(int), 0, N)
    B = tuple(slice(u, v) for u, v in zip(c0, c1)); p = [X[B] - np.float32(f['a'][0]), Y[B] - np.float32(f['a'][1]), Z[B] - np.float32(f['a'][2])]
    x, y, s = [p[0] * R[0, k] + p[1] * R[1, k] + p[2] * R[2, k] for k in range(3)]; s = -s; S = f['s']; r = f['r']
    kn = [0, S[1] * .5, S[1], (S[1] + S[2]) / 2, S[2], S[2] + f['len'][2] * .45, S[3]]; kr = [r[0], (r[0] + r[1]) * .478, r[1] * 1.055, (r[1] + r[2]) * .478, r[2] * 1.03, r[2] * .985, r[3]]
    rad = np.interp(s, kn, kr).astype(np.float32); e = S[3] - r[3]; dors = sm(-.002, .003, y); under = 1 - dors
    q = np.sqrt(x ** 2 + ((y + .0007 * sm(S[2], S[3], s)) * 1.05) ** 2 + (s - np.clip(s, 0, e)) ** 2) - rad
    for j in (1, 2):                                                                              # folds inside each joint, stretch lines outside
        for o, k in ((0, .0013), (.0036, .0006), (-.0036, .0006)): q += k * under * bump(s - S[j] - o - .5 * np.abs(x) * np.sign(o), .0010)
        for o in (-.0042, -.0014, .0014, .0042): q += .00042 * dors * bump(s - S[j] - o * (1 + 14 * np.abs(x)), .0007)
    side = np.exp(-(y / .00065) ** 2) * sm(.004, .010, s) * sm(S[3] - .003, S[3] - .012, s); q += .00055 * side    # sewn sides
    q = q.astype(np.float32); digit.append((B, q, x, y, s)); k = .012 if i == 4 else .0065; D[B] = np.minimum(D[B], smin(body[B], q, k))
base = D.copy(); mat[:] = FABRIC; say('digits')
def over(q, m, B=...):
    w = q < D[B]; mat[B][w] = m; D[B] = np.minimum(D[B], q)
# leather palm and inside of the fingers, rubber finger tips
leather = np.maximum(Y + .0085 + .003 * sm(.02, .035, np.abs(X)), np.maximum(np.abs(Z + .050) - .037, np.abs(X + .002) - .031)); lw = leather < 0
for i, (B, q, x, y, s) in enumerate(digit):
    f = DIGITS[i]; S = f['s']; r = f['r']; near = q < base[B] + .003
    tip = near & (s > S[2] + .0035) & (y < .0012 + .10 * (s - S[2])); inside = near & (y < -.0035) & (s > .012) & ~tip; mat[B][inside] = LEATHER; mat[B][tip] = RUBBER
    D[B][tip] -= .00045
    for j in range(3 if i == 4 else 2):                                                           # moulded pads on the back of each bone
        if i == 4 and j == 0: continue
        c = (S[j] + S[j + 1]) / 2 + (.0015 if j == 0 else 0); h = f['len'][j] * (.30 if j == 0 else .27); w = r[j] * .66
        g = smax(smax(q - .0019, np.abs(s - c) - h + .25 * np.abs(x), .0016), smax(np.abs(x) - w, -y + .002, .002), .0016)
        for o in (-.33, .33): g = np.maximum(g, .0009 - np.abs(np.abs(s - c - o * h * 1.1 + .45 * np.abs(x))) - np.maximum(q - .0011, -9) * 0 + np.where(q > .0010, 0, -.002))
        if j == 0 or i == 4: over(g, RUBBER, B)
    thread[B] = np.maximum(thread[B], near * bump(np.abs(y) - .0016, .00042) * (np.sin(s * 2 * np.pi / .0030) > -.25) * sm(.010, .016, s) * sm(S[3] - .010, S[3] - .016, s))
mat[lw & (base > body - .0012) & (D == base)] = LEATHER
hem = np.abs(np.maximum(np.abs(Z + .050) - .037, np.abs(X + .002) - .031) + .0016); thread = np.maximum(thread, (np.abs(body) < .002) * bump(hem, .0005) * (np.sin((X + Z) * 2 * np.pi / .0034) > -.2) * (Y < -.004))
D += .0005 * bump(leather, .0006) * (np.abs(body) < .003)
# knuckle guard: a hard shell with one dome per knuckle
xs = [f['at'][0] for f in FINGERS][::-1]; zs = [f['at'][2] for f in FINGERS][::-1]; arc = np.interp(X, xs, zs).astype(np.float32); u = Z - arc
plate = smax(smax(base - .0024, np.abs(u - .0105) - .0145, .002), smax(np.abs(X - .0005) - .0355, -(Y - .004), .003), .002)
for i, f in enumerate(FINGERS):
    c = [f['at'][0] * 1.0, f['at'][1] + .0112, f['at'][2] + .0075]; dome = egg(c, [.0088 if i < 3 else .0078, .0078, .0135]); 
    dome = np.maximum(dome, -np.maximum(np.abs(Z - c[2] - .0045) - .0008, np.abs(X - c[0]) - .0048) - np.where(Y > c[1] + .0040, 0, .01)); dome = np.maximum(dome, -np.maximum(np.abs(Z - c[2] - .0012) - .0008, np.abs(X - c[0]) - .0052) - np.where(Y > c[1] + .0044, 0, .01))
    plate = smin(plate, dome, .0012)
over(np.maximum(plate, -(base + .0008)), HARD)
# strap, hem, and the wrist coming out of the cuff
END = .031; strap = smax(wrist - .0024, np.abs(Z - .0145) - .0105, .0016); tab = smax(smax(wrist - .0042, np.abs(Z - .0145) - .0088, .0014), smax(np.abs(X - .004) - .0165, -Y, .002), .0014)
arm = np.where(Z > END, np.maximum(D, wrist + .0022), D); sk = Z > END; mat[sk] = SKIN; D = np.where(sk, smax(wrist + .0024, END - Z, .001), D); mat[sk] = SKIN; over(smax(wrist - .0007, np.abs(Z - END + .0022) - .0024, .0014), FABRIC); over(strap, STRAP); over(tab, STRAP)
for k in range(5): D += .00012 * np.sin(X * (170 + 60 * k) + k) * np.sin(Y * (150 + 70 * k) + 2 * k) * np.sin(Z * (140 + 65 * k) + 3 * k) * (mat != HARD)
D = np.maximum(D, Z - .066); say('sculpted')

# ---- to a mesh --------------------------------------------------------------------
g = openvdb.FloatGrid(background=.003); g.copyFromArray(np.clip(D, -.003, .003).astype(np.float32)); P, Q = g.convertToQuads(isovalue=0.); P = np.asarray(P, float); Q = np.asarray(Q, int); ij = np.clip(np.round(P).astype(int), 0, N - 1); P = P * H + LO
# keep the hand, drop loose specks
def grab(F): return F[ij[:, 0], ij[:, 1], ij[:, 2]]
M = grab(mat).astype(int); TH = grab(thread); say('mesh', len(P), len(Q))
def mesh(name, P, F):
    me = bpy.data.meshes.new(name); me.from_pydata(P.tolist(), [], F.tolist()); me.update(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o
hi = mesh('hi', P, Q); n = np.empty(len(P) * 3); hi.data.vertices.foreach_get('normal', n); n = n.reshape(-1, 3)
if np.einsum('ij,ij->i', n, P - P.mean(0)).mean() < 0: hi.data.flip_normals(); n = -n
# worn edges and grime from how far each point stands out of its smoothed self
E = np.r_[Q[:, [0, 1]], Q[:, [1, 2]], Q[:, [2, 3]], Q[:, [3, 0]]]; cnt = np.bincount(E.ravel(), minlength=len(P))[:, None]
def blur(v, k):
    for _ in range(k): a = np.zeros_like(v); np.add.at(a, E[:, 0], v[E[:, 1]]); np.add.at(a, E[:, 1], v[E[:, 0]]); v = a / np.maximum(cnt, 1)
    return v
sq = blur(P.copy(), 3); fine = np.einsum('ij,ij->i', P - sq, n) / H; wide = np.einsum('ij,ij->i', P - blur(sq, 22), n) / H; say('curvature', fine.std(), wide.std())
hi.data.vertices.foreach_set('co', (P * .35 + blur(P.copy(), 1) * .65).ravel()); hi.data.update(); [setattr(p, 'use_smooth', True) for p in ()]; hi.data.shade_smooth()
rng = np.random.default_rng(3)
def cloud(f, k=5): q = P * f; v = 0; a = 1; 
for _ in (): pass
def cloud(f):
    v = 0; a = .5; q = P * f
    for o in range(4):
        i = np.floor(q).astype(int); t = q - i; t = t * t * (3 - 2 * t); w = 0
        for dx in (0, 1):
            for dy in (0, 1):
                for dz in (0, 1):
                    h = np.sin((i[:, 0] + dx) * 127.1 + (i[:, 1] + dy) * 311.7 + (i[:, 2] + dz) * 74.7 + o) * 43758.5453; w = w + (h - np.floor(h)) * (t[:, 0] if dx else 1 - t[:, 0]) * (t[:, 1] if dy else 1 - t[:, 1]) * (t[:, 2] if dz else 1 - t[:, 2])
        v = v + w * a; a *= .5; q = q * 2.03 + 5
    return v / .9375
big, small = cloud(60), cloud(330)
# cloth and strap are neutral: the game dyes them to the operator (the mask is in the sheet's blue channel)
C = np.array([[.21, .21, .21], [.062, .040, .026], [.014, .014, .015], [.022, .022, .024], [.125, .125, .125], [.46, .255, .165], [.1, .1, .1]])[M]; RO = np.array([.88, .60, .80, .40, .82, .52, .8])[M]
edge = np.clip(fine * 1.5 - .15, 0, 1); pit = np.clip(-fine * 1.6, 0, 1) + np.clip(-wide * .12, 0, .5); dust = np.where(np.isin(M, (FABRIC, STRAP))[:, None], np.array([.17, .16, .145]), np.array([.120, .098, .074]))
wear = np.where(M == HARD, edge * sm(.35, .62, small) * 1.0, np.where(M == LEATHER, np.clip(wide * .10, 0, 1) * sm(.4, .7, big), np.clip(wide * .05 + edge * .4, 0, 1) * sm(.42, .75, big)))
C = C * (.78 + .5 * small[:, None]); C = C + (np.where(np.isin(M, (FABRIC, STRAP))[:, None], .34, np.array([.17, .17, .175])) - C) * np.clip(wear * np.where(M == SKIN, 0, .75), 0, .8)[:, None]
dirt = np.clip(sm(.50, .82, big * .7 + small * .3) * .24 + pit * .14, 0, .4) * np.where(M == SKIN, .35, np.where(M == HARD, .55, 1)); C = C + (dust - C) * dirt[:, None]
C[M == SKIN] *= (np.array([.92, .80, .78]) + .30 * (small[M == SKIN, None] - .3)); C = C + (np.array([.33, .32, .30]) - C) * (np.clip(TH * 1.2, 0, 1) * (M != SKIN) * (M != HARD))[:, None]
RO = np.clip(RO + dirt * .5 - wear * .1 + (small - .5) * .16, .2, 1)
def attr(o, name, V):
    a = o.data.attributes.new(name, 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[V, np.ones(len(V))].astype(np.float32).ravel())
W = lambda *k: np.isin(M, k).astype(float); attr(hi, 'col', C); attr(hi, 'rgh', np.c_[RO, blur(W(FABRIC, STRAP)[:, None], 1), RO * 0]); attr(hi, 'k1', np.c_[blur(W(FABRIC, STRAP)[:, None], 1), blur(W(LEATHER)[:, None], 1), blur(W(RUBBER)[:, None], 1)]); attr(hi, 'k2', np.c_[W(SKIN), W(HARD), W(STRAP)]); say('painted')

# ---- low mesh and its texture layout --------------------------------------------------
bpy.context.view_layer.objects.active = hi; lo = hi.copy(); lo.data = hi.data.copy(); bpy.context.scene.collection.objects.link(lo); m = lo.modifiers.new('d', 'DECIMATE'); m.ratio = 9000 / (len(Q) * 2); m.use_collapse_triangulate = True
dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(lo.evaluated_get(dg)); bpy.data.objects.remove(lo); lo = bpy.data.objects.new('lo', me); bpy.context.scene.collection.objects.link(lo); me.shade_smooth(); say('low', len(me.vertices), len(me.polygons))
for o in bpy.context.selected_objects: o.select_set(False)
lo.select_set(True); bpy.context.view_layer.objects.active = lo; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(72), island_margin=.004, area_weight=.3); bpy.ops.object.mode_set(mode='OBJECT'); say('uv')

# ---- bake ------------------------------------------------------------------------------
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 4; sc.cycles.use_denoising = False
SIZE = 2048
def material(o):
    m = bpy.data.materials.new(o.name); m.use_nodes = True; o.data.materials.clear(); o.data.materials.append(m); m.node_tree.nodes.clear(); return m.node_tree
nt = material(hi); nd = nt.nodes; out = nd.new('ShaderNodeOutputMaterial'); bs = nd.new('ShaderNodeBsdfPrincipled'); em = nd.new('ShaderNodeEmission')
def node(t, **k):
    q = nd.new(t)
    for a, b in k.items():
        if a.startswith('_'): q.inputs[a[1:].replace('_', ' ')].default_value = b
        else: setattr(q, a, b)
    return q
def at(name): return node('ShaderNodeAttribute', attribute_name=name)
def math_(op, a, b): q = node('ShaderNodeMath', operation=op); [nt.links.new(v, q.inputs[i]) if hasattr(v, 'node') else setattr(q.inputs[i], 'default_value', v) for i, v in enumerate((a, b))]; return q.outputs[0]
geo = node('ShaderNodeNewGeometry').outputs['Position']
def wave(axis, scale): q = node('ShaderNodeTexWave', bands_direction=axis, _Scale=scale); nt.links.new(geo, q.inputs['Vector']); return q.outputs['Fac']
def vor(scale, f='F1'): q = node('ShaderNodeTexVoronoi', feature=f, _Scale=scale); nt.links.new(geo, q.inputs['Vector']); return q.outputs['Distance']
def noi(scale): q = node('ShaderNodeTexNoise', _Scale=scale, _Detail=3.); nt.links.new(geo, q.inputs['Vector']); return q.outputs[0]
a1, a2 = node('ShaderNodeSeparateColor'), node('ShaderNodeSeparateColor'); nt.links.new(at('k1').outputs['Color'], a1.inputs[0]); nt.links.new(at('k2').outputs['Color'], a2.inputs[0])
P1 = 1 / .0012 * .05  # wave texture: 20 units per band -> 1.2 mm threads
weave = math_('MAXIMUM', math_('MULTIPLY', wave('X', P1 * 6.28), 1.), math_('MULTIPLY', wave('Z', P1 * 6.28), .9)); hide = math_('MINIMUM', vor(1150., 'DISTANCE_TO_EDGE'), .28); dots = math_('GREATER_THAN', wave('DIAGONAL', P1 * 3.6), .42)
ht = math_('ADD', math_('ADD', math_('MULTIPLY', math_('MULTIPLY', weave, a1.outputs[0]), .55), math_('MULTIPLY', math_('MULTIPLY', hide, a1.outputs[1]), 1.5)), math_('ADD', math_('MULTIPLY', math_('MULTIPLY', dots, a1.outputs[2]), .8), math_('ADD', math_('MULTIPLY', math_('MULTIPLY', vor(1500.), a2.outputs[0]), .30), math_('MULTIPLY', noi(2600.), .16))))
bp = node('ShaderNodeBump', _Strength=1., _Distance=.00042); nt.links.new(ht, bp.inputs['Height']); nt.links.new(bp.outputs[0], bs.inputs['Normal'])
ln = material(lo); im = {}
def bake(kind, src, samples, name, **k):
    img = bpy.data.images.new(name, SIZE, SIZE, float_buffer=True); img.colorspace_settings.name = 'Non-Color'; t = ln.nodes.new('ShaderNodeTexImage'); t.image = img; ln.nodes.active = t; sc.cycles.samples = samples
    nt.links.new(src, out.inputs['Surface']); hi.select_set(True); lo.select_set(True); bpy.context.view_layer.objects.active = lo
    bpy.ops.object.bake(type=kind, use_selected_to_active=True, cage_extrusion=.0022, max_ray_distance=.006, margin=8, use_clear=True, **k); a = np.empty(SIZE * SIZE * 4, np.float32); img.pixels.foreach_get(a); im[name] = a.reshape(SIZE, SIZE, 4)[..., :3]; say('baked', name)
sc.render.threads_mode = 'AUTO'; bake('NORMAL', bs.outputs[0], 3, 'normal')
nt.links.new(at('col').outputs['Color'], em.inputs[0]); bake('EMIT', em.outputs[0], 2, 'col'); nt.links.new(at('rgh').outputs['Color'], em.inputs[0]); bake('EMIT', em.outputs[0], 1, 'rgh')
if not sc.world: sc.world = bpy.data.worlds.new('w')
sc.world.light_settings.distance = .02; bake('AO', bs.outputs[0], 6, 'ao')
np.savez(SHOW + '.npz' if SHOW else os.path.join(bpy.app.tempdir, 'h.npz'), **{k: v.astype(np.float16) for k, v in im.items()})
ao = np.clip(im['ao'][..., :1], 0, 1); srgbout = lambda v: np.where(v < .0031308, v * 12.92, 1.055 * np.maximum(v, 1e-6) ** (1 / 2.4) - .055)
# the blacks sit in the bottom of the 8-bit range: store at 3x and let the material scale back
base = srgbout(np.clip(im['col'] * 2 * (.45 + .55 * ao), 0, 1)); orm = np.concatenate([ao, im['rgh'][..., :2]], 2)
def save(name, a, size, q):
    i = bpy.data.images.new(name, SIZE, SIZE); i.colorspace_settings.name = 'Non-Color'; i.pixels.foreach_set(np.concatenate([np.clip(a, 0, 1), np.ones((SIZE, SIZE, 1))], 2).astype(np.float32).ravel()); i.scale(size, size) if size != SIZE else None
    i.filepath_raw = f'{OUT}/{name}.webp'; i.file_format = 'WEBP'; i.save(quality=q)
save('hand_base', base, 1024, 90); save('hand_normal', im['normal'], 2048, 82); save('hand_orm', orm, 1024, 86)

# ---- skin weights: joints share their neighbourhood with a half-turned helper bone ----------
me = lo.data; V = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3); me.calc_loop_triangles(); L = np.empty(len(me.loop_triangles) * 3, int); me.loop_triangles.foreach_get('loops', L); VI = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', VI)
UV = np.empty(len(me.loops) * 2); me.uv_layers.active.data.foreach_get('uv', UV); UV = UV.reshape(-1, 2); NR = np.empty(len(V) * 3); me.vertices.foreach_get('normal', NR); NR = NR.reshape(-1, 3)
BONES = ['hand'] + [f'{d}{j}{k}' for d in range(5) for j in range(3) for k in ('', 'h')] + ['foreh', 'fore']; ix = {b: i for i, b in enumerate(BONES)}
W = np.zeros((len(V), len(BONES))); near = np.stack([np.linalg.norm(np.c_[(lambda l: np.c_[l[:, 0], l[:, 1], l[:, 2] + np.clip(-l[:, 2], .004 if i < 4 else .012, f['L'])])((V - f['a']) @ f['R'])], axis=1) - f['r'][1] for i, f in enumerate(DIGITS)], 1); who = near.argmin(1)
lab = np.array([M[0]] * len(V)); kd = kdtree.KDTree(len(P[::3])); [kd.insert(p, i * 3) for i, p in enumerate(P[::3])]; kd.balance(); lab = np.array([M[kd.find(v)[1]] for v in V])
for i, f in enumerate(DIGITS):
    w = who == i; l = (V[w] - f['a']) @ f['R']; s = -l[:, 2]; K = np.zeros((w.sum(), len(BONES))); prev = np.ones(w.sum())
    for j in range(3):
        c = f['s'][j]; b = (.0085, .0068, .0055)[j] if i < 4 else (.016, .0085, .0065)[j]; t0 = sm(c - b, c, s); t1 = sm(c, c + b, s)
        if i < 4 and j == 0: t0 = sm(c - .003, c + .005, s); t1 = sm(c + .005, c + .014, s)
        K[:, ix[f'{i}{j-1}'] if j else 0] += prev * (1 - t0); K[:, ix[f'{i}{j}h']] += prev * t0 * (1 - t1); prev = prev * t1
    K[:, ix[f'{i}2']] += prev
    if i == 4: far = sm(.010, .030, np.linalg.norm(l[:, :2], axis=1)); K = K * (1 - far[:, None]); K[:, 0] += far
    W[w] = K
t0, t1 = sm(-.014, .004, V[:, 2]), sm(.004, .022, V[:, 2]); W *= (1 - t0)[:, None]; W[:, ix['foreh']] += t0 * (1 - t1); W[:, ix['fore']] += t0 * t1  # the wrist bends too
guard = (lab == HARD); W[guard] = 0; W[guard, 0] = 1
o4 = np.argsort(-W, 1)[:, :4]; w4 = np.take_along_axis(W, o4, 1); w4 /= w4.sum(1, keepdims=True); q8 = np.floor(w4 * 255).astype(int); q8[:, 0] += 255 - q8.sum(1)
key = np.c_[VI[L], np.round(UV[L] * 65535).astype(int)]; _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); vi = VI[L][first]
part = dict(name='glove', pos=V[vi], nrm=NR[vi], uv=np.c_[UV[L][first][:, 0], 1 - UV[L][first][:, 1]], col=None, ji=o4[vi], jw=q8[vi], lods=[inv.ravel().reshape(-1, 3)])
size = pack.write(f'{OUT}/hands.owm', [part], dict(bones=BONES, fingers=[{k: f[k] for k in ('at', 'yaw', 'len', 'r')} for f in FINGERS], thumb={k: THUMB[k] for k in ('at', 'rot', 'len', 'r')})); say('pack', size, 'verts', len(vi), 'tris', len(L) // 3)

if SHOW:
    for a in list(lo.data.materials): pass
    lm = ln; lm.nodes.clear(); o_ = lm.nodes.new('ShaderNodeOutputMaterial'); b_ = lm.nodes.new('ShaderNodeBsdfPrincipled'); lm.links.new(b_.outputs[0], o_.inputs[0])
    for name, a, sock in (('col', im['col'] * (.45 + .55 * ao), 'Base Color'), ('rgh', im['rgh'], 'Roughness')):
        i = bpy.data.images.new('s' + name, SIZE, SIZE, float_buffer=True); i.colorspace_settings.name = 'Non-Color'; i.pixels.foreach_set(np.concatenate([a, np.ones((SIZE, SIZE, 1))], 2).astype(np.float32).ravel()); t = lm.nodes.new('ShaderNodeTexImage'); t.image = i; lm.links.new(t.outputs[0], b_.inputs[sock])
    i = bpy.data.images['normal']; t = lm.nodes.new('ShaderNodeTexImage'); t.image = i; q = lm.nodes.new('ShaderNodeNormalMap'); lm.links.new(t.outputs[0], q.inputs['Color']); lm.links.new(q.outputs[0], b_.inputs['Normal'])
    hi.hide_render = True; from mathutils import Matrix, Vector
    for at_, e, s_ in (((.15, .30, .10), .5, .1), ((-.3, .15, -.3), .25, .15), ((0, -.35, -.1), .18, .2)):
        l = bpy.data.lights.new('l', 'AREA'); l.energy = e * 6; l.size = s_; lo_ = bpy.data.objects.new('l', l); lo_.matrix_world = Matrix.Translation(at_) @ (Vector(at_) - Vector((0, 0, -.08))).to_track_quat('Z', 'Y').to_matrix().to_4x4(); sc.collection.objects.link(lo_)
    sc.world.use_nodes = True; sc.world.node_tree.nodes['Background'].inputs[0].default_value = (.25, .28, .32, 1); sc.render.resolution_x = 620; sc.render.resolution_y = 620; sc.cycles.samples = 12; sc.cycles.use_denoising = True
    for n_, p_ in (('back', (.08, .34, .05)), ('palm', (.05, -.34, .02)), ('side', (.30, .12, -.24))):
        c = bpy.data.cameras.new('c'); c.lens = 60; co = bpy.data.objects.new('c', c); t = Vector((.012, 0, -.082)); co.matrix_world = Matrix.Translation(p_) @ (Vector(p_) - t).to_track_quat('Z', 'Y').to_matrix().to_4x4(); sc.collection.objects.link(co); sc.camera = co; sc.render.filepath = SHOW.replace('.png', f'-{n_}.png'); bpy.ops.render.render(write_still=True)
    say('shown')

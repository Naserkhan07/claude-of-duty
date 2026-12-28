"""Trees, bushes and grass. Sprigs are modelled leaf by leaf and rendered to an atlas; trees are
branches carrying those sprigs; far trees are pictures of the near ones.
  blender -b --factory-startup -P tools/blender/foliage.py -- <out folder>
Atlas 2048 x 2048: eight 512 cells on top, four 512 x 1024 tree pictures below."""
import sys, os, math, random, numpy as np, bpy, tempfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pack
from soldierlib import srgb
from mathutils import Vector, Matrix
OUT = os.path.abspath(sys.argv[sys.argv.index('--') + 1]).replace('\\', '/'); TMP = tempfile.mkdtemp().replace('\\', '/'); pi = math.pi; tau = math.tau
sc = bpy.context.scene; [bpy.data.objects.remove(o) for o in list(bpy.data.objects)]
sc.render.engine = 'CYCLES'; sc.cycles.samples = 12; sc.cycles.use_denoising = False; sc.render.film_transparent = True; sc.view_settings.view_transform = 'Standard'; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.cycles.transparent_max_bounces = 40; sc.cycles.max_bounces = 2; sc.render.threads_mode = 'FIXED'; sc.render.threads = 6
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'; cam.data.clip_end = 200
def mesh(Q, C, mat, UV=None):
    n = len(Q); me = bpy.data.meshes.new('m'); k = len(Q[0]); me.from_pydata([p for q in Q for p in q], [], [list(range(i * k, i * k + k)) for i in range(n)]); a = me.color_attributes.new('col', 'FLOAT_COLOR', 'CORNER'); a.data.foreach_set('color', np.repeat(np.c_[np.array(C), np.ones(n)], k, 0).ravel() if np.ndim(C) == 2 else np.concatenate([np.array(C).reshape(-1, 3), np.ones((n * k, 1))], 1).ravel())
    if UV is not None: me.uv_layers.new(name='uv').data.foreach_set('uv', np.array(UV).ravel())
    me.materials.append(mat); o = bpy.data.objects.new('o', me); sc.collection.objects.link(o); return o
def mat(tex=None):
    m = bpy.data.materials.new('m'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); N, L = t.nodes.new, t.links.new; o = N('ShaderNodeOutputMaterial'); e = N('ShaderNodeEmission'); v = N('ShaderNodeVertexColor'); v.layer_name = 'col'
    if not tex: L(v.outputs[0], e.inputs[0]); L(e.outputs[0], o.inputs[0]); return m
    i = N('ShaderNodeTexImage'); i.image = tex; x = N('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; L(i.outputs[0], x.inputs[6]); L(v.outputs[0], x.inputs[7]); L(x.outputs[2], e.inputs[0]); tr = N('ShaderNodeBsdfTransparent'); mx = N('ShaderNodeMixShader'); L(i.outputs[1], mx.inputs[0]); L(tr.outputs[0], mx.inputs[1]); L(e.outputs[0], mx.inputs[2]); L(mx.outputs[0], o.inputs[0]); return m
def shoot(objs, centre, scale, w, h, at=(0, 0, 40), up=None):
    cam.location = Vector(centre) + Vector(at); cam.rotation_euler = (Vector(centre) - cam.location).to_track_quat('-Z', 'Y').to_euler(); cam.data.ortho_scale = scale; sc.render.resolution_x, sc.render.resolution_y = w, h; sc.render.filepath = TMP + '/s.png'; bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(TMP + '/s.png', check_existing=False); im.colorspace_settings.name = 'Non-Color'; a = np.empty(w * h * 4, 'f'); im.pixels.foreach_get(a); bpy.data.images.remove(im)
    for o in objs: bpy.data.objects.remove(o)
    return a.reshape(h, w, 4)
atlas = np.zeros((2048, 2048, 4), 'f')       # row 0 is the bottom, as Blender stores it
def bleed(a):
    """Push colour outward under the transparent pixels, so mip levels do not go dark."""
    c = a[..., :3] * a[..., 3:]; w = a[..., 3].copy()
    for s in (1, 2, 4, 8, 16, 32):
        c2, w2 = c.copy(), w.copy()
        for ax in (0, 1):
            for d in (-s, s): c2 += np.roll(c, d, ax) * .5; w2 += np.roll(w, d, ax) * .5
        c, w = c2, w2
    f = c / np.maximum(w, 1e-5)[..., None]; k = a[..., 3:]; return np.concatenate([a[..., :3] * k + f * (1 - k), k], -1)
cell = lambda i: (i % 4 * 512, 2048 - 512 * (i // 4 + 1))
def put(i, a): x, y = cell(i); atlas[y:y + 512, x:x + 512] = bleed(a)
flat = mat(); jit = lambda c, r, k=.18: np.array(c) * (1 + r.uniform(-k, k)) * np.array([1 + r.uniform(-.06, .06), 1, 1 + r.uniform(-.08, .08)])
def leaf(p, d, n, L, w, cup=.0):
    s = d.cross(n).normalized() * w / 2; return [[p, p + d * L * .35 + s, p + d * L, p + d * L * .35 - s], [p + d * L * .06, p + d * L * .4 + s * .12, p + d * L * .97, p + d * L * .4 - s * .12]]
Z = Vector((0, 0, 1))
def frond(snow, seed):
    """A spruce branch seen from above, growing toward +Y."""
    r = random.Random(seed); Q, C = [], []; bark = srgb('#4a3a2b')
    def needles(a, b, n, L):
        d = (b - a).normalized()
        for i in range(n):
            t = r.random(); p = a.lerp(b, t); s = r.choice((-1, 1)); q = (Matrix.Rotation(s * r.uniform(.5, .95), 3, 'Z') @ d); q = q.normalized(); w = Vector((-q.y, q.x, 0)) * .0042; z = Vector((0, 0, r.uniform(0, .02))); l = L * r.uniform(.7, 1.1); Q.append([p - w + z, p + w + z, p + q * l + w * .3 + z, p + q * l - w * .3 + z]); k = r.uniform(.55, 1.1); base = srgb('#46573a') if r.random() < .8 else srgb('#67704a'); C.append(jit(base * k, r) if not (snow and r.random() < .50) else np.array([.80, .86, .93]) * r.uniform(.8, 1.05))
        w = Vector((-d.y, d.x, 0)) * .005; Q.append([a - w, a + w, b + w * .4, b - w * .4]); C.append(bark)
    top = Vector((0, .985, 0)); needles(Vector((0, .0, 0)), top, 300, .058)
    # separate side shoots with sky between them, so the bough has a ragged edge
    for i in range(10):
        y = .07 + i * .086; L = .52 * (1 - (y / 1.06) ** 1.35) + .05
        for s in (-1, 1):
            an = .86 + r.uniform(-.1, .1); a = Vector((0, y + s * .02, 0)); d = Vector((s * math.sin(an), math.cos(an), 0)); b = a + d * L * r.uniform(.74, 1.12); needles(a, b, int(430 * L) + 24, .050)
            for k in (.3, .52, .74):
                if L > .16: m = a.lerp(b, k); e = Matrix.Rotation(s * r.choice((-.62, .62)), 3, 'Z') @ d; needles(m, m + e * L * r.uniform(.26, .42) * (1.1 - k * .5), 54, .044)
    return shoot([mesh(Q, C, flat)], (0, .5, 0), 1.0, 512, 512)
def twig(seed, n, cols, size=1.0):
    """A leafy spray: stem, side shoots, leaves in little fans along them."""
    r = random.Random(seed); Q, C = [], []
    def grow(p, d, L, lv):
        k = 3; pts = [p]; q = d
        for i in range(k): q = Matrix.Rotation(r.uniform(-.16, .16), 3, 'Z') @ q; pts.append(pts[-1] + q * L / k)
        for a, b in zip(pts, pts[1:]): dd = (b - a).normalized(); w = Vector((-dd.y, dd.x, 0)) * .0045 * (3 - lv) / 1.6; Q.append([a - w, a + w, b + w * .7, b - w * .7]); C.append(srgb('#57483a') * r.uniform(.7, 1.1))
        at = lambda t: pts[min(k - 1, int(t * k))].lerp(pts[min(k - 1, int(t * k)) + 1], t * k - min(k - 1, int(t * k)))
        if lv < 2:
            m = 8 if lv == 0 else 5
            for i in range(m): t = .16 + .8 * i / m; s = 1 if i % 2 else -1; grow(at(t), Matrix.Rotation(s * r.uniform(.45, 1.0), 3, 'Z') @ d, L * r.uniform(.36, .55) * (1.1 - t * .5), lv + 1)
        for i in range(int(n * L)):
            t = r.uniform(.12, 1.0); s = r.choice((-1, 1)); q = Matrix.Rotation(s * r.uniform(.3, 1.3), 3, 'Z') @ d; pp = at(min(t, .999)) + Vector((0, 0, r.uniform(0, .12))); nn = Vector((r.uniform(-.9, .9), r.uniform(-.9, .9), 1)).normalized(); l = r.uniform(.030, .052) * size; a, b = leaf(pp, q, nn, l, l * r.uniform(.42, .6)); depth = .42 + .58 * min(1, pp.z * 9); c = jit(srgb(r.choice(cols)) * depth * r.uniform(.75, 1.12), r, .12); Q.extend([a, [x + Z * .002 for x in b]]); C.extend([c, c * 1.22])
    grow(Vector((0, .01, 0)), Vector((0, 1, 0)), .86, 0); return shoot([mesh(Q, C, flat)], (0, .5, 0), 1.0, 512, 512)
def tuft(seed, n, cols, h, spread, heads=0):
    r = random.Random(seed); Q, C = [], []
    for i in range(n):
        x = r.gauss(0, .16); a = x * spread + r.gauss(0, .16); L = h * r.uniform(.5, 1.0); w = r.uniform(.005, .010); p = Vector((x, 0, r.random())); c = jit(srgb(r.choice(cols)), r); k = 5; bend = r.uniform(-.9, .9) + a
        for j in range(k):
            t0, t1 = j / k, (j + 1) / k; f = lambda t: p + Vector((math.sin(a + bend * t * .6) * L * t, math.cos(a + bend * t * .6) * L * t, 0)); u, v = f(t0), f(t1); g = lambda t: Vector((w * (1 - t ** 2) + .0008, 0, 0)); Q.append([u - g(t0), u + g(t0), v + g(t1), v - g(t1)]); C.append(c * (.35 + .75 * t1))
        if i < heads:
            for q in range(9): z = f(.86 + q * .016); s = 1 if q % 2 else -1; Q.append([z, z + Vector((s * .016, .012, 0)), z + Vector((s * .008, .034, 0)), z + Vector((0, .02, 0))]); C.append(srgb('#b79b62') * r.uniform(.7, 1.1))
    return shoot([mesh(Q, C, flat)], (0, .5, 0), 1.0, 512, 512)
def bush(seed):
    r = random.Random(seed); Q, C = [], []
    for i in range(3600):
        x, y, z = r.uniform(-1, 1), r.uniform(0, 1), r.uniform(-1, 1); d = math.hypot(x, y * 1.1 - .1, z)
        if d > 1 or (d > .8 and r.random() < .5): continue
        p = Vector((x * .48, y * .86 + .02, z * .48)); q = Vector((x + r.uniform(-.8, .8), y + r.uniform(-.2, .8), 0)).normalized(); a, b = leaf(p, q, Vector((r.uniform(-.6, .6), r.uniform(-.6, .6), 1)).normalized(), r.uniform(.05, .085), r.uniform(.03, .045)); k = .30 + .7 * max(0, d) ** 1.5 * (.6 + .4 * y); c = jit(srgb(r.choice(('#5f6b42', '#70784c', '#535f38'))) * k, r); Q += [a]; C += [c]
    return shoot([mesh(Q, C, flat)], (0, .5, 0), 1.0, 512, 512)
put(0, frond(0, 1)); put(1, frond(1, 2)); put(2, twig(3, 170, ('#5f7040', '#6e7c48', '#526338', '#7b8450'))); put(3, twig(8, 70, ('#8d8a52', '#9a8f58', '#76804a'), 1.0))
put(4, tuft(4, 230, ('#7a8048', '#8b8a50', '#69743f', '#a09560'), .86, 1.6)); put(5, tuft(5, 150, ('#a08d57', '#b39c62', '#8d8450', '#7d8648'), .92, 1.5, 34)); put(6, bush(6))
# ================================================================ trees: cards = (four corners, cell, normal, shade)
def uvc(c, half=0):
    x, y = cell(c); e = 3; return [((x + e) / 2048, (y + e) / 2048), ((x + 512 - e) / 2048, (y + e) / 2048), ((x + 512 - e) / 2048, (y + 512 - e) / 2048), ((x + e) / 2048, (y + 512 - e) / 2048)]
def curl(p, d, L, w, c, K, r, sh, up=Vector((0, 1, 0)), droop=.25, segs=2, tone=1):
    """One leafy card, bent along its length."""
    o = Vector((d.x, 0, d.z)); o = o.normalized() if o.length > .05 else Vector((1, 0, 0)); s = d.cross(up).normalized() if abs(d.dot(up)) < .95 else Vector((0, 0, 1)); s = (Matrix.Rotation(r.uniform(-.55, .55), 3, d) @ s) * w / 2; u = uvc(c); q = p; e = d.copy()
    for i in range(segs):
        t0, t1 = i / segs, (i + 1) / segs; e2 = (e - Vector((0, droop * (i + 1) / segs, 0))).normalized(); z = q + e2 * L / segs; f = lambda a, b, t: (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t); a0, a1 = sh * (.62 + .38 * t0), sh * (.62 + .38 * t1)
        K.append(([q - s, q + s, z + s, z - s], [f(u[0], u[3], t0), f(u[1], u[2], t0), f(u[1], u[2], t1), f(u[0], u[3], t1)], (o * .55 + Vector((0, .8, 0)) + d * .3).normalized(), (a0, a0, a1, a1), tone)); q, e = z, e2
def pine(H, seed, c, lod=0):
    """Spruce: whorls wander up the stem, long limbs low, each limb a bent bough with side boughs."""
    r = random.Random(seed); K, W = [], [((0, -.3, 0), (0, H * .5, 0), H * .021, H * .013), ((0, H * .5, 0), (0, H * .97, 0), H * .013, .015)]; y = H * .11; a = 0; full = H * .27
    while y < H * .955:
        t = (y - H * .11) / (H * .86); L = full * (1 - t) ** .78 * r.uniform(.78, 1.12) + .22; a += 2.4 + r.uniform(-.35, .35); tilt = .42 * t - .22 + r.uniform(-.08, .08); d = Vector((math.cos(a), tilt, math.sin(a))).normalized(); p = Vector((0, y, 0)); sh = .52 + .42 * t; tone = r.uniform(.82, 1.12); w = L * r.uniform(.66, .82)
        curl(p, d, L, w, c, K, r, sh, droop=.34, segs=2 if lod == 0 else 1, tone=tone)
        if lod == 0 and L > .9:
            W.append((tuple(p), tuple(p + d * L * .5 - Vector((0, L * .05, 0))), .035 * L / full + .012, .010))
            for k, tw in ((.30, .62), (.44, -.58)):
                m = p + d * L * k - Vector((0, L * .03, 0)); e = Matrix.Rotation(tw, 3, 'Y') @ d; curl(m, (e + Vector((0, r.uniform(-.02, .26), 0))).normalized(), L * .60, w * .60, c, K, r, min(1, sh + .12), droop=.55, segs=1, tone=tone * r.uniform(.92, 1.12))
        y += H * (.0125 if lod == 0 else .026) * (1.15 - .35 * t)
    for k in (0, pi / 2): o = Vector((math.cos(k), 0, math.sin(k))) * .24; K.append(([Vector((0, H * .90, 0)) - o, Vector((0, H * .90, 0)) + o, Vector((0, H * 1.0, 0)) + o * .7, Vector((0, H, 0)) - o * .7], uvc(c), Vector((0, 1, 0)), (.9,) * 4, 1))
    return K, W
def broad(H, seed, spread, limbs, lod=0, fork=.30, up=.75, c=2, dead=False):
    """Trunk, tapering limbs off different heights, secondary branches, twigs; leaves sit in clumps on the ends."""
    r = random.Random(seed); K, W = [], []; q = Vector((0, -.3, 0)); d = Vector((r.uniform(-.08, .08), 1, r.uniform(-.08, .08))).normalized(); T = [q]
    for i in range(5): d = (d + Vector((r.uniform(-.13, .13), .12, r.uniform(-.13, .13)))).normalized(); T.append(T[-1] + d * H * .145)
    rad = lambda t: H * .030 * (1 - t) ** .8 + .02
    for i in range(5): W.append((tuple(T[i]), tuple(T[i + 1]), rad(i / 5) * (1.5 if i == 0 else 1), rad((i + 1) / 5)))
    stem = lambda t: T[min(4, int(t * 5))].lerp(T[min(4, int(t * 5)) + 1], t * 5 - min(4, int(t * 5))); ends = []
    for i in range(limbs):
        t = fork + (1 - fork) * (i + r.random() * .6) / limbs; a = i * 2.4 + r.uniform(-.4, .4); L = H * spread * r.uniform(.75, 1.15) * (1.15 - .55 * t); e = Vector((math.cos(a), up * r.uniform(.6, 1.3) + t * .7, math.sin(a))).normalized(); p = stem(min(.98, t)); w = rad(t) * .62
        for j in range(3):
            n = p + e * L / 3; W.append((tuple(p), tuple(n), w * (1 - j * .28), w * (1 - (j + 1) * .28))); e = (e + Vector((r.uniform(-.25, .25), .14, r.uniform(-.25, .25)))).normalized()
            for k in range(2 if j else 1):
                g = (e + Vector((r.uniform(-1, 1), r.uniform(-.35, .8), r.uniform(-1, 1)))).normalized(); l = L * r.uniform(.28, .46); z = p.lerp(n, r.uniform(.4, 1)); m = z + g * l; W.append((tuple(z), tuple(m), w * .30, .008)); ends.append((m, g, l))
                if dead: [W.append((tuple(z.lerp(m, .5 + .2 * v)), tuple(z.lerp(m, .5 + .2 * v) + (g + Vector((r.uniform(-1, 1), r.uniform(-.2, .9), r.uniform(-1, 1)))).normalized() * l * .55), .009, .003)) for v in range(3)]
            p = n
        ends.append((p, e, L * .35))
    if not dead:
        mid = Vector((0, H * .62, 0))
        for m, g, l in ends:
            tone = r.uniform(.72, 1.18); warm = r.random() < .16; n = 6 if lod == 0 else 2; size = H * (.115 if lod == 0 else .20)
            for k in range(n):
                v = (g * .5 + Vector((r.uniform(-1, 1), r.uniform(-.5, .9), r.uniform(-1, 1)))).normalized(); s = size * r.uniform(.8, 1.25); out_ = ((m + v * s - mid).length) / (H * .42); curl(m - v * s * .12, v, s, s * r.uniform(.8, 1.0), 3 if warm else c, K, r, max(.42, min(1, .30 + .55 * out_ + .15 * v.y)), Vector((r.uniform(-.5, .5), 1, r.uniform(-.5, .5))).normalized(), .28, 1, tone)
    return K, W
parts = []
def wood(W, seg0=9):
    P, N, I = [], [], []
    for a, b, r0, r1 in W:
        seg = seg0 if r0 > .09 else 5 if r0 > .03 else 3
        a, b = Vector(a), Vector(b); d = (b - a).normalized(); s = d.orthogonal().normalized(); t = d.cross(s); o = len(P)
        for i in range(seg + 1):
            q = s * math.cos(i * tau / seg) + t * math.sin(i * tau / seg)
            for c, r in ((a, r0), (b, r1)): P.append(c + q * r); N.append(q)
            if i < seg: k = o + i * 2; I += [(k, k + 2, k + 1), (k + 1, k + 2, k + 3)]
    return np.array(P), np.array(N), np.array(I)
def cards(name, K, K1=None):
    n0 = len(K); K = K + (K1 or [])
    P = np.array([p for k in K for p in k[0]]); N = np.array([(k[2] if not isinstance(k[2], list) else k[2][i])[:] for k in K for i in range(4)]); N /= np.linalg.norm(N, axis=1)[:, None]; U = np.array([(u[0], 1 - u[1]) for k in K for u in k[1]]); S = np.array([s for k in K for s in k[3]]); C = np.c_[np.repeat([[(k[4] if len(k) > 4 else 1) / 2] * 3 for k in K], 4, 0), S]; I = np.array([(i * 4 + a, i * 4 + b, i * 4 + c) for i in range(len(K)) for a, b, c in ((0, 1, 2), (0, 2, 3))])
    parts.append(dict(name=name, pos=P, nrm=N, uv=U, col=C, lods=[I[:n0 * 2], I[n0 * 2:] if K1 else I], extra={})); print('PART', name, n0 * 2, len(K1 or []) * 2)
def trunk(name, W):
    P, N, I = wood(W); print('WOOD', name, len(I)); parts.append(dict(name=name, pos=P, nrm=N, uv=np.c_[np.full(len(P), 23), np.full(len(P), 2)] / 255., col=np.c_[np.full((len(P), 3), math.sqrt(.42)), np.clip(.55 + P[:, 1] * .3, .5, 1)], lods=[I, I], extra={}))
img = bpy.data.images.new('atlas', 2048, 2048, alpha=True, float_buffer=False); img.pixels.foreach_set(atlas.ravel()); img.update(); leafm = mat(img)
KIND = {'pine': (pine(12, 1, 0), 12, .30, pine(12, 1, 0, 1)[0]), 'pinesnow': (pine(11.5, 2, 1), 11.5, .30, pine(11.5, 2, 1, 1)[0]), 'oak': (broad(9.5, 3, .29, 12), 9.5, .50, broad(9.5, 3, .29, 12, 1)[0]), 'birch': (broad(11, 5, .21, 13, fork=.26, up=1.3), 11, .33, broad(11, 5, .21, 13, 1, .26, 1.3)[0])}
row = {'pine': 0, 'pinesnow': 1, 'oak': 2, 'birch': 3}; tops = {}
for n, ((K, W), H, half, K1) in KIND.items():
    cards(n, K, K1); trunk(n + '_wood', W); w = H * half; q = row[n] * 512
    def objs():
        o = mesh([k[0] for k in K], np.array([[[s * k[4]] * 3 for s in k[3]] for k in K]), leafm, [k[1] for k in K]); P, N, I = wood(W); return [o, mesh([[P[i] for i in t] for t in I], np.tile(srgb('#5d4a38') * .8, (len(I), 1)), flat)]
    side = max(2 * w, H * 1.04 / 2); a = shoot(objs(), (0, H * .51, 0), H * 1.04, 512, 1024, (0, 0, 40)); atlas[0:1024, q:q + 512] = bleed(a); tw = H * 1.04 / 2 / 2; tops[n] = shoot(objs(), (0, H / 2, 0), 2 * w, 256, 256, (0, 40, .001))
    u0, u1 = (q + 2) / 2048, (q + 510) / 2048; v1 = 1022 / 2048; I2 = []
    for i in range(2):
        a = i * pi / 2; o = Vector((math.cos(a), 0, math.sin(a))); m = Vector((-o.z, 0, o.x)); b = Vector((0, -.02 * H * .5, 0)); e = Vector((0, H * 1.03, 0)); up = Vector((0, .75, 0)); I2.append(([b - o * tw, b + o * tw, e + o * tw, e - o * tw], [(u0, 2 / 2048), (u1, 2 / 2048), (u1, v1), (u0, v1)], [-o * .7 + up, o * .7 + up, o * .7 + up, -o * .7 + up], (.8, .8, 1, 1)))
    j = list(row).index(n); x, y = cell(7); x += (j % 2) * 256; y += (1 - j // 2) * 256; atlas[y:y + 256, x:x + 256] = bleed(tops[n]); yy = H * (.34 if 'pine' in n else .66); T = [(x + 3, y + 3), (x + 253, y + 3), (x + 253, y + 253), (x + 3, y + 253)]; I2.append(([Vector((-w, yy, w)), Vector((w, yy, w)), Vector((w, yy, -w)), Vector((-w, yy, -w))], [(a / 2048, b / 2048) for a, b in T], Vector((0, 1, 0)), (1,) * 4)); cards(n + '_far', I2)
trunk('deadtree', broad(8, 11, .34, 9, dead=True)[1])
def cross(name, c, w, h, n):
    K = []
    for i in range(n): a = i * pi / n; o = Vector((math.cos(a), 0, math.sin(a))) * w / 2; K.append(([-o, o, o + Vector((0, h, 0)), -o + Vector((0, h, 0))], uvc(c), Vector((0, 1, 0)), (.55, .55, 1, 1)))
    cards(name, K)
cross('grass', 4, .95, .62, 3); cross('drygrass', 5, .95, .85, 3); cross('bush', 6, 2.0, 1.5, 3); cross('sapling', 2, 1.4, 1.9, 3)
import pack; print('bytes', pack.write(OUT + '/foliage.owm', parts, {}))
img.pixels.foreach_set(np.clip(atlas, 0, 1).ravel()); img.update(); img.filepath_raw = OUT + '/foliage.webp'; img.file_format = 'WEBP'; sc.render.image_settings.quality = 90; img.save()
pv = atlas.copy(); k = pv[..., 3:]; pv[..., :3] = pv[..., :3] * k + .45 * (1 - k); pv[..., 3] = 1; img.pixels.foreach_set(pv.ravel()); img.filepath_raw = sys.argv[-1]; img.file_format = 'PNG'; img.save()

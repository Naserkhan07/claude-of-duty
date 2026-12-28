"""The second set of soldiers' gear: hats, masks, cloaks and armour that change an operator's outline.

  blender -b --factory-startup -P tools/blender/moregear.py -- public/models/soldiers.owm

adds these parts to a finished pack and leaves the others as they are (soldiers.py also runs this file)."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gearlib import *
import pack
ALONE = '--' in sys.argv and sys.argv[sys.argv.index('--') + 1].endswith('.owm')
if ALONE: PACK = os.path.abspath(sys.argv[sys.argv.index('--') + 1]); had, META = pack.read(PACK)
PART.update({p['name']: p for p in (had if ALONE else parts)})
sh = lambda k: TINT * [k, k, k, 1]
ang = lambda a, rx, rz, y, cz=.012: (math.sin(a) * rx, y, cz + math.cos(a) * rz)
def ribbon(g, pts, w, n, colour, bone):  # flat strip along points, `w` wide across n
    P = [np.array(p, float) for p in pts]; n = np.array(n, float) * w / 2; g.tris([t for a, b in zip(P, P[1:]) for t in ([a - n, b - n, b + n], [a - n, b + n, a + n], [a - n, b + n, b - n], [a - n, a + n, b + n])], colour, bone)
def tube(g, pts, r, colour, bone, seg=7):
    for a, b in zip(pts, pts[1:]): g.rod(a, b, r, colour, bone, seg=seg); g.ball(b, (r, r, r), colour, bone, seg=8)

# ---- hats ----
g = Gear('beret', 'weave', 7); g.tris(faces('balaclava', lambda c: (c[:, 1] > 1.70 - c[:, 2] * .1) & (c[:, 1] < 1.728 - c[:, 2] * .1), .013), BLACK, 'Head')
def bere(u, v): a = u * 2 * math.pi; r = math.sin(v * math.pi) ** .7; s = 1 + .22 * max(0, -math.sin(a)); return (math.sin(a) * .126 * r * s - .012, 1.722 + .088 * (1 - v) ** .8 + .012 * math.sin(a * 2 + 1) * r - .036 * r * max(0, -math.sin(a)), .010 + math.cos(a) * .132 * r) if v < .62 else ang(a, .100 + .3 * (1 - v) * .08 + (.80 - min(v, .8)) * .15, .112 + (.80 - min(v, .8)) * .15, 1.722 - (v - .62) * .02)
g.grid(bere, 28, 12, TINT, 'Head', two=True); g.box((.045, 1.748, .122), (.026, .032, .006), paint('#c9a24a'), 'Head', rot=(-14, 18, 0), bevel=.002); g.done()
def hat(name, crown, brim_, droop, curl, pinch, band, tile='weave'):
    g = Gear(name, tile, 7); H = crown
    g.grid(lambda u, v: (lambda a, k: (math.sin(a) * .106 * k, 1.712 + H * (1 - (1 - v) ** 2.4 if v < 1 else 1) - pinch * max(0, v - .55) * (1 - abs(math.sin(a))), .010 + math.cos(a) * .120 * k))(u * 2 * math.pi, 1 - .22 * v ** 2 if v < .93 else .78 * (1 - v) / .07), 26, 10, TINT, 'Head', two=True)
    g.grid(lambda u, v: (lambda a: (math.sin(a) * (.104 + v * brim_), 1.716 - v ** 1.4 * droop + curl * v ** 2 * abs(math.sin(a)) ** 3 + .003 * math.sin(a * 5) * v, .010 + math.cos(a) * (.118 + v * brim_ * 1.08)))(u * 2 * math.pi), 30, 5, sh(.92), 'Head', two=True)
    g.grid(lambda u, v: ang(u * 2 * math.pi, .1085, .1225, 1.720 + v * .026, .010), 26, 1, band, 'Head', two=True); g.done()
hat('boonie', .070, .062, .022, 0, .0, sh(.7)); hat('ranger', .118, .092, .012, .040, .035, paint('#2b1d12'))
g = Gear('sedge', 'net', 6); g.grid(lambda u, v: ang(u * 2 * math.pi, .012 + v * .235, .012 + v * .235, 1.835 - v * .150 + .004 * math.sin(v * 40), .008), 30, 12, TINT, 'Head', two=True); g.grid(lambda u, v: ang(u * 2 * math.pi, .240 + .006 * math.cos(v * 6.28), .240 + .006 * math.cos(v * 6.28), 1.685 + .006 * math.sin(v * 6.28), .008), 30, 5, sh(.7), 'Head')
for s_ in (-1, 1): ribbon(g, [(s_ * .115, 1.72, .02), (s_ * .098, 1.63, .035), (s_ * .05, 1.555, .09), (0, 1.545, .105)], .010, (0, .3, 1), STRAP, 'Head')
g.done()

# ---- faces ----
def fitted(off, lo, hi, z, eyes=True, wavy=0):
    """A mask that follows the face, with clean cut edges."""
    T = split4(faces('balaclava', lambda c: (c[:, 1] > lo - .03) & (c[:, 1] < hi + .03) & (c[:, 2] > z - .03), off))
    T = clip(clip(T, lambda p: p[:, 2] - z - .7 * np.maximum(0, 1.60 - p[:, 1])), lambda p: np.minimum(hi - p[:, 1] - wavy * np.abs(p[:, 0]), p[:, 1] - lo - .25 * np.abs(p[:, 0])))
    return clip(T, lambda p: ((np.abs(p[:, 0]) - .034) / .025) ** 4 + ((p[:, 1] - 1.649 - .12 * (np.abs(p[:, 0]) - .034)) / .0115) ** 4 - 1) if eyes else T
g = Gear('platemask'); T = fitted(.014, 1.528, 1.752, .030, wavy=.25); g.tris(T, TINT, 'Head'); g.tris(rim(T, .008), sh(.6), 'Head')
g.box((0, 1.706, .131), (.010, .064, .010), sh(1.15), 'Head', rot=(-12, 0, 0), bevel=.004)
for s_ in (-1, 1):
    g.box((s_ * .098, 1.660, .012), (.008, .024, .100), STRAP, 'Head', bevel=.003, seg=1); g.rod((s_ * .080, 1.706, .085), (s_ * .086, 1.708, .092), .006, STEEL, 'Head', seg=8); g.rod((s_ * .070, 1.565, .105), (s_ * .076, 1.565, .114), .006, STEEL, 'Head', seg=8)
    for i in range(3): g.box((s_ * (.010 + i * .013), 1.572 + i * .002, .1395 - i * .005), (.0045, .026, .008), BLACK, 'Head', rot=(4, s_ * (6 + i * 12), 0), bevel=.002, seg=1)
g.done(near=3600, far=.12)
g = Gear('weldmask'); 
def shell(u, v): a = (u - .5) * 2.7; k = 1 - .16 * v ** 3; return (math.sin(a) * .120 * k, 1.780 - v * .270, .020 + math.cos(a) * (.136 + .012 * math.sin(v * 3.1)) * k)
g.grid(shell, 20, 10, TINT, 'Head', two=True); g.box((0, 1.660, .156), (.122, .062, .016), sh(.7), 'Head', bevel=.005); g.box((0, 1.660, .165), (.100, .042, .006), paint('#0b2a1c'), 'Head', bevel=.002)
for s_ in (-1, 1): g.rod((s_ * .113, 1.720, .024), (s_ * .132, 1.720, .024), .018, DARK, 'Head', seg=12)
g.grid(lambda u, v: (math.cos(math.pi * u) * .114, 1.715 + math.sin(math.pi * u) * .098, .004 + v * .026), 16, 1, DARK, 'Head', two=True); g.done()
g = Gear('respirator'); g.ball((0, 1.590, .108), (.046, .044, .046), TINT, 'Head', seg=16); g.box((0, 1.585, .150), (.036, .036, .016), DARK, 'Head', bevel=.006)
for s_ in (-1, 1):
    g.rod((s_ * .034, 1.580, .118), (s_ * .078, 1.568, .150), .030, sh(.85), 'Head', seg=16); g.rod((s_ * .074, 1.569, .147), (s_ * .084, 1.566, .154), .032, paint('#b04a7a'), 'Head', seg=16)
    for y in (1.600, 1.572): ribbon(g, [(s_ * .036, y, .110), (s_ * .092, y + .016, .045), (s_ * .098, y + .024, -.030), (s_ * .05, y + .026, -.092)], .012, (0, 1, 0), BLACK, 'Head')
g.done()
g = Gear('barmask'); T = fitted(.013, 1.530, 1.745, .034, False); g.tris(T, BLACK, 'Head'); g.tris(rim(T, .008), DARK, 'Head')
for i in range(-6, 7): h = (.050, .094, .030, .070, .116, .060, .034)[abs(i)] * (1 if i >= 0 else .82); x = i * .0118; g.box((x, 1.636, .1385 - x * x * 5.2), (.0062, h, .004), TINT * [1.35, 1.35, 1.35, 1], 'Head', rot=(0, math.degrees(math.atan(x * 10.4)), 0), bevel=0)
g.done(near=3600, far=.12)
g = Gear('beak', 'weave', 7); T = fitted(.011, 1.535, 1.722, .022, False); g.tris(T, TINT, 'Head'); g.grid(lens(.010, .040, 1.650), 18, 2, sh(.62), 'Head'); g.tris(rim(T, .008), sh(.7), 'Head')
g.grid(lambda u, v: (lambda a, k: (math.cos(a) * .040 * k, 1.606 + math.sin(a) * .036 * k - .070 * v ** 2, .105 + v * .185))(u * 2 * math.pi, (1 - v) ** .75 + .03), 16, 10, sh(.92), 'Head', two=True)
for s_ in (-1, 1): g.rod((s_ * .034, 1.654, .112), (s_ * .038, 1.655, .131), .025, paint('#a8843c'), 'Head', seg=16); g.rod((s_ * .038, 1.655, .129), (s_ * .0385, 1.655, .133), .020, paint('#3c0f0c'), 'Head', seg=16)
g.done(near=3600, far=.12)

# ---- helmets ----
g = Gear('racer', 'hard', 5); c0 = (0, 1.662, .014)

def sphere(c, r, n=36): b = bmesh.new(); bmesh.ops.create_uvsphere(b, u_segments=n, v_segments=n // 2, radius=1); b.transform(Matrix.Translation(c) @ Matrix.Diagonal((*r, 1))); bmesh.ops.triangulate(b, faces=b.faces[:]); T = np.array([[v.co[:] for v in f.verts] for f in b.faces]); b.free(); return T
def window(p, k=0): return np.where(p[:, 2] > c0[2], (np.arctan2(p[:, 0], p[:, 2] - c0[2]) / (1.18 + k)) ** 4 + ((p[:, 1] - 1.670) / (.036 + k * .06)) ** 4 - 1, 9)
T = clip(clip(sphere(c0, (.127, .150, .150)), window), lambda p: p[:, 1] - 1.548); g.tris(T, TINT, 'Head'); g.tris(rim(T, .008), BLACK, 'Head'); g.tris(clip(sphere(c0, (.121, .143, .144)), lambda p: -window(p, .12)), paint('#0a0d12'), 'Head')
g.grid(lambda u, v: (lambda a: (math.sin(a) * (.125 - .012 * v), 1.630 - v * .080, .014 + math.cos(a) * (.158 - .016 * v)))((u - .5) * 2.3), 16, 4, sh(.94), 'Head', two=True); g.box((0, 1.575, .166), (.060, .018, .010), BLACK, 'Head', bevel=.003)
g.grid(lambda u, v: ((v - .5) * .036, 1.662 + math.cos(u * 2.5 - .3) * .1525, .014 + math.sin(u * 2.5 - .3) * -.1525), 16, 1, paint('#e8e4da'), 'Head', two=True); g.done()
g = Gear('crest', 'hard', 5)
for i in range(9): a = -.75 + i * .27; g.box((0, 1.672 + math.cos(a) * .172, .000 - math.sin(a) * .176), (.012, .070 + .024 * math.sin(i / 8 * 3.14), .040), sh(1.1 - .05 * (i % 2)), 'Head', rot=(-math.degrees(a), 0, 0), bevel=.004, taper=.55)
g.done()
g = Gear('bellhelm', 'hard', 5); brass, dk = TINT, sh(.7); g.ball((0, 1.665, .012), (.152, .158, .158), brass, 'Head', keep=lambda q: q.y > -.72, seg=28)
def port(c, d, r):
    d = np.array(d, float) / np.linalg.norm(d); c = np.array(c, float); g.rod(c, c + d * .034, r + .013, dk, 'Head', seg=20); g.rod(c + d * .030, c + d * .038, r, paint('#10282c'), 'Head', seg=20); e = np.cross(d, (0, 1, 0)) if abs(d[1]) < .9 else np.array([1., 0, 0]); e /= np.linalg.norm(e); f = np.cross(d, e)
    for k in range(8): q = c + d * .034 + (e * math.cos(k * .785) + f * math.sin(k * .785)) * (r + .007); g.rod(q, q + d * .006, .0042, STEEL, 'Head', seg=6)
port((0, 1.655, .140), (0, 0, 1), .046); port((.128, 1.665, .030), (1, 0, .1), .034); port((-.128, 1.665, .030), (-1, 0, .1), .034); port((0, 1.785, .060), (0, .9, .5), .026)
g.grid(lambda u, v: ang(u * 2 * math.pi, .118 + .075 * v, .122 + .070 * v, 1.560 - v * .085, .010), 28, 4, sh(.9), {'Neck': .4, 'Spine2': .6}, two=True)
for k in range(10): a = k * .628; p = ang(a, .172, .172, 1.492, .010); g.rod(p, (p[0] * 1.02, 1.506, p[2] * 1.02), .009, STEEL, 'Spine2', seg=8)
g.done()
g = Gear('antlers', 'hard', 5); bone_ = TINT
for s_ in (-1, 1):
    tube(g, [(s_ * .058, 1.765, .03), (s_ * .105, 1.840, .010), (s_ * .165, 1.905, -.010), (s_ * .185, 1.985, .015), (s_ * .160, 2.060, .040)], .0105, bone_, 'Head')
    for a, b in (((.105, 1.840, .010), (.090, 1.905, .075)), ((.165, 1.905, -.010), (.235, 1.945, .020)), ((.185, 1.985, .015), (.245, 2.045, .010))): g.rod((s_ * a[0], *a[1:]), (s_ * b[0], *b[1:]), .0095, bone_, 'Head', .002, 7)
g.done()

# ---- shoulders and back ----
SH = {b: (TP['UpperArm' + b], TP['Forearm' + b], s_) for b, s_ in (('R', -1), ('L', 1))}
g = Gear('pauldrons', 'hard', 4); h = Gear('spikes', 'hard', 4)
for b, (a, e, s_) in SH.items():
    d = (e - a) / np.linalg.norm(e - a); out = np.array([s_ * 1.0, .75, .12])
    for k in range(3): plate(g, limb(a, e, out, .124 - k * .007, -.36 + k * .22, .06 + k * .20, 2.8, .004, .024 if k else .095), sh(1.04 - k * .07), 'UpperArm' + b, .013, .34, 14, 6)
    for k in range(3): c = a + d * (-.01 + k * .055) + out / np.linalg.norm(out) * (.128 - k * .004); g.rod(c, c + out * .006, .008, STEEL, 'UpperArm' + b, seg=8)
    for k, (f, z) in enumerate(((.02, 0), (.05, .06), (.05, -.06), (.12, 0))): c = a + d * f + np.array([s_ * .085, .085 - f * .5, z]); h.rod(c, c + np.array([s_ * .055, .055, z * .4]), .016, STEEL, 'UpperArm' + b, .001, 8)
g.done(); h.done()
g = Gear('cloak', 'weave', 5); NV = 16
def cape(u, v):
    a = (u - .5) * (2.5 - .3 * v) + math.pi; r = 1 + .055 * math.sin(u * 26 + v * 2) * min(1, v * 2); w = .175 + .125 * v ** .7
    return (math.sin(a) * w * r, 1.500 - v * .92 - .018 * math.cos(u * 26) * v, .015 + math.cos(a) * (.150 + .145 * v ** .8) * r)
P = np.array([[cape(i / 34, j / NV) for j in range(NV + 1)] for i in range(35)])
for j in range(NV):
    y = P[0, j, 1]; bone = 'Spine2' if y > 1.32 else 'Spine1' if y > 1.18 else 'Spine' if y > 1.04 else 'Hips'; prev = 'Spine2' if y > 1.24 else 'Spine1' if y > 1.10 else 'Spine' if y > .98 else 'Hips'
    T = [t for i in range(34) for t in ([P[i, j], P[i, j + 1], P[i + 1, j + 1]], [P[i, j], P[i + 1, j + 1], P[i + 1, j]], [P[i, j], P[i + 1, j + 1], P[i, j + 1]], [P[i, j], P[i + 1, j], P[i + 1, j + 1]])]; g.tris(T, sh(1 - .012 * j), {bone: .5, prev: .5} if bone != prev else bone)
g.grid(lambda u, v: (lambda a, b: (math.sin(a) * (.130 + math.cos(b) * .026), 1.500 + math.sin(b) * .030 + .022 * -math.cos(a), .010 + math.cos(a) * (.130 + math.cos(b) * .026)))(u * 6.283, -v * 6.283), 24, 7, sh(.9), 'Spine2'); g.rod((-.045, 1.478, .158), (.045, 1.478, .158), .011, paint('#a8843c'), 'Spine2', seg=10); g.done()
g = Gear('coat', 'weave', 5)
for b, s_ in (('R', -1), ('L', 1)):
    def skirt(u, v, s=s_): a = .16 + u * (math.pi - .16); k = 1 + .05 * math.sin(u * 14 + v) * v; return (s * math.sin(a) * (.186 + .035 * min(1, v * 4) + .066 * v) * k + s * .004, 1.015 - v * .56, .002 + math.cos(a) * (.150 + .090 * v) * k)
    Q = np.array([[skirt(i / 14, j / 9) for j in range(10)] for i in range(15)])
    for j in range(9): k = min(.75, j / 9 * 1.1); g.tris([t for i in range(14) for t in ([Q[i, j], Q[i + 1, j], Q[i + 1, j + 1]], [Q[i, j], Q[i + 1, j + 1], Q[i, j + 1]], [Q[i, j], Q[i + 1, j + 1], Q[i + 1, j]], [Q[i, j], Q[i, j + 1], Q[i + 1, j + 1]])], sh(1 - .015 * j), {'Hips': 1 - k, 'UpLeg' + b: k} if k else 'Hips')
g.grid(lambda u, v: ang(u * 2 * math.pi, .190, .158, 1.030 - v * .045, .002), 28, 1, paint('#2a2019'), 'Hips', two=True); g.box((0, 1.008, .162), (.050, .040, .010), paint('#b08d45'), 'Hips', bevel=.003); g.done()
g = Gear('blades', 'hard', 4); Z = -.215
for s_ in (-1, 1):
    a, b = np.array([s_ * .20, 1.02, Z - .02 * (s_ > 0)]), np.array([s_ * -.15, 1.52, Z - .02 * (s_ > 0)]); d = (b - a) / np.linalg.norm(b - a); tube(g, [a, a + (b - a) * .5 + np.array([0, 0, -.012]), b], .016, sh(1), 'Spine1', 8); g.rod(b, b + d * .012, .030, paint('#a8843c'), 'Spine1', seg=14); g.rod(b + d * .012, b + d * .20, .0135, BLACK, 'Spine1', seg=8)
    for k in range(6): q = b + d * (.03 + k * .028); g.rod(q, q + d * .009, .0155, STRAP, 'Spine1', seg=8)
g.box((0, 1.27, Z + .012), (.10, .09, .03), DARK, 'Spine1', bevel=.01); g.done()
g = Gear('jets', 'hard', 4); Z = -.275; g.box((0, 1.28, Z + .03), (.20, .30, .09), DARK, 'Spine1', bevel=.02)
for s_ in (-1, 1):
    x = s_ * .125; g.rod((x, 1.10, Z), (x, 1.45, Z), .068, TINT, 'Spine1', seg=18); g.ball((x, 1.45, Z), (.068, .062, .068), sh(1.08), 'Spine1', seg=16); g.rod((x, 1.10, Z), (x, 1.04, Z), .046, STEEL, 'Spine1', .066, 16); g.rod((x, 1.045, Z), (x, 1.041, Z), .056, paint('#ff8a2a'), 'Spine1', seg=16)
    for y in (1.18, 1.38): g.rod((x, y - .012, Z), (x, y + .012, Z), .0715, sh(.7), 'Spine1', seg=18)
    g.box((s_ * .235, 1.30, Z), (.120, .014, .110), sh(.9), 'Spine1', rot=(0, 0, s_ * 24), bevel=.004)
g.done()
g = Gear('exo', 'hard', 4); hub = lambda c, r, bone, s_: (g.rod(c - np.array([.016, 0, 0]), c + np.array([.016, 0, 0]), r, TINT, bone, seg=18), g.rod(c + np.array([s_ * .016, 0, 0]), c + np.array([s_ * .024, 0, 0]), r * .55, STEEL, bone, seg=12))
for b, (a, e, s_) in SH.items():
    o = np.array([s_ * .062, 0, 0]); w = TP['Hand' + b]; g.rod(a + o * 1.2, e + o, .013, STEEL, 'UpperArm' + b, seg=8); hub(e + o, .026, 'Forearm' + b, s_); g.rod(e + o, w + o * .8, .012, STEEL, 'Forearm' + b, seg=8); hub(a + o * 1.2, .032, 'UpperArm' + b, s_)
    U, L, F = TP['UpLeg' + b], TP['Leg' + b], TP['Foot' + b]; o = np.array([s_ * .108, 0, 0]); q = np.array([s_ * .088, 0, 0]); hub(U + o, .036, 'Hips', s_); g.rod(U + o, L + q, .017, STEEL, 'UpLeg' + b, seg=8); g.box((U + o + L + q) / 2, (.026, .17, .046), TINT, 'UpLeg' + b, bevel=.008); hub(L + q, .033, 'Leg' + b, s_); g.rod(L + q, F + q * .9, .015, STEEL, 'Leg' + b, seg=8); g.box(F + q * .9 + np.array([0, -.03, .02]), (.022, .06, .12), DARK, 'Foot' + b, bevel=.006)
    g.rod((s_ * .12, .98, -.13), (s_ * .10, 1.46, -.20), .014, STEEL, 'Spine1', seg=8); g.rod((s_ * .10, 1.46, -.20), tuple(a + np.array([s_ * .05, .05, -.05])), .013, STEEL, 'Spine2', seg=8)
for i in range(6): g.box((0, 1.02 + i * .078, -.190 - .012 * math.sin(i)), (.056, .050, .040), TINT if i % 2 else DARK, 'Hips' if i == 0 else 'Spine1' if i < 4 else 'Spine2', bevel=.01)
g.done()
g = Gear('bandolier', 'weave', 5); n_ = 17; pts = [(-.150 + .30 * t, 1.455 - .42 * t, .128 + .068 * math.sin(math.pi * min(1, t * 1.05))) for t in np.linspace(0, 1, n_)]; ribbon(g, pts, .050, (.8, .57, 0), sh(1), 'Spine1')
for p in pts[1:-1]: q = np.array(p) + [0, 0, .012]; e = np.array([.8, .57, 0]) * .026; g.rod(q - e, q + e * .7, .0085, paint('#8f2b20'), 'Spine1', seg=8); g.rod(q - e * 1.25, q - e * .8, .0092, paint('#b8923e'), 'Spine1', seg=8)
g.done()

if ALONE:
    names = {p['name'] for p in parts}; keep = [p for p in had if p['name'] not in names]; print('SIZE', pack.write(PACK, keep + parts, META), 'parts', len(keep), '+', len(parts))

"""Everything that stands in the maps besides buildings: industry, landmarks, street furniture,
military gear, rocks and furniture.   blender -b --factory-startup -P tools/blender/props.py -- <out folder>
Metres, +Y up, origin on the ground, long side along X unless noted."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from worldlib import *
from mathutils import noise as mn
OUT = os.path.abspath(sys.argv[sys.argv.index('--') + 1]).replace('\\', '/'); pi = math.pi; tau = math.tau
# ================================================================ port and refinery
def cont(openends):
    W, H, L = 2.44, 2.65, 6.1; r = []
    for s in (-1, 1):
        n = 34; x = s * (W / 2 - .06); pts = []
        for i in range(n + 1):
            z = -L / 2 + .12 + (L - .24) * i / n; k = i % 4; pts.append((z, x + s * (.035 if k in (1, 2) else 0)))
        r.append(quads([[(a[1], .14, a[0]), (a[1], H - .1, a[0]), (b[1], H - .1, b[0]), (b[1], .14, b[0])][::-1 if s < 0 else 1] for a, b in zip(pts, pts[1:])], 'TINT'))
        r.append(quads([[(s * (W / 2 - .10), .14, -L / 2 + .1), (s * (W / 2 - .10), H - .1, -L / 2 + .1), (s * (W / 2 - .10), H - .1, L / 2 - .1), (s * (W / 2 - .10), .14, L / 2 - .1)][::1 if s < 0 else -1]], 'grey'))
        r += [B(min(s * W / 2, s * (W / 2 - .12)), max(s * W / 2, s * (W / 2 - .12)), 0, .16, -L / 2, L / 2, 'TINT'), B(min(s * W / 2, s * (W / 2 - .1)), max(s * W / 2, s * (W / 2 - .1)), H - .11, H, -L / 2, L / 2, 'TINT')]
        r += [B(min(s * W / 2, s * (W / 2 - .15)), max(s * W / 2, s * (W / 2 - .15)), 0, H, min(z * L / 2, z * (L / 2 - .15)), max(z * L / 2, z * (L / 2 - .15)), 'TINT', .01) for z in (-1, 1)]
    r += [B(-W / 2 + .1, W / 2 - .1, H - .07, H - .03, -L / 2, L / 2, 'TINT'), B(-W / 2 + .1, W / 2 - .1, .10, .15, -L / 2, L / 2, 'wood')]
    for z in (-1, 1): r += [B(-W / 2, W / 2, H - .16, H, min(z * L / 2, z * (L / 2 - .1)), max(z * L / 2, z * (L / 2 - .1)), 'TINT'), B(-W / 2, W / 2, 0, .15, min(z * L / 2, z * (L / 2 - .1)), max(z * L / 2, z * (L / 2 - .1)), 'TINT')]
    if openends:
        for z in (-1, 1): r += [box(.05, H - .35, 1.12, s * (W / 2 - .06), H / 2, z * (L / 2 + .54), 'TINT') for s in (-1, 1)]
        return r
    for z, bars in ((1, 1), (-1, 0)):
        zz = z * (L / 2 - .05)
        if bars:
            for s in (-1, 1): r += [box(1.06, H - .34, .05, s * .545, H / 2, zz, 'TINT')] + [rod((s * x, .12, zz + .05), (s * x, H - .1, zz + .05), .02, 'steel', 6) for x in (.28, .82)] + [box(.34, .04, .03, s * .42, 1.15, zz + .07, 'steel'), box(.34, .04, .03, s * .7, 1.28, zz + .07, 'steel')] + [box(.10, .10, .03, s * 1.05, y, zz + .03, 'steeld') for y in (.4, 1.0, 1.7, 2.3)]
            r += [box(.55, .30, .006, .55, 1.95, zz + .03, 'white'), box(.40, .20, .006, .55, 1.62, zz + .03, 'yellow')]
        else: r += [box(W - .28, H - .3, .03, 0, H / 2, zz, 'TINT')] + [box(.06, H - .34, .05, -1 + i * .2, H / 2, zz - .01, 'TINT') for i in range(11)]
    return r
out('container', cont(0), [B(-1.22, 1.22, 0, 2.65, -3.05, 3.05, 'TINT')], reach=.5)
out('container_open', cont(1), [B(s * 1.22 - (.1 if s > 0 else 0), s * 1.22 + (.1 if s < 0 else 0), 0, 2.65, -3.05, 3.05, 'TINT') for s in (-1, 1)] + [B(-1.22, 1.22, 2.55, 2.65, -3.05, 3.05, 'TINT'), B(-1.2, 1.2, 0, .15, -3.05, 3.05, 'wood')], reach=1.4)
def crane():
    r = []; h = 15; X = 23
    for s in (-1, 1):
        for z in (-3.2, 3.2): r += [loft([(0, [(0, 0)])], 'TINT') if 0 else B(s * X - .4, s * X + .4, .9, h, z - .4, z + .4, 'TINT', .04), B(s * X - .55, s * X + .55, .35, 1.0, z - 1.1, z + 1.1, 'yellow', .05)] + [lathe([(-.16, .02), (-.16, .33), (.16, .33), (.16, .02)], 'steeld', 14, 'X', (s * X, .33, z + d)) for d in (-.6, .6)]
        r += [B(s * X - .3, s * X + .3, 5, 5.6, -3.2, 3.2, 'TINT', .03), rod((s * X, 1.2, -3), (s * X, 5, 3), .11, 'TINT', 8), rod((s * X, 1.2, 3), (s * X, 5, -3), .11, 'TINT', 8), rod((s * X, 5.6, -3), (s * X, h - .4, 0), .11, 'TINT', 8), rod((s * X, 5.6, 3), (s * X, h - .4, 0), .11, 'TINT', 8), B(s * X - .35, s * X + .35, h - .4, h + .3, -3.6, 3.6, 'TINT', .03)]
    for z in (-1.8, 1.8): r += truss((-28, h + 1.1, z), (28, h + 1.1, z), 1.6, 1.0, 26, 'TINT', .10, .05) + [B(-28, 28, h + .28, h + .42, z - .3, z + .3, 'steeld')]
    r += rails([(-28, 2.6), (28, 2.6)], h + .5, 1.0) + [B(-28, 28, h + .42, h + .48, 2.3, 2.7, 'tread')]
    r += [B(3, 7, h - .1, h + .28, -2.6, 2.6, 'yellow', .03), B(3.6, 6.4, h + .3, h + 1.5, -1.2, 1.2, 'grey', .05), B(4.6, 6.6, h - 2.4, h - .15, 2.0, 4.0, 'white', .05), B(4.7, 6.5, h - 1.6, h - .6, 3.98, 4.03, 'glass')] + [rod((4.2 + dx, h - .1, dz), (4.2 + dx, 7.4, dz), .02, 'black', 4) for dx in (0, 1.6) for dz in (-.8, .8)] + [B(3.6, 6.4, 7.0, 7.4, -1.3, 1.3, 'yellow', .04)]
    r += ladder(-X, 3.65, .5, h, 1); return r
out('crane', crane(), [B(s * 23 - .4, s * 23 + .4, 0, 15, z - .4, z + .4, 'TINT') for s in (-1, 1) for z in (-3.2, 3.2)] + [B(-28, 28, 15.3, 16.9, z - .4, z + .4, 'TINT') for z in (-1.8, 1.8)] + [B(3.6, 6.4, 14, 16.5, -1.2, 1.2, 'grey')], rays=8, reach=.5)
def silo(r=4.4, h=9):
    o = [skin([(y0 + e, r + (.03 if i % 2 else 0)) for i, y0 in enumerate(np.arange(.3, h, 1.45)) for e in (0, 1.449)], 'TINT', 36, .08), tube([(h, 0), (h, r + .08), (h + .06, r + .08), (h + .9, .7), (h + .95, 0)], 'TINT', 36), tube([(0, 0), (0, r + .45), (.3, r + .4), (.3, 0)], 'conc', 28), rod((0, h + .8, 0), (0, h + 1.5, 0), .35, 'steel', 12)]
    o += [lathe([(y, r + .02), (y, r + .09), (y + .1, r + .09), (y + .1, r + .02)], 'steeld', 36, 'Y') for y in (3.1, 6.1)]
    n = 26; a0 = .5; a1 = a0 + 2.6; P = lambda t, q: (q * math.cos(a0 + (a1 - a0) * t), q * math.sin(a0 + (a1 - a0) * t))
    for i in range(n):
        t = (i + .5) / n; x, z = P(t, r + .52); o.append(box(.85, .04, .34, x, .3 + (h - .3) * t, z, 'tread', 0, -(a0 + (a1 - a0) * t)))
    for k in (.9, .45): o += [rod((P(i / 8, r + .95)[0], .3 + (h - .3) * i / 8 + k, P(i / 8, r + .95)[1]), (P((i + 1) / 8, r + .95)[0], .3 + (h - .3) * (i + 1) / 8 + k, P((i + 1) / 8, r + .95)[1]), .02, 'yellow', 5) for i in range(8)]
    o += [rod((P(i / 8, r + .95)[0], .3 + (h - .3) * i / 8, P(i / 8, r + .95)[1]), (P(i / 8, r + .95)[0], .3 + (h - .3) * i / 8 + .9, P(i / 8, r + .95)[1]), .02, 'yellow', 5) for i in range(9)]
    o += rails([(r * .97 * math.cos(a), r * .97 * math.sin(a)) for a in np.linspace(0, tau, 21)], h + .1, 1.0, 'yellow', 1.4)
    o += [pipe([(-r - .1, 1, 0), (-r - 1.2, 1, 0), (-r - 1.2, .25, 0), (-r - 1.2, .25, 2.4)], .16, 'steel', 10, .3), lathe([(-.03, .02), (-.03, .28), (.03, .28), (.03, .02)], 'red', 16, 'X', (-r - .7, 1.45, 0)), rod((-r - .7, 1, 0), (-r - .7, 1.45, 0), .03, 'steel', 6), lathe([(0, .02), (0, .42), (.1, .42), (.1, .02)], 'steeld', 16, 'Z', (0, 1.1, r - .02))]
    return o
out('silo', silo(), [tube([(0, 0), (0, 4.45), (9, 4.45), (9.9, .7), (9.95, 0)], 'TINT', 14)], rays=10)
def column():
    o = [tube([(0, 0), (0, 1.5), (.5, 1.4), (.5, 0)], 'conc', 20), tube([(.5, 0), (.5, 1.0), (13, 1.0), (13.6, .75), (18, .75), (18.4, .4), (18.5, 0)], 'TINT', 24)] + [lathe([(y, 1.0), (y, 1.05), (y + .08, 1.05), (y + .08, 1.0)], 'steeld', 24, 'Y') for y in (3, 7.2, 10.8)]
    for y in (4.2, 8.6, 13): o += [lathe([(y, 1.0), (y, 2.0), (y + .06, 2.0), (y + .06, 1.0)], 'tread', 20, 'Y')] + rails([(1.95 * math.cos(a), 1.95 * math.sin(a)) for a in np.linspace(0, tau, 13)], y, 1.0) + [rod((1.0 * math.cos(a), y - .9, 1.0 * math.sin(a)), (1.9 * math.cos(a), y, 1.9 * math.sin(a)), .035, 'steeld', 5) for a in np.linspace(0, tau, 7)[:-1]]
    o += ladder(0, 1.05, .5, 13, 1) + [pipe([(.7, 17.4, 0), (1.5, 18.2, 0), (1.5, 2, 0), (3.2, 2, 0)], .17, 'steel', 10, .5), pipe([(-1.0, 9.8, .2), (-1.5, 9.8, .2), (-1.5, 1.2, .2), (-3.2, 1.2, .2)], .13, 'steel', 10, .4), pipe([(0, 6.4, -.9), (0, 6.4, -1.5), (0, .6, -1.5), (0, .6, -3)], .11, 'yellow', 8, .3)]
    return o
out('column', column(), [tube([(0, 0), (0, 1.0), (13, 1.0), (18, .75), (18.4, 0)], 'TINT', 10)] + [tube([(y, 0), (y, 2), (y + .9, 2), (y + .9, 0)], 'yellow', 8) for y in (4.2, 8.6)], rays=8)
def rack():
    o = [];
    for x in (-3, 3):
        o += [B(x - .12, x + .12, 0, 5.2, s * 1.2 - .12, s * 1.2 + .12, 'TINT', .01) for s in (-1, 1)] + [B(x - .1, x + .1, y, y + .22, -1.5, 1.5, 'TINT') for y in (3.3, 4.7)] + [B(x - .3, x + .3, 0, .25, s * 1.2 - .3, s * 1.2 + .3, 'conc') for s in (-1, 1)]
    for y, L in ((3.52, ((-.95, .22, 'steel'), (-.4, .16, 'white'), (.1, .12, 'rust'), (.5, .12, 'rust'), (.98, .24, 'steel'))), (4.92, ((-.8, .28, 'white'), (-.1, .18, 'steel'), (.45, .12, 'yellow'), (.9, .2, 'steel')))): o += [rod((-3.02, y + r, z), (3.02, y + r, z), r, m, 12) for z, r, m in L] + [lathe([(-.04, r), (-.04, r + .07), (.04, r + .07), (.04, r)], 'steeld', 12, 'X', (x, y + r, z)) for z, r, m in L if r > .17 for x in (-1.2, )]
    o += [rod((-3, .4, s * 1.2), (3, 3.3, s * 1.2), .04, 'TINT', 6) for s in (-1, 1)]; return o
out('piperack', rack(), [B(x - .12, x + .12, 0, 5.2, s * 1.2 - .12, s * 1.2 + .12, 'TINT') for x in (-3, ) for s in (-1, 1)] + [B(-3, 3, y, y + .45, -1.2, 1.2, 'steel') for y in (3.5, 4.9)], rays=10)
out('gasball', [ball(3.6, (0, 5.2, 0), 'TINT', seg=36)] + [rod((3.3 * x, 0, 3.3 * z), (3.5 * x, 5.4, 3.5 * z), .16, 'TINT', 10) for x, z in ringp(8, 1)] + [rod((3.35 * a[0], .6, 3.35 * a[1]), (3.45 * b[0], 4.6, 3.45 * b[1]), .04, 'steeld', 5) for a, b in zip(ringp(8, 1), ringp(8, 1)[1:] + ringp(8, 1)[:1])] + [lathe([(5.15, 3.6), (5.15, 4.3), (5.21, 4.3), (5.21, 3.6)], 'tread', 28, 'Y'), tube([(8.7, 0), (8.7, .8), (8.9, .8), (8.9, 0)], 'steeld', 14)] + rails([(4.25 * math.cos(a), 4.25 * math.sin(a)) for a in np.linspace(0, tau, 17)], 5.2, 1.0) + ladder(0, 4.3, 0, 6.2, 1), [ball(3.6, (0, 5.2, 0), 'TINT', seg=12)] + [rod((3.3 * x, 0, 3.3 * z), (3.5 * x, 5.4, 3.5 * z), .16, 'TINT', 3) for x, z in ringp(8, 1)], rays=8)
band = lambda f, y0, y1, m, seg, n=2, e=.05: skin([(y0 + (y1 - y0) * i / n, f(y0 + (y1 - y0) * i / n) + e) for i in range(n + 1)], m, seg, .1)
ct = lambda y: 12 * (.62 + .38 * (abs(y / 38 - .74) / .74) ** 1.8)
def cooling(seg, n, legs):
    ys = [3.2 + (38 - 3.2) * i / n for i in range(n + 1)]; o = [skin([(y, ct(y)) for y in ys], 'conc', seg, .5), lathe([(37.6, ct(38)), (37.6, ct(38) + .5), (38.1, ct(38) + .5), (38.1, ct(38))], 'conc', seg, 'Y'), tube([(0, 0), (0, 12.6), (.4, 12.6), (.4, 0)], 'concd', seg)]
    o += [band(ct, 30.4, 32, 'red', seg), band(ct, 33.6, 35.2, 'white', seg), band(ct, 35.2, 36.8, 'red', seg)]
    if legs: o += [rod((12.2 * math.cos(a), 0, 12.2 * math.sin(a)), (ct(3.3) * math.cos(a + d), 3.4, ct(3.3) * math.sin(a + d)), .28, 'conc', 8) for a in np.linspace(0, tau, 21)[:-1] for d in (-.157, .157)] + [rod((ct(y0) * math.cos(a) * 1.004, y0, ct(y0) * math.sin(a) * 1.004), (ct(y1) * math.cos(a) * 1.004, y1, ct(y1) * math.sin(a) * 1.004), .09, 'conc', 4) for a in np.linspace(0, tau, 25)[:-1] for y0, y1 in zip(ys, ys[1:])] + ladder(0, ct(3.4) + .3, 0, 5, 1)
    else: o += [tube([(.4, 0), (.4, 10.5), (3.4, 10.5), (3.4, 0)], 'black', seg)]
    return o
out('cooltower', cooling(40, 12, 1), cooling(18, 6, 0), rays=8, reach=2)
def dome(seg, d):
    o = [tube([(0, 0), (0, 9), (8, 9), (8, 0)], 'conc', seg), tube([(8, 0), (8, 9.25), (8.5, 9.25)] + [(8.5 + 6.3 * math.sin(a), 9 * math.cos(a)) for a in np.linspace(0, pi / 2, 10 if d else 5)], 'conc', seg), skin([(6.4, 9.1), (7.6, 9.1)], 'blue', seg, .1)]
    if d: o += [B(-.35, .35, 0, 8, 8.7, 9.35, 'conc', .02)] * 0 + [(lambda b, a: (b.data.transform(Matrix.Rotation(a, 4, 'Y')), b)[1])(B(-.4, .4, 0, 8, 8.7, 9.4, 'conc', .03), a) for a in np.linspace(0, tau, 13)[:-1]] + rails([(9.1 * math.cos(a), 9.1 * math.sin(a)) for a in np.linspace(0, tau, 25)], 8.5, 1.0) + [rod((0, 14.6, 0), (0, 17.6, 0), .08, 'red', 6), B(-1.4, 1.4, 0, 3, 8.4, 9.9, 'concd', .03), B(-1.1, 1.1, 0, 2.6, 9.85, 9.95, 'yellow'), pipe([(8.8, 5, 2), (11, 5, 2), (11, 0, 2)], .4, 'steel', 12, .8)]
    return o
out('dome', dome(40, 1), dome(16, 0), rays=8, reach=1.2)
st = lambda y: 1.7 - .8 * y / 30
out('stack', [tube([(0, 0), (0, 2.3), (1.2, 2.1), (1.2, 0)], 'conc', 16), skin([(1.2, st(1.2)), (18, st(18))], 'conc', 24, .3)] + [band(st, 18 + i * 2.4, 20.4 + i * 2.4, ('red', 'white')[i % 2], 24, 1, 0) for i in range(5)] + [lathe([(y, st(y)), (y, st(y) + .9), (y + .06, st(y) + .9), (y + .06, st(y))], 'tread', 18, 'Y') for y in (15, 27)] + rails([((st(27) + .85) * math.cos(a), (st(27) + .85) * math.sin(a)) for a in np.linspace(0, tau, 13)], 27) + ladder(0, 1.95, 1, 27, 1, False), [tube([(0, 0), (0, 1.7), (18, st(18)), (18, 0)], 'conc', 8)] + [tube([(18 + i * 2.4, 0), (18 + i * 2.4, st(18 + i * 2.4)), (20.4 + i * 2.4, st(20.4 + i * 2.4)), (20.4 + i * 2.4, 0)], ('red', 'white')[i % 2], 8) for i in range(5)], rays=8)
def wtower(seg, d):
    o = [tube([(9.6, 0), (9.6, .5), (10, 1.6), (10.8, 3.2), (11.6, 3.5), (14.4, 3.5), (15.6, 2.0), (16, .4), (16, 0)], 'TINT', seg)]
    o += [rod((x * 1.25, 0, z * 1.25), (x * .92, 11.2, z * .92), .16 if d else .2, 'TINT', 8 if d else 3) for x, z in ringp(6, 3.3)]
    if d: o += [rod((0, 0, 0), (0, 9.8, 0), .45, 'TINT', 14), lathe([(11.5, 3.5), (11.5, 4.3), (11.57, 4.3), (11.57, 3.5)], 'tread', 24, 'Y')] + rails([(4.25 * math.cos(a), 4.25 * math.sin(a)) for a in np.linspace(0, tau, 17)], 11.57) + ladder(0, 4.3, 0, 12.4, 1) + [rod((a[0] * k0, y0, a[1] * k0), (b[0] * k1, y1, b[1] * k1), .03, 'steeld', 5) for y0, y1, k0, k1 in ((.3, 5.2, 1.24, 1.1), (5.2, 10.4, 1.1, .94)) for a, b in zip(ringp(6, 3.3), ringp(6, 3.3)[1:] + ringp(6, 3.3)[:1]) for a, b in ((a, b), (b, a))] + [rod((a[0] * 1.1, 5.2, a[1] * 1.1), (b[0] * 1.1, 5.2, b[1] * 1.1), .06, 'TINT', 6) for a, b in zip(ringp(6, 3.3), ringp(6, 3.3)[1:] + ringp(6, 3.3)[:1])]
    return o
out('watertower', wtower(32, 1), wtower(12, 0), rays=8)
# ================================================================ halls, towers, stands
def hangar(d):
    W, L, n = 9, 10, 16; arc = [(-W * math.cos(a), 1.6 + 6.6 * math.sin(a)) for a in np.linspace(0, pi, n + 1)]; P = [(-W, 0)] + arc + [(W, 0)]; o = []
    o.append(quads([[(a[0], a[1], -L), (a[0], a[1], L), (b[0], b[1], L), (b[0], b[1], -L)] for a, b in zip(P, P[1:])], 'TINT')); Q = [(x * .985, y * .985) for x, y in P]
    o.append(quads([[(a[0], a[1], L), (a[0], a[1], -L), (b[0], b[1], -L), (b[0], b[1], L)] for a, b in zip(Q, Q[1:])], 'corrd' if d else 'black'))
    o.append(quads([[(0, 0, -L + .02)] + [(x, y, -L + .02) for x, y in (a, b)] for a, b in zip(P, P[1:])] + [[(0, 0, -L)] + [(x, y, -L) for x, y in (b, a)] for a, b in zip(P, P[1:])], 'TINT'))
    if d:
        for z in np.linspace(-L + .3, L - .1, 6): o.append(pipe([(x * .97, max(0, y * .97), z) for x, y in P], .10, 'steeld', 6, .3))
        o += [B(s * W * .985 - .15, s * W * .985 + .15, 0, .5, -L, L, 'conc') for s in (-1, 1)] + [B(s * 7.4 - 1.5, s * 7.4 + 1.5, 0, 5.2, L - .15, L - .02, 'TINT') for s in (-1, 1)] + [B(-8.6, 8.6, 5.2, 5.6, L - .25, L + .1, 'yellow')] + [box(1.4, .08, .3, 0, 7.6, z, 'lamp') for z in (-5, 0, 5)] + [B(-9, 9, .0, .03, -L, L, 'conc')]
        o.append(quads([[(a[0], a[1], L - .05), (b[0], b[1], L - .05), (b[0], 5.5, L - .05), (a[0], 5.5, L - .05)][::-1] for a, b in zip(P, P[1:]) if a[1] > 5.5 and b[1] > 5.5], 'TINT'))
    return o
out('hangar', hangar(1), hangar(0), rays=14, reach=2.5, limit=.5)
def stand(d):
    L = 8.4; o = []
    for i in range(9):
        y = .42 * (i + 1); z = i * .86; o.append(B(-L / 2, L / 2, 0 if i == 0 else y - .5, y, z, z + .88, 'conc'))
        if d and i: o += [[B(x - .21, x + .21, y + .12, y + .18, z + .28, z + .68, 'TINT'), box(.42, .42, .05, x, y + .42, z + .72, 'TINT', .15)] for x in np.arange(-3.7, 3.9, .528) if abs(x) > .5]
        elif i: o.append(B(-3.9, 3.9, y + .1, y + .5, z + .4, z + .75, 'TINT'))
    o += [B(-L / 2, L / 2, 0, 9.4, 7.74, 8.2, 'conc'), B(-L / 2, L / 2, 6.6, 8.2, 8.18, 8.34, 'TINT'), B(-L / 2, L / 2, .3, 1.35, -.12, 0, 'white'), box(L, .10, 9, 0, 10.0, 4.4, 'corr', .10)]
    if d: o += [truss((x, 9.4, 8.0), (x, 10.1, .2), .7, .3, 8, 'steel', .05, .025) for x in (-3.4, 0, 3.4)] + [B(x - .25, x + .25, 0, 9.4, 8.2, 8.8, 'conc', .02) for x in (-L / 2 + .3, L / 2 - .3)] + [B(-1.2, 1.2, 0, 2.6, 8.15, 8.24, 'black'), B(-3.6, -1.9, 3.2, 5.6, 8.17, 8.24, 'glass'), B(1.9, 3.6, 3.2, 5.6, 8.17, 8.24, 'glass')] + rails([(-L / 2, 7.7), (L / 2, 7.7)], 3.8)
    return o
out('stand', stand(1), stand(0), rays=8, reach=.8)
out('floodlight', [tube([(0, 0), (0, .8), (.4, .7), (.4, 0)], 'conc', 14), rod((0, .4, 0), (0, 21, 0), .34, 'steel', 14, .20), B(-3.2, 3.2, 20.8, 24.2, -.12, .04, 'steeld', .03)] + ladder(0, .42, 1, 21, 1, False) + [bevel(lathe([(0, 0), (0, .30), (.34, .40), (.34, 0)], 'grey', 14, 'Z', (-2.6 + i * 1.04, 21.4 + j * 1.05, .04)), .01, 1) for i in range(6) for j in range(3)] + [lathe([(.345, 0), (.345, .37), (.35, .37), (.35, 0)], 'lamp', 14, 'Z', (-2.6 + i * 1.04, 21.4 + j * 1.05, .04)) for i in range(6) for j in range(3)], [rod((0, 0, 0), (0, 21, 0), .3, 'steel', 5), B(-3.2, 3.2, 20.8, 24.2, -.12, .3, 'lamp')], rays=8)
out('goal', [rod((s * 3.66, 0, 0), (s * 3.66, 2.44, 0), .06, 'white', 10) for s in (-1, 1)] + [rod((-3.66, 2.44, 0), (3.66, 2.44, 0), .06, 'white', 10)] + [pipe([(s * 3.66, 2.44, 0), (s * 3.66, 2.3, -.9), (s * 3.66, 0, -1.8)], .025, 'white', 6) for s in (-1, 1)] + [rod((-3.66 + i * .366, 2.44, 0), (-3.66 + i * .366, 0, -1.8), .006, 'white', 3) for i in range(21)] + [rod((-3.66, 2.44 * (1 - k), -1.8 * k), (3.66, 2.44 * (1 - k), -1.8 * k), .006, 'white', 3) for k in np.linspace(0, 1, 9)])
def ctower(d):
    o = [B(-2.4, 2.4, 0, 13, -2.4, 2.4, 'TINT', .05), B(-3.2, 3.2, 13, 13.4, -3.2, 3.2, 'conc', .03), B(-3.6, 3.6, 17, 17.5, -3.6, 3.6, 'conc', .04)]
    P, Q = ringp(8, 3.0, pi / 8), ringp(8, 3.5, pi / 8); n = 8
    o += [quads([[(P[(i + 1) % n][0], 13.4, P[(i + 1) % n][1]), (P[i][0], 13.4, P[i][1]), (Q[i][0], 14.3, Q[i][1]), (Q[(i + 1) % n][0], 14.3, Q[(i + 1) % n][1])] for i in range(n)], 'TINT'), quads([[(Q[(i + 1) % n][0], 14.3, Q[(i + 1) % n][1]), (Q[i][0], 14.3, Q[i][1]), (Q[i][0] * 1.05, 17, Q[i][1] * 1.05), (Q[(i + 1) % n][0] * 1.05, 17, Q[(i + 1) % n][1] * 1.05)] for i in range(n)], 'glass')]
    if d: o += [rod((q[0], 14.3, q[1]), (q[0] * 1.05, 17, q[1] * 1.05), .07, 'white', 6) for q in Q] + rails([(4.1 * x, 4.1 * z) for x, z in ringp(8, 1, pi / 8) + ringp(8, 1, pi / 8)[:1]], 13.4) + [tube([(13.3, 0), (13.3, 4.2), (13.42, 4.2), (13.42, 0)], 'tread', 8), rod((1, 17.5, 1), (1, 22, 1), .05, 'red', 6), rod((-1, 17.5, -.6), (-1, 20.5, -.6), .04, 'steel', 6), rod((0, 17.5, 0), (0, 18.6, 0), .15, 'steel', 8), box(2.6, .5, .3, 0, 18.8, 0, 'white', 0, .5), B(-.6, .6, 0, 2.3, 2.38, 2.46, 'dark'), B(-1.0, 1.0, 2.4, 2.5, 2.4, 3.3, 'conc')] + [B(-.5, .5, y, y + 1.2, 2.38, 2.44, 'glass') for y in (4, 7, 10)] + [B(2.38, 2.44, y, y + 1.2, -.5, .5, 'glass') for y in (4, 7, 10)]
    return o
out('ctower', ctower(1), ctower(0), rays=8)
out('turbine', [tube([(0, 0), (0, 2.6), (.3, 2.5), (.3, 0)], 'conc', 20), skin([(.3, 1.35), (10, 1.1), (20, .85), (25, .72)], 'white', 28, .1), loft([(-1.6, [(0, 24.6), (.9, 24.8), (.95, 26), (0, 26.3)]), (3.4, [(0, 24.9), (.7, 25), (.75, 26), (0, 26.2)])], 'white', 0), B(-.45, .45, .3, 2.3, 1.25, 1.42, 'grey', .02), rod((0, 26, 2.6), (0, 27.2, 2.6), .03, 'red', 5)], [rod((0, 0, 0), (0, 25, 0), 1.3, 'white', 8, .72), B(-.9, .9, 24.7, 26.2, -1.6, 3.4, 'white')], rays=8)
def rotor(n):
    o = [lathe([(-.8, 0), (-.7, .4), (0, .85), (1.0, .85), (1.0, 0)], 'white', 18 if n > 4 else 6, 'Z')]
    for k in range(3):
        R = []
        for i in range(n + 1):
            t = i / n; c = (.9 + 1.0 * math.sin(min(1, t * 4) * pi / 2)) * (1 - t * .8); th = .28 * (1 - t) + .03; tw = .5 * (1 - t); q = [(-c * .3, 0), (0, th), (c * .7, 0), (0, -th * .6)]; R.append([Matrix.Rotation(k * tau / 3, 4, 'Z') @ Vector((x * math.cos(tw) - z * math.sin(tw), .5 + 14 * t, x * math.sin(tw) + z * math.cos(tw))) for x, z in q])
        o.append(quads([[a[j], a[(j + 1) % 4], b[(j + 1) % 4], b[j]] for a, b in zip(R, R[1:]) for j in range(4)], 'white'))
    return o
out('rotor', rotor(12), rotor(3), rays=6, ground=None, limit=.9)
def mast(): return truss((0, 0, 0), (0, 18, 0), 1.1, 1.1, 14, 'TINT', .05, .03) + [tube([(0, 0), (0, 1.1), (.3, 1.1), (.3, 0)], 'conc', 8), rod((0, 18, 0), (0, 22, 0), .05, 'white', 6), ball(.12, (0, 22, 0), 'lampr', seg=8)] + [lathe([(0, .02), (.1, .4), (.24, .62), (.28, .62), (.14, .4), (.04, .02)], 'white', 18, 'Z', (x, y, .6)) for x, y in ((0, 13), (.2, 15.4))] + [rod((0, 17, 0), (7 * math.cos(a), 0, 7 * math.sin(a)), .012, 'steeld', 3) for a in (0, 2.09, 4.19)]
out('mast', mast(), [B(-.5, .5, 0, 18, -.03, .03, 'TINT'), rod((0, 18, 0), (0, 22, 0), .06, 'white', 3)], rays=6)
# ================================================================ streets
P = lambda *a, **k: out(*a, **{**dict(rays=20), **k})
P('curb', [B(-1.5, -.004, -.1, .14, -.15, 0, 'conc', .02), B(.004, 1.5, -.1, .14, -.15, 0, 'conc', .02), B(-1.5, 1.5, -.1, .13, -2.2, -.15, 'paver')])
P('jersey', [loft([(z, [(0, 0), (.31, 0), (.31, .08), (.19, .30), (.12, .84), (.10, .90), (0, .90)]) for z in (-1, 1)], 'conc', 0), B(-.34, .34, .02, .10, -.8, -.5, 'black'), box(.40, .14, .3, 0, .62, .5, 'yellow')])
bpy.app.driver_namespace['x'] = 0
P('lamp_post', [tube([(0, 0), (0, .22), (.12, .22), (.5, .13), (1.1, .10), (1.1, 0)], 'TINT', 14), rod((0, 1.0, 0), (0, 5.3, 0), .075, 'TINT', 12, .05), pipe([(0, 5.2, 0), (0, 5.9, 0), (1.5, 6.1, 0)], .04, 'TINT', 8, .5), bevel(box(.75, .12, .28, 1.75, 6.08, 0, 'TINT'), .03, 2), box(.6, .02, .2, 1.75, 6.01, 0, 'lamp'), B(.09, .12, 1.4, 2.0, -.08, .08, 'steeld')], [rod((0, 0, 0), (0, 6, 0), .08, 'TINT', 4), B(0, 2.1, 6, 6.1, -.08, .08, 'TINT')])
P('powerpole', [rod((0, -.3, 0), (0, 9, 0), .17, 'bark', 12, .12), box(.12, .14, 2.4, 0, 8.3, 0, 'woodd'), box(.12, .12, 1.6, 0, 7.4, 0, 'woodd'), rod((0, 7.6, 0), (0, 8.2, .9), .02, 'steel', 5), rod((0, 7.6, 0), (0, 8.2, -.9), .02, 'steel', 5), tube([(6.0, 0), (6.0, .24), (6.8, .24), (6.9, .1), (6.9, 0)], 'grey', 14)][:-1] + [lathe([(6.0, 0), (6.0, .25), (6.85, .25), (6.95, .1), (6.95, 0)], 'grey', 14, 'Y', (.35, 0, 0))] + [lathe([(8.37, .02), (8.37, .06), (8.42, .035), (8.46, .06), (8.52, .03), (8.52, .0)], 'brown', 8, 'Y', (0, 0, z)) for z in (-1.1, -.55, .55, 1.1)], [rod((0, 0, 0), (0, 9, 0), .15, 'bark', 4), box(.12, .14, 2.4, 0, 8.3, 0, 'woodd')])
P('trafficlight', [tube([(0, 0), (0, .2), (.4, .16), (.4, 0)], 'dark', 12), rod((0, .3, 0), (0, 5.4, 0), .08, 'dark', 12), pipe([(0, 5.0, 0), (0, 5.5, 0), (3.6, 5.6, 0)], .05, 'dark', 8, .4)] + [x for bx, by in ((3.3, 4.9), (0, 2.7)) for x in ([bevel(box(.34, .98, .22, bx, by, .14, 'dark'), .03, 2)] + [lathe([(.25, 0), (.25, .11), (.26, .11), (.26, 0)], m, 14, 'Z', (bx, by + y, 0)) for y, m in ((.31, 'lampr'), (0, 'black'), (-.31, 'black'))] + [lathe([(.25, .115), (.25, .135), (.42, .135), (.42, .115)], 'dark', 12, 'Z', (bx, by + y, 0), pi * .25, pi * 1.75) for y in (.31, 0, -.31)])], [rod((0, 0, 0), (0, 5.4, 0), .08, 'dark', 4), box(.34, .98, .22, 3.3, 4.9, .14, 'dark'), B(0, 3.6, 5.5, 5.6, -.05, .05, 'dark')])
P('roadsign', [rod((0, 0, 0), (0, 2.5, 0), .035, 'steel', 8), lathe([(.04, 0), (.04, .36), (.055, .36), (.055, 0)], 'red', 24, 'Z', (0, 2.25, 0)), lathe([(.056, 0), (.056, .27), (.058, .27), (.058, 0)], 'white', 24, 'Z', (0, 2.25, 0))])
P('billboard', [rod((s * 2.2, 0, -.2), (s * 2.2, 6.6, -.2), .14, 'TINT', 10) for s in (-1, 1)] + [B(-3.8, 3.8, 3.4, 6.9, -.1, .05, 'white', .02), B(-3.95, 3.95, 3.25, 3.4, -.15, .15, 'dark'), B(-3.95, 3.95, 6.9, 7.05, -.15, .15, 'dark'), B(-3.95, 3.95, 3.0, 3.06, .1, .8, 'tread'), B(-3.7, .4, 3.5, 6.8, .05, .06, 'TINT'), B(.6, 3.5, 5.4, 6.3, .05, .06, 'dark'), B(.6, 2.8, 4.3, 4.8, .05, .06, 'dark')] + [truss((x, 3.3, -.35), (x, 6.9, -.35), .3, .3, 5, 'steeld', .025, .015) for x in (-3, 0, 3)], [B(-3.9, 3.9, 3.3, 7, -.1, .05, 'TINT')] + [rod((s * 2.2, 0, -.2), (s * 2.2, 6.6, -.2), .14, 'TINT', 3) for s in (-1, 1)])
P('hydrant', [tube([(0, 0), (0, .17), (.06, .17), (.07, .11), (.5, .11), (.52, .15), (.57, .15), (.68, .09), (.72, .03), (.76, .03), (.76, 0)], 'red', 16), rod((-.2, .42, 0), (.2, .42, 0), .055, 'red', 10), rod((0, .40, 0), (0, .40, .19), .07, 'yellow', 10)])
P('bench', [B(-.9, .9, .43, .47, z, z + .10, 'wood', .008) for z in (-.2, -.08, .04, .16)] + [box(1.8, .11, .03, 0, y, z, 'wood', .2) for y, z in ((.62, -.27), (.78, -.30))] + [pipe([(s * .7, 0, .22), (s * .7, .42, .24), (s * .7, .42, -.22), (s * .7, .86, -.33)], .025, 'dark', 6, .05) for s in (-1, 1)] + [pipe([(s * .7, 0, -.28), (s * .7, .42, -.2)], .025, 'dark', 6) for s in (-1, 1)])
P('bin', [skin([(.05, .24), (.85, .28)], 'TINT', 18, .02), tube([(0, 0), (0, .24), (.06, .24), (.06, 0)], 'dark', 18), lathe([(.85, .20), (.85, .30), (.90, .30), (.90, .20)], 'dark', 18, 'Y'), ball(.2, (0, .74, 0), 'black', (1, .5, 1), 10)])
P('dumpster', [loft([(z, [(0, .18), (.95, .18), (1.02, 1.15), (0, 1.15)]) for z in (-.65, .65)], 'TINT', 0)] + [B(x - .03, x + .03, .2, 1.12, .64, .72, 'TINT') for x in (-.9, -.45, 0, .45, .9)] + [B(-1.08, 1.08, 1.08, 1.17, -.72, .72, 'TINT', .01), box(1.06, .05, 1.4, -.54, 1.24, 0, 'dark', .07), box(1.06, .05, 1.4, .54, 1.24, 0, 'dark', .07)] + [lathe([(-.04, 0), (-.04, .09), (.04, .09), (.04, 0)], 'rubber', 10, 'X', (x, .09, z)) for x in (-.85, .85) for z in (-.5, .5)], [B(-1.05, 1.05, .1, 1.25, -.7, .7, 'TINT')])
P('mailbox', [bevel(box(.5, .9, .45, 0, .75, 0, 'blue'), .04, 2), rod((-.25, 1.2, 0), (.25, 1.2, 0), .22, 'blue', 14), box(.36, .05, .02, 0, 1.12, .225, 'black')] + [B(x - .03, x + .03, 0, .32, z - .03, z + .03, 'dark') for x in (-.2, .2) for z in (-.17, .17)])
P('busstop', [B(-2, 2, 2.4, 2.5, -.8, .8, 'dark', .02), B(-1.95, 1.95, .35, 2.2, -.76, -.74, 'glassl'), B(-2, -1.97, .35, 2.2, -.7, .5, 'glassl'), B(1.93, 2.0, .3, 2.2, -.7, .4, 'TINT', .01)] + [rod((x, 0, z), (x, 2.4, z), .035, 'steel', 8) for x in (-1.95, 0, 1.95) for z in (-.75, )] + [rod((s * 1.95, 0, .6), (s * 1.95, 2.4, .6), .035, 'steel', 8) for s in (-1, 1)] + [B(-1.4, 1.2, .44, .49, -.6, -.2, 'wood', .01), B(-1.2, -1.15, 0, .44, -.55, -.25, 'dark'), B(.95, 1.0, 0, .44, -.55, -.25, 'dark')], [B(-2, 2, 2.4, 2.5, -.8, .8, 'dark'), B(-1.95, 1.95, .35, 2.2, -.76, -.74, 'glassl')])
P('fence', [B(-1.5, 1.5, 0, .14, -.06, .06, 'conc')] + [rod((x, 0, 0), (x, 2.3, 0), .035, 'steel', 6) for x in (-1.5, )] + [rod((-1.5, y, 0), (1.5, y, 0), .018, 'steel', 5) for y in (.2, 2.2)] + [rod((-1.5 + i * .25, .2, 0), (-1.5 + i * .25, 2.2, 0), .009, 'steel', 3) for i in range(1, 12)] + [rod((-1.5, .2 + i * .25, 0), (1.5, .2 + i * .25, 0), .006, 'steel', 3) for i in range(1, 8)] + [rod((-1.5, 2.3 + i * .09, i * .06), (1.5, 2.3 + i * .09, i * .06), .008, 'steeld', 3) for i in range(1, 4)], [rod((-1.5, 0, 0), (-1.5, 2.3, 0), .04, 'steel', 3), B(-1.5, 1.5, 0, .14, -.05, .05, 'conc'), B(-1.5, 1.5, 2.17, 2.23, -.02, .02, 'steel')])
P('fencewood', [B(-1.5 + i * .25 + .01, -1.5 + i * .25 + .24, .06, 1.75 + (i * 7 % 5) * .012, -.012, .012, 'woodx') for i in range(12)] + [B(-1.5, 1.5, y, y + .09, -.055, -.012, 'wood') for y in (.35, 1.35)] + [B(-1.55, -1.45, 0, 1.85, -.1, 0, 'woodd')], [B(-1.5, 1.5, .06, 1.77, -.015, .015, 'woodx')])
P('perimwall', [B(-1.5, 1.5, 0, 3.6, -.15, .15, 'precast'), B(-1.5, 1.5, 3.6, 3.75, -.22, .22, 'conc', .02), B(-1.62, -1.38, 0, 3.9, -.26, .26, 'conc', .02)] + [rod((-1.5, 3.9 + i * .14, 0), (1.5, 3.9 + i * .14, 0), .008, 'steeld', 3) for i in range(3)], [B(-1.5, 1.5, 0, 3.75, -.18, .18, 'precast')])
# ================================================================ military and yard
def bags(n, rows):
    o = []; r = random.Random(3)
    for j in range(rows):
        k = n - (j % 2)
        for i in range(k): b = ball(.5, (0, 0, 0), 'sack', (.52, .19, .33), 10); b.data.transform(Matrix.Translation(((i - (k - 1) / 2) * .48, .09 + j * .165, r.uniform(-.02, .02))) @ Matrix.Rotation(r.uniform(-.1, .1), 4, 'Y')); o.append(b)
    return o
P('sandbags', bags(6, 5) + [b for b in bags(6, 3) if b.data.transform(Matrix.Translation((.1, 0, .32))) is None], [B(-1.4, 1.4, 0, .85, -.16, .2, 'sack')], dec=.45, rays=14)
P('hesco', [bevel(box(1.1, 1.35, 1.1, 0, .675, 0, 'sack'), .04, 2), box(1.0, .1, 1.0, 0, 1.36, 0, 'dirt')] + [rod((-.56, .1 + i * .15, s * .565), (.56, .1 + i * .15, s * .565), .006, 'steel', 3) for i in range(9) for s in (-1, 1)] + [rod((-.5 + i * .167, 0, s * .565), (-.5 + i * .167, 1.36, s * .565), .006, 'steel', 3) for i in range(7) for s in (-1, 1)], [B(-.55, .55, 0, 1.38, -.55, .55, 'sack')])
P('tanktrap', [(lambda b, m: (b.data.transform(m), b)[1])(B(-.9, .9, -.07, .07, -.07, .07, 'rust', .01), Matrix.Translation((0, .62, 0)) @ Matrix.Rotation(.62, 4, 'Z') @ Matrix.Rotation(a, 4, 'Y') @ Matrix.Rotation(b, 4, 'Z')) for a, b in ((0, 0), (pi / 2, 0), (0, pi / 2))])
def drum(m, cap): return [skin([(.02, .285), (.28, .285), (.30, .30), (.33, .30), (.35, .285), (.58, .285), (.60, .30), (.63, .30), (.65, .285), (.90, .285)], m, 20, .02), lathe([(.86, 0), (.86, .285), (.88, .285), (.88, 0)], m, 20, 'Y'), tube([(0, 0), (0, .29), (.03, .29), (.03, 0)], m, 20), lathe([(.90, .27), (.90, .30), (.92, .30), (.92, .27)], m, 20, 'Y'), lathe([(.88, 0), (.88, .035), (.905, .035), (.905, 0)], cap, 8, 'Y', (.17, 0, 0))]
fdrum = lambda m: [rod((0, 0, 0), (0, .91, 0), .29, m, 8)]
for n in ('rust', 'blue', 'red'): P('barrel_' + n, drum(n, 'steel'), fdrum(n), dec=.55)
def crate(s, m='wood'):
    h = s / 2; t = .03; o = []
    for a in (0, 1, 2, 3):
        f = [B(-h + t, h - t, .04 + i * (s - .08) / 5, .04 + (i + .94) * (s - .08) / 5, h - t, h - t + .02, m) for i in range(5)] + [B(-h, -h + .1, 0, s, h - .03, h, m), B(h - .1, h, 0, s, h - .03, h, m), box(s * 1.25, .09, .02, 0, h, h - .005, m, 0, 0, .7)]; [b.data.transform(Matrix.Rotation(a * pi / 2, 4, 'Y')) for b in f]; o += f
    return o + [B(-h + i * s / 5 + .006, -h + (i + 1) * s / 5 - .006, s - .02, s + .01, -h, h, m) for i in range(5)] + [B(-h, h, 0, .03, -h, h, m)]
P('crate_c', crate(.9), [B(-.45, .45, 0, .9, -.45, .45, 'wood')]); P('crate_b', crate(1.4), [B(-.7, .7, 0, 1.4, -.7, .7, 'wood')])
P('milbox', [bevel(box(1.3, .42, .52, 0, .23, 0, 'olive'), .02, 2), bevel(box(1.32, .12, .54, 0, .48, 0, 'olive'), .02, 2)] + [B(x - .03, x + .03, .36, .50, .26, .285, 'steel') for x in (-.4, .4)] + [pipe([(s * .65, .3, -.12), (s * .71, .3, -.12), (s * .71, .3, .12), (s * .65, .3, .12)], .012, 'dark', 5, .03) for s in (-1, 1)] + [box(.4, .1, .004, 0, .26, .262, 'white')])
P('pallet', [B(-.6, .6, .115, .135, -.5 + i * .17, -.5 + i * .17 + .12, 'woodl') for i in range(6)] + [B(x - .05, x + .05, .02, .115, -.5, .5, 'wood') for x in (-.54, 0, .54)] + [B(-.6, .6, 0, .02, z - .05, z + .05, 'wood') for z in (-.45, 0, .45)])
P('bricks', [B(-.5, .5, .14, .95, -.45, .45, 'brick', .01)] + [B(-.6, .6, .11, .13, -.5, .5, 'wood')] + [B(x - .05, x + .05, 0, .11, -.5, .5, 'wood') for x in (-.5, 0, .5)] + [B(x - .01, x + .01, .13, .957, -.457, .457, 'dark') for x in (-.25, .25)])
P('reel', [lathe([(z, .06), (z, .75), (z + .05, .75), (z + .05, .06)], 'wood', 24, 'Z', (0, .75, 0)) for z in (-.45, .40)] + [lathe([(-.4, 0), (-.4, .5), (.4, .5), (.4, 0)], 'black', 24, 'Z', (0, .75, 0))] + [lathe([(-.4 + i * .1, .45), (-.4 + i * .1 + .05, .54), (-.4 + i * .1 + .1, .45)], 'black', 20, 'Z', (0, .75, 0)) for i in range(8)], [rod((0, .75, -.45), (0, .75, .45), .72, 'wood', 10)])
P('pipes', [rod((-2.5, y, z), (2.5, y, z), .2, m, 14) for y, z, m in ((.2, -.42, 'conc'), (.2, 0, 'conc'), (.2, .42, 'conc'), (.55, -.21, 'conc'), (.55, .21, 'conc'))] + [lathe([(x, 0), (x, .155), (x + .004, .155), (x + .004, 0)], 'black', 14, 'X', (0, y, z)) for x in (-2.504, 2.5) for y, z in ((.2, -.42), (.2, 0), (.2, .42), (.55, -.21), (.55, .21))], [B(-2.5, 2.5, 0, .6, -.5, .5, 'conc')])
tyre = lambda y: [lathe([(-.1, .20), (-.1, .30), (-.07, .34), (.07, .34), (.1, .30), (.1, .20)], 'rubber', 20, 'Y', (0, y, 0))]
P('tyre', tyre(.1)); P('tyres', [t for i in range(5) for t in (lambda l, dx, dz: [o for o in l if o.data.transform(Matrix.Translation((dx, 0, dz))) is None])(tyre(.1 + i * .2), .03 * (i % 3 - 1), .03 * (i % 2))], [rod((0, 0, 0), (0, 1, 0), .33, 'rubber', 8)])
def tent():
    prof = [(-2.6, 0), (-2.6, 1.7), (0, 3.0), (2.6, 1.7), (2.6, 0)]; L = 3.6; n = 6; o = []
    for a, b in zip(prof, prof[1:]):
        for i in range(n):
            z0, z1 = -L + 2 * L * i / n, -L + 2 * L * (i + 1) / n; mid = lambda z: 1 - .03 * math.sin((z + L) * pi * n / (2 * L)) ** 2; o.append(quads([[(a[0], a[1], z0), (a[0], a[1], z1), (b[0], b[1], z1), (b[0], b[1], z0)], [(b[0] * .99, b[1] * .99, z0), (b[0] * .99, b[1] * .99, z1), (a[0] * .99, a[1] * .99, z1), (a[0] * .99, a[1] * .99, z0)]], 'canvasg'))
    e = lambda z, d: quads([[(-2.6, 0, z), (-1.0, 0, z), (-1.0, 2.5, z), (-2.6, 1.7, z)][::d], [(1.0, 0, z), (2.6, 0, z), (2.6, 1.7, z), (1.0, 2.5, z)][::d], [(-1.0, 2.2, z), (1.0, 2.2, z), (1.0, 2.5, z), (0, 3.0, z), (-1.0, 2.5, z)][::d]], 'canvasg')
    o += [e(L, 1), e(L - .02, -1), e(-L, -1), e(-L + .02, 1)] + [rod((x, 0, z), (x, h, z), .03, 'steel', 6) for x, h in ((-2.55, 1.65), (2.55, 1.65), (0, 2.95)) for z in (-L + .05, L - .05)] + [rod((s * 2.6, 1.7, z), (s * 4.0, 0, z), .008, 'cream', 3) for s in (-1, 1) for z in np.linspace(-L, L, 5)] + [box(1.4, .5, .01, 0, 2.7, 3.62, 'white') for _ in (0, )] * 0; return o
P('tent', tent(), [prism([(-3.6, 0), (3.6, 0), (3.6, .01), (-3.6, .01)], 5.2, 'canvasg'), quads([[(-2.6, 1.7, -3.6), (-2.6, 1.7, 3.6), (0, 3, 3.6), (0, 3, -3.6)], [(2.6, 1.7, 3.6), (2.6, 1.7, -3.6), (0, 3, -3.6), (0, 3, 3.6)], [(-2.6, 0, -3.6), (-2.6, 0, 3.6), (-2.6, 1.7, 3.6), (-2.6, 1.7, -3.6)], [(2.6, 0, 3.6), (2.6, 0, -3.6), (2.6, 1.7, -3.6), (2.6, 1.7, 3.6)], [(-2.6, 0, 3.6), (2.6, 0, 3.6), (2.6, 1.7, 3.6), (0, 3, 3.6), (-2.6, 1.7, 3.6)], [(2.6, 0, -3.6), (-2.6, 0, -3.6), (-2.6, 1.7, -3.6), (0, 3, -3.6), (2.6, 1.7, -3.6)]], 'canvasg')], reach=1.5)
P('camonet', [quads([[(x * 3, 2.6 - .5 * (abs(x) + abs(z)) / 2 - .12 * ((i + j) % 2), z * 3) for x, z, i, j in ((a, b, ia, jb), (a, b1, ia, jb + 1), (a1, b1, ia + 1, jb + 1), (a1, b, ia + 1, jb))] for ia, (a, a1) in enumerate(zip(np.linspace(-1, 1, 7), np.linspace(-1, 1, 7)[1:])) for jb, (b, b1) in enumerate(zip(np.linspace(-1, 1, 7), np.linspace(-1, 1, 7)[1:])) if (ia * 3 + jb * 5) % 7], 'canvasg')] + [rod((s * 2.7, 0, t * 2.7), (s * 2.7, 1.9, t * 2.7), .03, 'steel', 5) for s in (-1, 1) for t in (-1, 1)])
P('generator', [bevel(box(1.9, 1.05, .95, 0, .72, 0, 'TINT'), .04, 2), B(-1.05, 1.05, 0, .18, -.5, .5, 'dark')] + [B(-.8 + i * .09, -.75 + i * .09, .4, 1.0, .475, .49, 'dark') for i in range(8)] + [B(.2, .8, .6, 1.05, .475, .49, 'grey'), rod((.6, 1.2, -.2), (.6, 1.6, -.2), .05, 'rust', 8)])
P('ramp', [box(2.0, .10, 5.84, 0, 1.28, 0, 'tread', .4714)] + [(lambda b: (b.data.transform(Matrix.Translation((0, 1.2, 0)) @ Matrix.Rotation(.4714, 4, 'X')), b)[1])(B(s * 1.0 - .06, s * 1.0 + .06, -.18, .14, -2.92, 2.92, 'TINT')) for s in (-1, 1)] + [rod((s * .9, 0, -2.0), (s * .9, 2.1, -2.0), .05, 'TINT', 6) for s in (-1, 1)])
P('boardwall', [B(-1.5 + i * .5 + .004, -1.5 + (i + 1) * .5 - .004, 0, 2.6, -.05, .05, 'woodx') for i in range(6)] + [B(-1.5, 1.5, y, y + .1, -.1, -.05, 'wood') for y in (.3, 1.3, 2.4)], [B(-1.5, 1.5, 0, 2.6, -.06, .06, 'woodx')])
P('blastwall', [loft([(z, [(0, 0), (.55, 0), (.55, .22), (.16, .5), (.13, 3.1), (0, 3.1)]) for z in (-.74, .74)], 'conc', 0)] + [rod((0, 3.05, z), (0, 3.2, z), .03, 'steel', 5) for z in (-.4, .4)])
P('dock', [B(-1.5 + i * .25 + .008, -1.5 + (i + 1) * .25 - .008, .42, .47, -1, 1, 'woodx') for i in range(12)] + [B(-1.5, 1.5, .30, .42, z - .06, z + .06, 'woodd') for z in (-.85, .85)] + [rod((-1.3, -2.4, z), (-1.3, .8, z), .10, 'bark', 8) for z in (-.95, .95)])
P('fountain', [lathe([(0, 2.6), (0, 3.2), (.55, 3.2), (.62, 3.1), (.62, 2.75), (.5, 2.65)], 'conc', 28, 'Y'), tube([(0, 0), (0, 2.7), (.12, 2.7), (.12, 0)], 'tile', 28), tube([(.1, 0), (.1, .6), (1.0, .3), (1.5, .28), (1.6, 1.2), (1.75, 1.25), (1.75, .2), (2.6, .15), (2.7, .6), (2.8, .62), (2.8, 0)], 'conc', 20)])
P('statue', [B(-1.1, 1.1, 0, .5, -1.1, 1.1, 'conc', .04), B(-.8, .8, .5, 2.4, -.8, .8, 'precast', .03), B(-.95, .95, 2.4, 2.6, -.95, .95, 'conc', .03), B(-.4, .4, 1.2, 1.7, .8, .82, 'steel'), tube([(2.6, 0), (2.6, .5), (3.2, .25), (6.4, .10), (6.8, .02), (6.8, 0)], 'steel', 14), ball(.42, (0, 5.2, 0), 'steel', (1, 1, 1), 16)] + [lathe([(-.03, .9), (-.03, 1.0), (.03, 1.0), (.03, .9)], 'steel', 30, 'Z', (0, 5.2, 0)), lathe([(-.03, .7), (-.03, .8), (.03, .8), (.03, .7)], 'steel', 28, 'X', (0, 5.2, 0))])
P('gazebo', [tube([(0, 0), (0, 3.4), (.3, 3.4), (.3, 0)], 'wood', 8), tube([(3.0, 0), (3.0, 3.8), (3.12, 3.8), (4.6, .3), (4.8, 0)], 'tile', 8)] + [rod((x, .3, z), (x, 3.0, z), .09, 'woodl', 8) for x, z in ringp(8, 3.0)] + [f for a, b in list(zip(ringp(8, 3.0), ringp(8, 3.0)[1:] + ringp(8, 3.0)[:1]))[1:] for f in rails([a, b], .3, .9, 'woodl', .3)])
P('playground', [pipe([(-1.6, 0, z), (-1.6, 2.3, z * .3), (1.6, 2.3, z * .3), (1.6, 0, z)], .04, 'red', 8, .1) for z in (-.9, .9)] + [rod((x, 2.3, 0), (x, .5, 0), .008, 'steel', 4) for x in (-1.0, -.55, .55, 1.0)] + [B(a, b, .46, .5, -.12, .12, 'dark') for a, b in ((-1.05, -.5), (.5, 1.05))])
# ================================================================ rocks
def rock(seed, scale, lv, amp=.42, flat=.75):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=lv, radius=1); o = Vector((seed * 7.1, seed * 3.3, seed))
    for v in bm.verts:
        p = v.co.normalized(); d = 1 + amp * mn.noise(p * 1.1 + o) + .22 * abs(mn.noise(p * 2.4 + o * 2)) + .07 * mn.noise(p * 6 + o); c = mn.cell(p * 1.7 + o); d *= .94 + .12 * c; v.co = Vector((p.x * d * scale[0], (p.y * d * flat + flat * .55) * scale[1], p.z * d * scale[2]))
    return link(bm, 'rock')
for i, sc in enumerate(((1.6, 1.3, 1.2), (1.1, 1.7, 1.2), (2.2, 1.0, 1.4))): P(f'boulder_{i}', [rock(i + 1, sc, 4)], [rock(i + 1, sc, 2)], limit=.6, rays=12)
P('cliff', [rock(9, (5, 7, 3.4), 4, .5, .8)], [rock(9, (5, 7, 3.4), 2, .5, .8)], limit=.5, rays=12, reach=2)
P('rubble', [x for i in range(9) for x in [(lambda b, a, r: (b.data.transform(Matrix.Translation((math.cos(a) * r, .02, math.sin(a) * r)) @ Matrix.Rotation(a * 3, 4, 'Y')), b)[1])(rock(20 + i, [(.18 + .1 * (i % 3))] * 3, 2), i * 2.4, .16 * i)]], rays=10)
# ================================================================ furniture
leg4 = lambda w, d, h, r, m: [rod((s * w, 0, t * d), (s * w, h, t * d), r, m, 6) for s in (-1, 1) for t in (-1, 1)]
F = lambda n, near, far=None: out(n, near, far, rays=16, reach=.5)
F('sofa', [bevel(box(2.0, .28, .85, 0, .26, 0, 'TINT'), .05, 2), bevel(box(2.0, .55, .24, 0, .58, -.34, 'TINT'), .07, 3)] + [bevel(box(.22, .45, .85, s * .95, .40, 0, 'TINT'), .06, 3) for s in (-1, 1)] + [bevel(box(.80, .16, .62, s * .42, .47, .10, 'TINT'), .05, 3) for s in (-1, 1)])
F('bed', [B(-.8, .8, .18, .34, -1.05, 1.05, 'woodd', .015), B(-.8, .8, .2, 1.0, -1.1, -1.04, 'woodd', .015), bevel(box(1.5, .24, 2.0, 0, .45, .02, 'cream'), .06, 3), bevel(box(1.56, .10, 1.35, 0, .56, .36, 'TINT'), .04, 3)] + [bevel(box(.6, .13, .38, s * .37, .62, -.76, 'cream'), .05, 3) for s in (-1, 1)] + leg4(.72, .98, .2, .03, 'woodd'))
F('table_small', [B(-.7, .7, .72, .76, -.45, .45, 'wood', .01), B(-.62, .62, .64, .72, -.38, .38, 'woodd')] + leg4(.6, .36, .7, .03, 'woodd'))
F('chair', [B(-.22, .22, .43, .47, -.22, .22, 'wood', .01), box(.42, .12, .02, 0, .84, -.24, 'wood', -.08), box(.42, .08, .02, 0, .66, -.22, 'wood', -.08)] + leg4(.19, .19, .44, .018, 'woodd') + [rod((s * .19, .44, -.2), (s * .19, .92, -.25), .016, 'woodd', 6) for s in (-1, 1)])
F('desk', [B(-.8, .8, .72, .755, -.4, .4, 'woodl', .008), B(-.78, -.38, .05, .72, -.36, .36, 'grey', .01)] + [B(-.76, -.40, .1 + i * .21, .28 + i * .21, .36, .375, 'white') for i in range(3)] + [B(.74, .78, 0, .72, -.36, .36, 'grey'), bevel(box(.55, .34, .03, .1, 1.0, -.12, 'black'), .008, 1), box(.52, .31, .004, .1, 1.0, -.103, 'glass'), box(.2, .22, .03, .1, .87, -.14, 'dark'), box(.44, .02, .14, .1, .765, .18, 'dark')])
def shelf(full):
    o = [B(s * .6 - .02, s * .6 + .02, 0, 1.9, z - .02, z + .02, 'steeld') for s in (-1, 1) for z in (-.2, .2)] + [B(-.62, .62, y, y + .025, -.22, .22, 'steel') for y in (.12, .62, 1.12, 1.62)]; r = random.Random(5)
    for y in (.145, .645, 1.145, 1.645):
        x = -.55
        while x < .4 and full: w, h = r.uniform(.12, .32), r.uniform(.14, .34); o.append(B(x, x + w, y, y + h, -.15, .14, r.choice(['woodl', 'cream', 'grey', 'blue', 'red', 'olive', 'brown']), .006)); x += w + r.uniform(.02, .14)
    return o
F('shelf', shelf(1)); F('cabinet', [bevel(box(1.0, 1.9, .5, 0, .95, 0, 'wood'), .012, 1), B(-.005, .005, .1, 1.82, .25, .256, 'black')] + [B(s * .06 - .01, s * .06 + .01, .85, 1.05, .25, .28, 'steel') for s in (-1, 1)] + [B(min(s * .04, s * .46), max(s * .04, s * .46), y0, y1, .25, .26, 'woodd', .006) for s in (-1, 1) for y0, y1 in ((.14, .85), (.95, 1.78))])
F('locker', [B(-.6 + i * .4 + .004, -.6 + (i + 1) * .4 - .004, .08, 1.85, -.22, .22, 'TINT', .008) for i in range(3)] + [B(-.6 + i * .4 + .12, -.6 + i * .4 + .28, 1.5 + k * .06, 1.52 + k * .06, .222, .226, 'black') for i in range(3) for k in range(4)] + [B(-.6 + i * .4 + .32, -.6 + i * .4 + .345, .9, 1.05, .22, .245, 'steel') for i in range(3)] + [B(-.6, .6, 0, .08, -.2, .2, 'dark')])
F('fridge', [bevel(box(.7, 1.75, .68, 0, .89, 0, 'white'), .03, 2), B(-.35, .35, 1.2, 1.215, .335, .345, 'dark'), B(.26, .29, .7, 1.1, .34, .39, 'steel', .005), B(.26, .29, 1.28, 1.55, .34, .39, 'steel', .005)])
F('counter', [B(-1.0, 1.0, .1, .88, -.28, .28, 'white', .006), B(-1.02, 1.02, .88, .92, -.30, .32, 'concd', .008), B(-1, 1, 0, .1, -.24, .22, 'dark'), B(-.7, -.2, .915, .925, -.18, .18, 'steel'), pipe([(-.45, .92, -.22), (-.45, 1.2, -.22), (-.45, 1.2, -.02), (-.45, 1.12, -.02)], .014, 'chrome', 8, .06)] + [B(-.98 + i * .5, -.52 + i * .5, .14, .84, .28, .295, 'cream', .006) for i in range(4)] + [B(.1, .6, .92, .935, -.22, .22, 'black')])
F('tv', [B(-.7, .7, .0, .45, -.2, .2, 'woodd', .01), bevel(box(1.15, .66, .05, 0, .88, 0, 'black'), .01, 1), box(1.09, .60, .004, 0, .88, .027, 'glass'), box(.3, .1, .16, 0, .5, 0, 'dark')])
F('workbench', [B(-1.1, 1.1, .82, .90, -.38, .38, 'wood', .012), B(-1.05, 1.05, .22, .26, -.34, .34, 'wood'), B(-1.1, 1.1, 1.0, 1.75, -.40, -.37, 'woodd')] + leg4(1.0, .32, .84, .035, 'steeld') + [bevel(box(.42, .24, .24, .6, 1.02, -.05, 'red'), .02, 1), box(.3, .16, .2, -.7, .98, 0, 'dark'), B(-.4, -.1, .9, .94, -.05, .2, 'steel')] + [box(.03, .28, .02, -.8 + i * .2, 1.42, -.355, ('steel', 'red', 'steel', 'yellow')[i % 4], 0, 0, (i % 3 - 1) * .1) for i in range(9)])
F('rug', [B(-1.2, 1.2, .002, .014, -.8, .8, 'TINT'), B(-1.05, 1.05, .014, .017, -.65, .65, 'canvasr')]); F('boxes', [bevel(box(.5, .4, .4, -.2, .2, 0, 'woodl'), .008, 1), bevel(box(.42, .34, .36, .3, .17, .08, 'woodl', 0, .4), .008, 1), bevel(box(.44, .32, .36, -.12, .56, .02, 'woodl', 0, -.2), .008, 1)])
F('plant', [tube([(0, 0), (0, .16), (.34, .22), (.34, 0)], 'brown', 14)] + [quads([[(0, .3, 0), (math.cos(a) * .22 - math.sin(a) * .06, .3 + h * .7, math.sin(a) * .22 + math.cos(a) * .06), (math.cos(a) * .42, .3 + h, math.sin(a) * .42), (math.cos(a) * .22 + math.sin(a) * .06, .3 + h * .7, math.sin(a) * .22 - math.cos(a) * .06)][::d] for a, h in ((i * 2.4, .4 + .35 * (i * 5 % 7) / 7) for i in range(16)) for d in (1, -1)], 'leafd')])
# ================================================================ cars standing about, from the drivable sedan
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'vehicles.py'), encoding='utf8').read().split('def jeep(m):')[0]
for n, l, t in (('paint', 'paint', 1), ('paint2', 'paint', .3), ('plastic', 'matte', .03), ('gun', 'steel', .3), ('amber', 'matte', '#d07a14'), ('seat', 'matte', .04), ('canvas2', 'canvas', .5)):
    if n not in S: ws(n, l, t)
class Grab:
    def __init__(s): s.o = []; s.name = 'sedan'
    def add(s, *a, **k): s.o.append(a); return s
def car(over, rim=True):
    g = Grab(); ns = {'__file__': __file__, '__name__': 'x'}; exec(src.replace('import *', 'import *') , ns); keep = {n: FACT[S[n][0]] for n in over}
    for n, v in over.items(): FACT[S[n][0]] = v
    ns['sedan'](g); w = [lathe([(-.1, .2), (-.1, .30), (-.07, .34), (.07, .34), (.1, .30), (.1, .2), (.02, .19), (.02, 0), (-.02, 0), (-.02, .19)], 'rubber', 18, 'X', (s * .78, .34, z)) for s in (-1, 1) for z in (-1.35, 1.35)] if rim else []
    return g.o + w, keep
try:
    P0 = (LAYER['TINT'], np.ones(3), 0); ob, keep = car({'paint': P0}); out('car', ob, dec=.32, dfar=.16, rays=8, split=2); FACT.update({S[k][0]: v for k, v in keep.items()})
    R = (LAYER['rust'], np.ones(3) * .5, 0); K = (LAYER['matte'], np.ones(3) * .012, 0); ob, keep = car({'paint': R, 'paint2': R, 'glass': K, 'lamp': K, 'red': K, 'amber': K, 'chrome': R, 'seat': K}, False); out('wreck', ob, dec=.32, dfar=.16, rays=8, split=2); FACT.update({S[k][0]: v for k, v in keep.items()})
except Exception as e: import traceback; traceback.print_exc()
write(OUT + '/props.owm')

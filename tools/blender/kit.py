"""Buildings in pieces: 3 m wall bays, 3.2 m a floor, with everything that hangs on them.
  blender -b --factory-startup -P tools/blender/kit.py -- <out folder>
Bay space: x across (-1.5..1.5), y up from the floor, +Z is outside, the outer face at z 0."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from worldlib import *
OUT = os.path.abspath(sys.argv[sys.argv.index('--') + 1]).replace('\\', '/'); H = 3.2; W = 1.5; pi = math.pi
B = lambda x0, x1, y0, y1, z0, z1, m, bv=0: (lambda o: bevel(o, bv, 1) if bv else o)(box(x1 - x0, y1 - y0, z1 - z0, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, m))
q4 = lambda x0, x1, y0, y1, z, m: quads([[(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)]], m)
def both(x0, x1, y0, y1, z, m): return [quads([[(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)]], m), quads([[(x0, y1, z - .012), (x1, y1, z - .012), (x1, y0, z - .012), (x0, y0, z - .012)]], m + 'in' if m == 'glass' else m)]
def sash(x0, x1, y0, y1, nx, ny, m='TINT', z=-.13, glass='glass', f=.055, b=.028, curtain=0, meet=0):
    """Frame, glazing bars and panes."""
    r = [B(x0, x0 + f, y0, y1, z - .03, z + .03, m), B(x1 - f, x1, y0, y1, z - .03, z + .03, m), B(x0 + f, x1 - f, y0, y0 + f, z - .03, z + .03, m), B(x0 + f, x1 - f, y1 - f, y1, z - .03, z + .03, m)]
    for i in range(1, nx): x = x0 + (x1 - x0) * i / nx; r.append(B(x - b / 2, x + b / 2, y0 + f, y1 - f, z - .018, z + .018, m))
    for j in range(1, ny): y = y0 + (y1 - y0) * j / ny; k = f * .8 if meet and j * 2 == ny else b; r.append(B(x0 + f, x1 - f, y - k / 2, y + k / 2, z - .02, z + .02, m))
    if glass: r.append(both(x0 + f, x1 - f, y0 + f, y1 - f, z, glass))
    if curtain: r += [quads([[(x0 + f, y0 + f, z - .06), (x0 + f + (x1 - x0) * .26, y0 + f, z - .06), (x0 + f + (x1 - x0) * .19, y1 - f, z - .06), (x0 + f, y1 - f, z - .06)], [(x1 - f - (x1 - x0) * .22, y0 + f, z - .06), (x1 - f, y0 + f, z - .06), (x1 - f, y1 - f, z - .06), (x1 - f - (x1 - x0) * .16, y1 - f, z - .06)]], 'curtain')]
    return r
def shards(x0, x1, y0, y1, z, seed):
    r = random.Random(seed); T = []
    for k in range(7):
        s = r.choice('lrbt'); a = r.uniform(.05, .85); d = r.uniform(.08, .30); w = r.uniform(.10, .3)
        if s in 'bt': X0 = x0 + (x1 - x0) * a * .8; y = y0 if s == 'b' else y1; e = d if s == 'b' else -d; T.append([(X0, y, z), (X0 + w, y, z), (X0 + w * r.random(), y + e, z)][::1 if s == 'b' else -1])
        else: Y0 = y0 + (y1 - y0) * a * .8; x = x0 if s == 'l' else x1; e = d if s == 'l' else -d; T.append([(x, Y0, z), (x + e, Y0 + w * r.random(), z), (x, Y0 + w, z)][::1 if s == 'l' else -1])
    return quads(T + [[(x, y, w - .01) for x, y, w in t[::-1]] for t in T], 'glassl')
def far(xs, ys, holes, fill, *more): return panel(xs, ys, holes, .14, in_='WALL', back=False) + [q4(xs[i], xs[i + 1], ys[j], ys[j + 1], -.14, fill) for i, j in holes] + list(more)
sill = lambda x0, x1, y, m='TRIM': B(x0 - .10, x1 + .10, y - .09, y, -.16, .085, m, .012)
lintel = lambda x0, x1, y, m='TRIM', h=.20: B(x0 - .13, x1 + .13, y, y + h, -.02, .035, m, .01)

# ---- bays --------------------------------------------------------------------------------
out('blank', panel([-W, W], [0, H], set()), far([-W, W], [0, H], set(), 'glass'))
X = [-W, -.6, .6, W]; Yw = [0, .9, 2.55, H]; hole = {(1, 1)}
for n, kw, gl in (('win', dict(curtain=1, meet=1), 'glass'), ('winopen', dict(meet=1), None)):
    out(n, panel(X, Yw, hole) + sash(-.6, .6, .9, 2.55, 2, 2, glass=gl, **kw) + [sill(-.6, .6, .9), lintel(-.6, .6, 2.55)] + ([shards(-.55, .55, .96, 1.7, -.13, 3)] if not gl else []), far(X, Yw, hole, 'glass', B(-.7, .7, .82, .9, 0, .08, 'TRIM')))
X2 = [-W, -1.05, 1.05, W]
for n, kw, gl in (('wide', dict(curtain=1), 'glass'), ('wideopen', {}, None)):
    out(n, panel(X2, Yw, hole) + sash(-1.05, 1.05, .9, 2.55, 3, 1, glass=gl, **kw) + [B(-1.05, 1.05, 2.02, 2.06, -.15, -.11, 'TINT'), sill(-1.05, 1.05, .9)] + ([shards(-1, 1, .96, 2.0, -.13, 8)] if not gl else []), far(X2, Yw, hole, 'glass', B(-1.15, 1.15, .82, .9, 0, .08, 'TRIM')))
def shutter(s):
    x = s * .93; r = [B(x - .30, x + .30, .92, 2.53, .02, .055, 'TINT')]; return r + [box(.50, .012, .045, x, 1.02 + i * .078, .062, 'TINT', .55) for i in range(19)]
out('shut', panel(X, Yw, hole) + sash(-.6, .6, .9, 2.55, 2, 3, 'white', curtain=1) + [sill(-.6, .6, .9), lintel(-.6, .6, 2.55, h=.12)] + flip(shutter), far(X, Yw, hole, 'glass', *[q4(s * .93 - .3, s * .93 + .3, .92, 2.53, .055, 'TINT') for s in (-1, 1)]))
Yf = [0, .06, 2.4, H]; Xf = [-W, -.62, .62, W]
rail = lambda x0, x1, z0, z1, y0, h, m='dark', step=.115: [rod((x0, y0 + h, z1), (x1, y0 + h, z1), .022, m, 8), rod((x0, y0 + .08, z1), (x1, y0 + .08, z1), .014, m, 6)] + [rod((x0 + (x1 - x0) * i / max(1, round((x1 - x0) / step)), y0 + .08, z1), (x0 + (x1 - x0) * i / max(1, round((x1 - x0) / step)), y0 + h, z1), .008, m, 4) for i in range(round((x1 - x0) / step) + 1)]
out('french', panel(Xf, Yf, hole) + sash(-.62, .62, .06, 2.4, 2, 4, curtain=1) + [lintel(-.62, .62, 2.4)] + rail(-.72, .72, 0, .16, .10, .95) + [rod((s * .72, 1.05, 0), (s * .72, 1.05, .16), .018, 'dark', 6) for s in (-1, 1)], far(Xf, Yf, hole, 'glass', q4(-.72, .72, .1, 1.05, .16, 'dark')))
def balcony(solid):
    slab = [B(-1.42, 1.42, -.16, 0, 0, 1.15, 'conc', .015)]; side = lambda s: [rod((s * 1.38, 1.02, 0), (s * 1.38, 1.02, 1.1), .022, 'dark', 8)] + [rod((s * 1.38, .02, .1 + i * .125), (s * 1.38, 1.02, .1 + i * .125), .008, 'dark', 4) for i in range(8)]
    return slab + ([B(-1.42, 1.42, .06, 1.02, 1.08, 1.13, 'TINT', .008)] + flip(lambda s: B(min(s * 1.42, s * 1.37), max(s * 1.42, s * 1.37), .06, 1.02, .02, 1.08, 'TINT')) + [rod((-1.4, 1.06, 1.1), (1.4, 1.06, 1.1), .025, 'steel', 8)] if solid else rail(-1.38, 1.38, 0, 1.1, 0, 1.02) + flip(side))
bfar_ = lambda: B(-1.42, 1.42, -.16, 0, 0, 1.15, 'conc')
door_in = lambda x0, x1, y1, m='TINT', a=1.75: [box(x1 - x0 - .06, y1 - .06, .045, x0 + math.cos(a) * (x1 - x0) / 2, y1 / 2, -.12 - math.sin(a) * (x1 - x0) / 2, m, 0, a)]
Xb = [-W, -.95, 0, .95, W]; Yb = [0, .9, 2.4, H]; hb = {(1, 0), (1, 1), (2, 1)}
out('balcony', panel(Xb, Yb, hb) + sash(0, .95, .9, 2.4, 2, 1, curtain=1) + sash(-.95, 0, .02, 2.4, 1, 2) + [sill(0, .95, .9), lintel(-.95, .95, 2.4)] + balcony(0), far(Xb, Yb, hb, 'glass', bfar_(), q4(-1.38, 1.38, 0, 1.02, 1.1, 'dark')))
out('balcony2', panel(Xb, Yb, hb) + sash(0, .95, .9, 2.4, 2, 1, curtain=1) + sash(-.95, 0, .02, 2.4, 1, 2) + [sill(0, .95, .9)] + balcony(1), far(Xb, Yb, hb, 'glass', bfar_(), B(-1.42, 1.42, 0, 1.02, 1.08, 1.13, 'TINT')))
Xs = [-W, -1.35, 1.35, W]; Ys = [0, 1.7, 2.75, H]
out('strip', panel(Xs, Ys, hole) + sash(-1.35, 1.35, 1.7, 2.75, 6, 3, 'steeld') + [sill(-1.35, 1.35, 1.7, 'conc')], far(Xs, Ys, hole, 'glass'))
Yc = [0, .55, 2.95, H]; Xc = [-W, W]
out('curtain', panel(Xc, Yc, {(0, 1)}, out_='TINT') + sash(-W, W, .55, 2.95, 3, 1, 'steeld', z=-.05, f=.05, b=.05) + [B(-W, W, .50, .56, -.02, .05, 'steeld'), B(-W, W, 2.94, 3.0, -.02, .05, 'steeld')] + [B(x - .03, x + .03, 0, H, 0, .10, 'steel') for x in (-W, )], far(Xc, Yc, {(0, 1)}, 'glass'))
# doors: the leaf stands open so people can walk in
Xd = [-W, -.55, .55, W]; Yd = [0, 2.2, H]; hd = {(1, 0)}
step_ = lambda: B(-.75, .75, -.02, .02, -.24, .45, 'conc', .01)
case = lambda a, b, h: [B(a - .09, a, 0, h + .09, -.05, .03, 'TRIM', .006), B(b, b + .09, 0, h + .09, -.05, .03, 'TRIM', .006), B(a, b, h, h + .09, -.05, .03, 'TRIM', .006)]
out('door', panel(Xd, Yd, hd) + case(-.55, .55, 2.2) + door_in(-.55, .55, 2.2) + [step_(), B(-.85, .85, 2.42, 2.50, -.02, .75, 'conc', .012), box(.10, .16, .08, .72, 2.1, .05, 'lamp'), box(.16, .03, .12, .72, 2.2, .06, 'dark')], far(Xd, Yd, hd, 'black', B(-.85, .85, 2.42, 2.5, 0, .75, 'conc')))
out('shutdoor', panel(Xd, Yd, hd) + case(-.55, .55, 2.2) + [B(-.55, .55, 0, 2.2, -.12, -.07, 'TINT'), B(-.42, .42, .25, .95, -.075, -.055, 'TINT', .012), B(-.42, .42, 1.15, 2.0, -.075, -.055, 'TINT', .012), ball(.03, (.45, 1.05, -.03), 'chrome', seg=8), step_()], far(Xd, Yd, hd, 'TINT'))
Xg = [-W, -1.25, 1.25, W]; Yg = [0, 2.7, H]; coil = lambda y0: [B(-1.25, 1.25, y0 + i * .1, y0 + i * .1 + .088, -.16, -.12, 'TINT') for i in range(int((2.7 - y0) / .1))] + [B(-1.25, 1.25, y0 - .06, y0, -.18, -.10, 'steeld')]
trk_ = lambda: [B(s * 1.25 - .05, s * 1.25 + .05, 0, 2.7, -.2, -.06, 'steeld') for s in (-1, 1)] + [B(-1.4, 1.4, 2.7, 3.02, 0, .30, 'steeld', .01)]
out('garage', panel(Xg, Yg, hd) + coil(.06) + trk_(), far(Xg, Yg, hd, 'TINT')); out('garageopen', panel(Xg, Yg, hd) + coil(2.1) + trk_(), far(Xg, Yg, hd, 'black'))
# shopfront: glazed bay with a stall riser and a fascia for the sign
Yp = [0, .5, 2.45, H]; Xp = [-W, -1.36, 1.36, W]
sign_ = lambda: [B(-W, W, 2.55, 3.08, 0, .10, 'TINT', .01), B(-W, W, 3.08, 3.14, 0, .16, 'TRIM', .01), B(-W, W, 2.49, 2.55, 0, .13, 'TRIM')]
out('shop', panel(Xp, Yp, hole) + sash(-1.36, 1.36, .5, 2.45, 3, 1, 'TINT', f=.07, b=.05) + [B(-1.36, 1.36, .08, .44, 0, .025, 'TINT', .01)] + sign_(), far(Xp, Yp, hole, 'glass', B(-W, W, 2.49, 3.14, 0, .12, 'TINT')))
out('shopopen', panel(Xp, Yp, hole) + sash(-1.36, 1.36, .5, 2.45, 3, 1, 'TINT', glass=None, f=.07, b=.05) + [shards(-1.3, 1.3, .56, 1.5, -.13, 5), B(-1.36, 1.36, .08, .44, 0, .025, 'TINT', .01)] + sign_(), far(Xp, Yp, hole, 'black', B(-W, W, 2.49, 3.14, 0, .12, 'TINT')))
Xq = [-W, -.85, .85, W]; Yq = [0, 2.45, H]
out('shopdoor', panel(Xq, Yq, hd) + case(-.85, .85, 2.36) + sign_() + [B(-W, W, -.02, .02, -.24, .35, 'conc')] + [box(.8, 2.3, .04, s * (.85 - .06), 1.17, -.5, 'TINT', 0, s * 1.5) for s in (-1, 1)], far(Xq, Yq, hd, 'black', B(-W, W, 2.49, 3.14, 0, .12, 'TINT')))
# a wall blown open: ragged edge, brick core showing, rebar left hanging
from mathutils import noise as mn
def ragged(seed, w, h, cx, cy, n=26):
    p = [(cx + math.cos(a) * w * (.82 + .36 * mn.noise(Vector((math.cos(a) * 1.7 + seed, math.sin(a) * 1.7, 0))) + .10 * ((i * 7) % 3 - 1)), max(-.4, cy + math.sin(a) * h * (.85 + .4 * mn.noise(Vector((math.cos(a) * 1.5, math.sin(a) * 1.5 + seed, 3))) + .08 * ((i * 5) % 3 - 1)))) for i, a in enumerate(k * math.tau / n for k in range(n))]
    bm = bmesh.new(); a = [bm.verts.new((x, y, -.6)) for x, y in p]; b = [bm.verts.new((x, y, .4)) for x, y in p]; bm.faces.new(a); bm.faces.new(b[::-1]); [bm.faces.new((a[i], b[i], b[(i + 1) % n], a[(i + 1) % n])) for i in range(n)]; return link(bm, 'brick')
def breach(seed):
    w = [B(-W, W, 0, H, -.035, 0, 'WALL'), B(-W, W, 0, H, -.21, -.035, 'brick'), B(-W, W, 0, H, -.24, -.21, 'INNER')]; o = [cut(w[0], ragged(seed, 1.18, 1.32, .05, 1.25)), cut(w[1], ragged(seed + 9, 1.05, 1.20, .05, 1.2)), cut(w[2], ragged(seed + 4, 1.14, 1.28, .05, 1.22))]; r = random.Random(seed)
    return o + [pipe([(x, y, -.12), (x + r.uniform(-.05, .05), y - .3, -.10), (x + r.uniform(-.2, .2), y - r.uniform(.4, .7), r.uniform(-.1, .25))], .009, 'rust', 4, .1) for x, y in ((-.5, 2.45), (-.1, 2.55), (.35, 2.5), (.7, 2.35))]
out('breach', breach(2), [cut(B(-W, W, 0, H, -.14, 0, 'WALL'), ragged(2, 1.1, 1.25, .05, 1.2, 9))])
# inside: partition with a doorway, and plain
out('inner', panel([-W, W], [0, H - .02], set(), .12, 'INNER')); out('innerdoor', panel(Xd, [0, 2.15, H - .02], hd, .12, 'INNER') + [B(-.62, -.55, 0, 2.22, -.14, .02, 'wood'), B(.55, .62, 0, 2.22, -.14, .02, 'wood'), B(-.62, .62, 2.15, 2.22, -.14, .02, 'wood')])

# ---- trim, 3 m lengths ---------------------------------------------------------------------
prof = lambda pts, m: quads([[(-W, a[1], a[0]), (W, a[1], a[0]), (W, b[1], b[0]), (-W, b[1], b[0])] for a, b in zip(pts, pts[1:])], m)
out('cornice', [prof([(0, 0), (.06, .02), (.06, .10), (.14, .16), (.14, .22), (.30, .32), (.30, .42), (0, .46)], 'TRIM')] + [B(-W + .125 + i * .25, -W + .245 + i * .25, .20, .31, .0, .24, 'TRIM') for i in range(12)], [prof([(0, 0), (.14, .16), (.30, .32), (.30, .42), (0, .46)], 'TRIM')])
out('band', [prof([(0, 0), (.05, .02), (.07, .08), (.05, .16), (0, .18)], 'TRIM')], [prof([(0, 0), (.06, .04), (.06, .15), (0, .18)], 'TRIM')])
out('plinth', [prof([(.07, -.4), (.07, .50), (0, .56)], 'conc')])
out('parapet', panel([-W, W], [0, .95], set(), .2, in_='roof') + [B(-W, W, .95, 1.04, -.25, .06, 'conc', .012)], panel([-W, W], [0, .95], set(), .2, in_='roof') + [quads([[(-W, 1.0, .05), (W, 1.0, .05), (W, 1.0, -.25), (-W, 1.0, -.25)]], 'conc')])
out('quoin', [B(-.02, .40 if i % 2 else .28, i * .32 + .008, i * .32 + .312, -.02, .03, 'TRIM', 0) for i in range(10)] + [B(-.03, .0, i * .32 + .008, i * .32 + .312, -.28 if i % 2 else -.40, .03, 'TRIM', 0) for i in range(10)], [B(-.03, .34, 0, H, -.34, .03, 'TRIM')])
out('pier', [B(-.17, .17, 0, H, -.05, .10, 'TRIM', .01)], [B(-.17, .17, 0, H, 0, .10, 'TRIM')])
# ---- things on walls ------------------------------------------------------------------------
out('ac', [bevel(box(.82, .56, .30, 0, .28, .22, 'white'), .02, 2), lathe([(.372, .20), (.372, .235), (.385, .235), (.385, .20)], 'grey', 20, 'Z', (-.12, .28, 0)), lathe([(.37, 0), (.37, .2), (.374, .2), (.374, 0)], 'black', 20, 'Z', (-.12, .28, 0))] + [rod((-.12 - .2, .28 - .2 + i * .08, .384), (-.12 + .2, .28 - .2 + i * .08, .384), .005, 'grey', 4) for i in range(6)] + flip(lambda s: B(s * .3 - .02, s * .3 + .02, -.05, 0, 0, .42, 'steeld')) + [pipe([(.35, .1, .15), (.52, .1, .12), (.52, -.5, .04), (.52, -1.1, .03)], .02, 'cream', 6)], [box(.82, .56, .30, 0, .28, .22, 'white')])
out('drain', [rod((0, 0, .09), (0, H, .09), .05, 'TINT', 8)] + [lathe([(-.03, .05), (-.03, .068), (.03, .068), (.03, .05)], 'TINT', 8, 'Y', (0, y, .09)) for y in (.3, 1.9)], [rod((0, 0, .09), (0, H, .09), .05, 'TINT', 4)])
out('conduit', [pipe([(0, 0, .03), (0, 2.1, .03), (.5, 2.5, .03), (.5, H, .03)], .016, 'steeld', 5), box(.34, .46, .16, 0, 1.5, .09, 'grey'), box(.12, .10, .01, 0, 1.55, .175, 'yellow')], [box(.34, .46, .16, 0, 1.5, .09, 'grey')])
aw = lambda m: quads([[(-1.45 + i * .29, 0, 0), (-1.45 + i * .29, -.55, 1.15), (-1.16 + i * .29, -.55, 1.15), (-1.16 + i * .29, 0, 0)] for i in range(m[1], 10, 2)] + [[(-1.45 + i * .29, -.55, 1.15), (-1.45 + i * .29, -.80, 1.17), (-1.16 + i * .29, -.80, 1.17), (-1.16 + i * .29, -.55, 1.15)] for i in range(m[1], 10, 2)] + [[(-1.45 + i * .29, -.02, 0), (-1.16 + i * .29, -.02, 0), (-1.16 + i * .29, -.57, 1.14), (-1.45 + i * .29, -.57, 1.14)] for i in range(m[1], 10, 2)], m[0])
out('awning', [aw(('TINT', 0)), aw(('canvas', 1))] + flip(lambda s: rod((s * 1.42, -.6, 0), (s * 1.42, -.56, 1.12), .014, 'steeld', 5)), [aw(('TINT', 0)), aw(('canvas', 1))])
out('signv', [bevel(box(.10, 1.5, .62, 0, 0, .52, 'TINT'), .012, 1), B(-.03, .03, .6, .64, 0, .3, 'dark'), B(-.03, .03, -.64, -.6, 0, .3, 'dark'), box(.108, 1.3, .44, 0, 0, .52, 'cream')], [box(.10, 1.5, .62, 0, 0, .52, 'TINT')])
fe = [B(-1.4, 1.4, -.03, .02, .02, 1.1, 'tread')] + rail(-1.4, 1.4, 0, 1.1, 0, 1.0, 'dark', .23) + flip(lambda s: [rod((s * 1.4, 1.0, 0), (s * 1.4, 1.0, 1.1), .02, 'dark', 6), rod((s * 1.4, 0, 1.08), (s * 1.4, 1.0, 1.08), .02, 'dark', 6), rod((s * 1.3, -.7, 0), (s * 1.3, 0, .9), .02, 'dark', 6)])
lad = [rod((-1.15, 0, .62), (1.05, H, .62), .022, 'dark', 6), rod((-1.15, 0, 1.0), (1.05, H, 1.0), .022, 'dark', 6)] + [box(.20, .02, .38, -1.15 + 2.2 * (i + .5) / 12, H * (i + .5) / 12, .81, 'tread') for i in range(12)]
out('escape', fe + lad, [B(-1.4, 1.4, -.03, .02, .02, 1.1, 'dark'), B(-1.4, 1.4, .95, 1.0, 1.06, 1.1, 'dark')])
# ---- roof ------------------------------------------------------------------------------------
out('hut', panel([-1.5, .3, 1.2, 1.5], [0, 2.15, 2.6], {(1, 0)}, .15, z=1.5) + [quads([[(-1.5, 0, -1.5), (-1.5, 0, 1.5), (-1.5, 2.6, 1.5), (-1.5, 2.6, -1.5)], [(1.5, 0, 1.5), (1.5, 0, -1.5), (1.5, 2.6, -1.5), (1.5, 2.6, 1.5)], [(1.5, 0, -1.5), (-1.5, 0, -1.5), (-1.5, 2.6, -1.5), (1.5, 2.6, -1.5)]], 'WALL'), quads([[(-1.35, 0, 1.35), (-1.35, 0, -1.35), (-1.35, 2.6, -1.35), (-1.35, 2.6, 1.35)], [(1.35, 0, -1.35), (1.35, 0, 1.35), (1.35, 2.6, 1.35), (1.35, 2.6, -1.35)], [(-1.35, 0, -1.35), (1.35, 0, -1.35), (1.35, 2.6, -1.35), (-1.35, 2.6, -1.35)]], 'INNER'), B(-1.65, 1.65, 2.6, 2.74, -1.65, 1.8, 'conc', .02), box(.86, 2.05, .04, 1.16, 1.03, 1.9, 'TINT', 0, -1.35)], [B(-1.5, 1.5, 0, 2.6, -1.5, 1.5, 'WALL'), B(-1.65, 1.65, 2.6, 2.74, -1.65, 1.8, 'conc'), q4(.3, 1.2, 0, 2.15, 1.51, 'black')], reach=1.6)
out('tank', [lathe([(.9, 0), (.9, .86), (.94, .9), (1.2, .92), (2.2, .92), (2.24, .9), (2.55, .30), (2.62, .28), (2.62, 0)], 'TINT', 24, 'Y')] + [rod((.62 * a, 0, .62 * b), (.62 * a, .92, .62 * b), .045, 'steeld', 6) for a in (-1, 1) for b in (-1, 1)] + [rod((.62, .2, .62), (-.62, .8, .62), .02, 'steeld', 5), rod((-.62, .2, -.62), (.62, .8, -.62), .02, 'steeld', 5), pipe([(.5, 1.0, .5), (.5, .1, .5), (1.6, .1, .5)], .03, 'steel', 6)] + [lathe([(y, .92), (y, .945), (y + .05, .945), (y + .05, .92)], 'TINT', 24, 'Y') for y in (1.5, 1.9)], [rod((0, .9, 0), (0, 2.3, 0), .92, 'TINT', 10), rod((0, 0, 0), (0, .9, 0), .5, 'dark', 4)])
vent = [bevel(box(1.6, 1.0, 1.1, 0, .62, 0, 'steel'), .02, 1), B(-.8, .8, 0, .12, -.55, .55, 'conc'), lathe([(1.12, .30), (1.12, .38), (1.24, .38), (1.24, .33), (1.14, .32), (1.14, 0), (1.12, 0)], 'grey', 20, 'Y', (-.35, 0, 0)), lathe([(1.12, .30), (1.12, .38), (1.24, .38), (1.24, .33), (1.14, .32), (1.14, 0), (1.12, 0)], 'grey', 20, 'Y', (.42, 0, 0))] + [B(-.76, .76, .3 + i * .1, .34 + i * .1, .55, .58, 'grey') for i in range(7)] + [box(.6, .015, .06, x, 1.19, 0, 'dark', 0, a) for x in (-.35, .42) for a in (.3, 1.35, 2.4)]
out('hvac', vent, [box(1.6, 1.12, 1.1, 0, .56, 0, 'steel')])
out('duct', [bevel(box(.55, .5, 3.0, 0, .55, 0, 'steel'), .01, 1)] + [B(-.30, .30, .28, .82, z - .025, z + .025, 'steel') for z in (-1.45, -.5, .5, 1.45)] + [B(-.25, .25, 0, .3, z - .04, z + .04, 'steeld') for z in (-1, 1)], [box(.55, .5, 3.0, 0, .55, 0, 'steel')])
out('vent', [rod((0, 0, 0), (0, .7, 0), .11, 'steel', 12), lathe([(.62, .11), (.62, .22), (.70, .22), (.86, .04), (.86, 0), (.7, 0)], 'steel', 14, 'Y')], [rod((0, 0, 0), (0, .8, 0), .14, 'steel', 5)])
out('antenna', [rod((0, 0, 0), (0, 4.6, 0), .03, 'steeld', 6)] + [rod((-w, y, 0), (w, y, 0), .010, 'steel', 4) for y, w in ((3.2, .55), (3.5, .5), (3.8, .42), (4.1, .34), (4.4, .26))] + [rod((0, 2.6, 0), (a, 0, b), .006, 'steeld', 3) for a, b in ((1.2, .7), (-1.2, .7), (0, -1.4))], [rod((0, 0, 0), (0, 4.6, 0), .035, 'steeld', 3)])
out('dish', [lathe([(0, 0), (.02, .16), (.08, .32), (.16, .44), (.17, .44), (.10, .32), (.04, .16), (.02, 0)], 'white', 20, 'Z', (0, .75, 0)), rod((0, 0, -.1), (0, .75, -.05), .03, 'steeld', 6), rod((0, .75, .02), (0, .80, .45), .012, 'steeld', 5), box(.07, .07, .1, 0, .8, .47, 'grey')], [rod((0, .75, 0), (0, .75, .1), .42, 'white', 8)])
out('chimney', [B(-.35, .35, 0, 1.5, -.35, .35, 'brick'), B(-.42, .42, 1.5, 1.62, -.42, .42, 'conc', .015)] + [lathe([(1.6, .09), (1.6, .13), (2.0, .11), (2.0, .08)], 'brown', 10, 'Y', (x, 0, 0)) for x in (-.16, .16)], [B(-.35, .35, 0, 1.6, -.35, .35, 'brick')])
out('skylight', [B(-1.1, 1.1, 0, .3, -.8, .8, 'conc'), quads([[(-1.1, .3, .8), (1.1, .3, .8), (1.1, .75, 0), (-1.1, .75, 0)], [(1.1, .3, -.8), (-1.1, .3, -.8), (-1.1, .75, 0), (1.1, .75, 0)]], 'glass'), quads([[(-1.1, .3, -.8), (-1.1, .3, .8), (-1.1, .75, 0)], [(1.1, .3, .8), (1.1, .3, -.8), (1.1, .75, 0)]], 'steeld')] + [rod((x, .31, s * .8), (x, .76, 0), .025, 'steeld', 4) for x in (-1.1, -.37, .37, 1.1) for s in (-1, 1)])
# ---- stairs: 16 steps up 3.2 m, 1.2 wide, climbing toward -Z over 4.2 m -------------------------
st = [B(-.6, .6, 0 if i < 1 else (i - 1.6) * .2, (i + 1) * .2, -(i + 1) * .2625, -i * .2625, 'conc') for i in range(16)]
rl = lambda s: [rod((s * .57, .9, -.1), (s * .57, 4.1, -4.2), .022, 'dark', 6)] + [rod((s * .57, i * .2 + .2, -i * .2625 - .13), (s * .57, i * .2 + 1.02, -i * .2625 - .13), .010, 'dark', 4) for i in range(0, 16, 2)]
out('stair', st + flip(rl), [quads([[(-.6, 0, 0), (.6, 0, 0), (.6, 3.2, -4.2), (-.6, 3.2, -4.2)]], 'conc')])
out('railing', rail(-W, W, 0, 0, 0, 1.0, 'dark', .14) + [rod((-W, 0, 0), (-W, 1.0, 0), .025, 'dark', 6)], [q4(-W, W, .93, 1.0, 0, 'dark')])
write(OUT + '/kit.owm')

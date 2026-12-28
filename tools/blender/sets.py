"""Set pieces of single maps: the refinery tower, the city gate, market stalls, scaffolds, washing lines.
  blender -b --factory-startup -P tools/blender/sets.py -- <out folder> [preview.png]
Same conventions as props.py."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from worldlib import *
OUT = os.path.abspath(sys.argv[sys.argv.index('--') + 1]).replace('\\', '/'); rng = random.Random(6)
cloth = lambda P, m, t=.012: quads([P, [(x, y - t, z) for x, y, z in P][::-1]], m)

# ---- refinery tower: two decks round a tank, a roof, pipework (ramps are separate) ----
def deck(w, y, sides):
    h = w / 2; o = [B(-h, h, y - .12, y + .12, -h, h, 'tread')] + [B(-h, h, y - .34, y - .12, s * (h - .1) - .1, s * (h - .1) + .1, 'TINT') for s in (-1, 1)] + [B(s * (h - .1) - .1, s * (h - .1) + .1, y - .34, y - .12, -h, h, 'TINT') for s in (-1, 1)]
    for a, b in sides: o += rails([a, b], y + .12, 1.0)
    return o
def rust(d):
    L = 4.0; o = [B(sx * L - .22, sx * L + .22, 0, 6.1, sz * L - .22, sz * L + .22, 'TINT', .02 if d else 0) for sx in (-1, 1) for sz in (-1, 1)] + [B(sx * 2.8 - .16, sx * 2.8 + .16, 6.1, 8.7, sz * 2.8 - .16, sz * 2.8 + .16, 'TINT') for sx in (-1, 1) for sz in (-1, 1)]
    h = 4.6; k = 3.2
    o += deck(9.2, 3.1, [((-h, -h), (h, -h)), ((-h, -h), (-h, 1.4)), ((h, -h), (h, h)), ((-h, h), (-1.6, h)), ((1.6, h), (h, h))]) if d else [B(-4.6, 4.6, 2.76, 3.22, -4.6, 4.6, 'tread')]
    o += deck(6.4, 6.2, [((-k, -k), (k, -k)), ((-k, -k), (-k, k)), ((k, -k), (k, .6)), ((-k, k), (k, k))]) if d else [B(-3.2, 3.2, 5.86, 6.32, -3.2, 3.2, 'tread')]
    o += [quads([[(-3.4, 8.7, 3.4), (3.4, 8.7, 3.4), (3.4, 9.5, 0), (-3.4, 9.5, 0)], [(3.4, 8.7, -3.4), (-3.4, 8.7, -3.4), (-3.4, 9.5, 0), (3.4, 9.5, 0)], [(-3.4, 8.68, 3.4), (-3.4, 9.48, 0), (3.4, 9.48, 0), (3.4, 8.68, 3.4)], [(3.4, 8.68, -3.4), (3.4, 9.48, 0), (-3.4, 9.48, 0), (-3.4, 8.68, -3.4)]], 'corr')]
    o += [tube([(0, 0), (0, 1.86), (2.7, 1.86), (2.8, 0)], 'rust', 28 if d else 10)]
    if d:
        o += [rod((-L, .6, s * L), (L, 2.7, s * L), .06, 'TINT', 6) for s in (-1, 1)] + [rod((L, .6, s * L), (-L, 2.7, s * L), .06, 'TINT', 6) for s in (-1, )] + [rod((s * L, 3.4, -L), (s * L, 5.8, L), .05, 'TINT', 6) for s in (-1, 1)]
        o += [pipe([(-1.2, .4, 1.6), (-1.2, .4, 5.2), (-1.2, 5.6, 5.2), (-1.2, 5.6, 2)], .16, 'steel', 12, .5), pipe([(-.7, .4, 1.6), (-.7, .4, 5.0), (-.7, 8.2, 5.0), (-.7, 8.2, 2.6)], .10, 'yellow', 10, .4), pipe([(3.4, 3.2, -4.4), (3.4, 6.4, -4.4), (2.4, 6.4, -2.6)], .13, 'rust', 10, .4), lathe([(0, .02), (0, .3), (.08, .3), (.08, .02)], 'red', 16, 'Z', (-1.2, 1.4, 5.36))]
        o += ladder(3.6, 3.32, 3.2, 7.2, 1, False) + [B(-2.9, -1.4, 6.32, 7.1, -2.9, -2.2, 'grey', .02), B(-2.7, -1.6, 7.1, 7.14, -2.8, -2.3, 'black'), rod((2.6, 9.0, -2.6), (2.6, 13, -2.6), .05, 'red', 6), B(1.6, 2.7, 3.22, 4.4, -4.2, -3.4, 'olive', .03), box(1.4, .07, .24, 0, 8.6, 0, 'lamp')] + [B(-4.3 + i * .62, -3.8 + i * .62, 3.22, 3.6, 3.7, 4.2, 'wood', .01) for i in range(2)]
    return o
out('rusttower', rust(1), rust(0), rays=12, reach=1.2)

# ---- the old gate that closes the market street: arch 5.6 x 4.9, tower on the right ----
def gate(d):
    n = 14 if d else 6; r = 2.8; y0 = 2.1; A = [(r * math.cos(pi * i / n), y0 + r * math.sin(pi * i / n)) for i in range(n + 1)]; o = []
    for z, f in ((1.6, 1), (-1.6, -1)):
        q = [[(a[0], a[1], z), (a[0], 6.7, z), (b[0], 6.7, z), (b[0], b[1], z)][::f] for a, b in zip(A, A[1:])]; o.append(quads(q, 'WALL'))
    o.append(quads([[(a[0], a[1], 1.6), (b[0], b[1], 1.6), (b[0], b[1], -1.6), (a[0], a[1], -1.6)] for a, b in zip(A, A[1:])], 'brick'))
    o += [B(-8.6, -2.8, 0, 7.9, -1.6, 1.6, 'WALL'), B(2.8, 6.1, 0, 9.5, -1.6, 2.15, 'WALL'), B(6.1, 9.4, 0, 12.4, -1.6, 3.1, 'WALL'), B(-2.8, 2.8, 6.7, 6.9, -1.7, 1.7, 'TRIM')]
    if d:
        o += [lathe([(-1.72, r), (-1.72, r + .5), (1.72, r + .5), (1.72, r)], 'TRIM', 28, 'Z', (0, y0, 0))] and [quads([[(a[0], a[1], z), (a[0] * 1.17, y0 + (a[1] - y0) * 1.17, z), (b[0] * 1.17, y0 + (b[1] - y0) * 1.17, z), (b[0], b[1], z)][::f] for a, b in zip(A, A[1:])], 'TRIM') for z, f in ((1.68, 1), (-1.68, -1))] + o
        for x0, x1, z1, h in ((-8.6, -2.8, 1.6, 7.9), (2.8, 6.1, 2.15, 9.5), (6.1, 9.4, 3.1, 12.4)):
            o += [B(x0 - .1, x1 + .1, 0, .8, -1.72, z1 + .12, 'TRIM', .03), B(x0 - .12, x1 + .12, h - .5, h - .3, -1.74, z1 + .14, 'TRIM', .02)]
            m = int((x1 - x0) / .9); o += [B(x0 + (i + .2) * (x1 - x0) / m, x0 + (i + .75) * (x1 - x0) / m, h, h + .62, z - .18, z + .18, 'WALL', .02) for i in range(m) for z in (-1.42, z1 - .18)]
        o += [B(-6.6, -5.2, 3.6, 5.6, 1.58, 1.62, 'black'), B(-6.8, -5.0, 3.4, 3.6, 1.6, 1.78, 'TRIM', .02), B(7.2, 8.3, 8.4, 10.4, 3.08, 3.12, 'black'), B(7.0, 8.5, 8.2, 8.4, 3.1, 3.3, 'TRIM', .02), B(7.3, 8.2, 4, 5.4, 3.08, 3.12, 'black'), B(4.0, 5.0, 5.6, 7.4, 2.13, 2.17, 'black'), B(3.8, 5.2, 5.4, 5.6, 2.15, 2.32, 'TRIM', .02)]
        o += [cloth([(-8.0, 6.9, 1.64), (-7.0, 6.9, 1.64), (-7.0, 3.0, 1.66), (-8.0, 3.2, 1.66)], 'canvasr'), cloth([(3.0, 8.6, 2.2), (3.8, 8.6, 2.2), (3.8, 5.2, 2.22), (3.0, 5.0, 2.22)], 'canvasg'), rod((7.75, 12.4, .8), (7.75, 16, .8), .04, 'steel', 6)] + [rod((s * 2.75, .2, 1.3), (s * 2.75, 3.4, 1.3), .05, 'rust', 6) for s in (-1, 1)]
    return o
out('gate', gate(1), gate(0), rays=14, reach=1.5, limit=.8)

# ---- market stall, 2.4 m: canvas roof, counter, crates of goods ----
def stall():
    o = [rod((x, 0, z), (x, h, z), .035, 'wood', 6) for x in (-1.2, 1.2) for z, h in ((-.7, 2.5), (.75, 2.1))] + [B(-1.2, 1.2, .78, .84, -.5, .7, 'wood', .01), B(-1.15, 1.15, .06, .78, .60, .63, 'woodx')] + [B(x - .03, x + .03, 0, .78, z - .03, z + .03, 'woodd') for x in (-1.1, 1.1) for z in (-.4, .6)]
    n = 8
    for i in range(n):
        a, b = -1.35 + 2.7 * i / n, -1.35 + 2.7 * (i + 1) / n; s = lambda x, t: -.10 * math.sin(pi * (x + 1.35) / 2.7) * math.sin(pi * t)
        for t0, t1 in ((0, .5), (.5, 1)): P = lambda x, t: (x, 2.52 - .44 * t + s(x, t), -.8 + 1.9 * t); o.append(cloth([P(a, t1), P(b, t1), P(b, t0), P(a, t0)], 'TINT' if i % 2 else 'canvas'))
        o.append(quads([[(a, 1.86, 1.12), (b, 1.86, 1.12), (b, 2.08, 1.1), (a, 2.08, 1.1)], [(a, 2.08, 1.1), (b, 2.08, 1.1), (b, 1.86, 1.12), (a, 1.86, 1.12)]], 'TINT' if i % 2 else 'canvas'))
    for k, (x, m) in enumerate(((-.8, 'orange'), (-.25, 'green'), (.30, 'red'), (.85, 'yellow'))):
        o += [box(.48, .03, .55, x, .93, .32, 'woodl', .3)] + [box(.48, .10, .02, x, .90 + dz * .02, .32 + dz * .28, 'woodl', .3) for dz in (-1, 1)] + [ball(.055, (x - .17 + .115 * (i % 4), 1.00 - .035 * (i // 4) + .01 * (i % 3), .14 + .115 * (i // 4)), m, (1, .9, 1), 6) for i in range(16)]
    o += [B(-1.0, -.45, 0, .32, -.6, -.2, 'woodl', .01), B(.2, .8, 0, .3, .75, 1.15, 'woodl', .01), ball(.26, (.95, .2, 1.0), 'sack', (1, .8, 1), 10), ball(.24, (-.95, .19, 1.0), 'sack', (1, .8, 1), 10), cloth([(-1.18, 1.9, -.7), (.2, 1.95, -.7), (.2, 1.0, -.68), (-1.18, 1.05, -.68)], 'canvasg')]
    return o
out('stall', stall(), [B(-1.2, 1.2, 0, 1.0, -.5, .7, 'wood'), quads([[(-1.35, 2.08, 1.1), (1.35, 2.08, 1.1), (1.35, 2.52, -.8), (-1.35, 2.52, -.8)], [(1.35, 2.06, 1.1), (-1.35, 2.06, 1.1), (-1.35, 2.5, -.8), (1.35, 2.5, -.8)]], 'TINT')], rays=14)

# ---- watch deck 3.2 x 3.2 at 2.65 m; washing line 5 m along X; rug hung on a wall ----
def scaffold():
    o = [rod((sx * 1.5, 0, sz * 1.5), (sx * 1.5, 3.7, sz * 1.5), .045, 'steel', 8) for sx in (-1, 1) for sz in (-1, 1)] + [B(-1.6 + i * .32, -1.6 + (i + 1) * .32 - .015, 2.6, 2.65, -1.6, 1.6, 'woodx') for i in range(10)] + [rod((-1.5, y, s * 1.5), (1.5, y, s * 1.5), .035, 'steel', 6) for y in (.4, 2.5) for s in (-1, 1)] + [rod((s * 1.5, y, -1.5), (s * 1.5, y, 1.5), .035, 'steel', 6) for y in (.4, 2.5) for s in (-1, 1)]
    return o + [rod((-1.5, .4, s * 1.5), (1.5, 2.5, s * 1.5), .025, 'yellow', 5) for s in (-1, 1)] + rails([(1.5, 1.5), (1.5, -1.5), (-1.5, -1.5)], 2.65, .95) + rails([(-1.5, 1.5), (1.5, 1.5)], 2.65, .95) + [B(-1.5, 1.5, 2.72, 3.5, 1.52, 1.55, 'woodx')]
out('scaffold', scaffold(), [B(-1.6, 1.6, 2.58, 2.65, -1.6, 1.6, 'wood')] + [rod((sx * 1.5, 0, sz * 1.5), (sx * 1.5, 3.6, sz * 1.5), .05, 'steel', 3) for sx in (-1, 1) for sz in (-1, 1)], rays=10)
def wash():
    sag = lambda x: -.05 * (6.25 - x * x) / 6.25 * 3; o = [pipe([(x, sag(x), 0) for x in np.linspace(-2.5, 2.5, 7)], .008, 'dark', 4)]; x = -2.2
    for m, w, h in (('cream', .8, 1.0), ('cloth', .5, .7), ('canvasr', .9, 1.2), ('white', .55, .75), ('canvasb', .7, .95), ('sand', .5, .65)):
        o.append(cloth([(x, sag(x) - h, .03), (x + w, sag(x + w) - h * .96, -.02), (x + w, sag(x + w), 0), (x, sag(x), 0)], m)); x += w + .06
    return o
out('laundry', wash(), rays=6, ground=None)
out('hanging', [cloth([(-.7, 0, .06), (.7, 0, .06), (.7, 2.0, .02), (-.7, 2.0, .02)], 'TINT'), quads([[(-.6, .15, .066), (.6, .15, .066), (.6, 1.85, .03), (-.6, 1.85, .03)]], 'canvas'), quads([[(-.42, .35, .072), (.42, .35, .072), (.42, 1.65, .036), (-.42, 1.65, .036)]], 'TINT'), rod((-.8, 2.02, .03), (.8, 2.02, .03), .02, 'wood', 6)], rays=6)
write(OUT + '/sets.owm')

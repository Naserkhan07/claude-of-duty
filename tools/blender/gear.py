"""Everything a match puts into the world: transport plane, parachute, caches, buy station, safe, pick-ups.
  blender -b --factory-startup -P tools/blender/gear.py -- <out folder>
Same conventions as props.py (metres, Y up, -Z forward)."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from worldlib import *
OUT = os.path.abspath(sys.argv[sys.argv.index('--') + 1]).replace('\\', '/')

# ---- four-engined transport, 28 m long, 34 m span ----
def half(r, y, w=1.0, flat=.0, n=8): return [(r * w * math.sin(pi * i / n) if 0 < i < n else 0, y - (r - flat if i < 2 else r) * math.cos(pi * i / n)) for i in range(n + 1)]
def wing(x0, x1, c0, c1, z0, z1, y0, y1, t0, t1, m):
    """Tapered slab with an aerofoil section from x0 to x1 (chords c, leading edges z)."""
    sec = [(0, 0), (.06, .5), (.3, .9), (.6, .6), (1, .04), (1, -.04), (.6, -.3), (.3, -.42), (.06, -.3)]; bm = bmesh.new()
    R = [[bm.verts.new((x, y + v * t, z + u * c)) for u, v in sec] for x, c, z, y, t in ((x0, c0, z0, y0, t0), (x1, c1, z1, y1, t1))]; n = len(sec)
    for i in range(n): bm.faces.new((R[0][i], R[0][(i + 1) % n], R[1][(i + 1) % n], R[1][i]))
    bm.faces.new(R[0]); bm.faces.new(R[1][::-1]); return link(bm, m)
import hard
link = hard.link
ws('fuse', 'matte', '#6f787d'); ws('fused', 'matte', '#474f54'); hard._names = None
def plane():
    body = loft([(-14.2, half(.25, -.5)), (-13.7, half(.85, -.35)), (-12.6, half(1.45, -.1)), (-11.2, half(1.95, .05)), (-9.4, half(2.22, .1, 1, .2)), (-4, half(2.3, .1, 1, .3)), (3.2, half(2.3, .1, 1, .3)), (6.4, half(2.1, .4)), (10, half(1.5, 1.15)), (13.4, half(.8, 1.9)), (15.2, half(.3, 2.3))], 'fuse', 1)
    o = [body]
    o += [wing(0, s * 17, 4.3, 2.3, -3.6, -2.7, 2.25, 2.6, .55, .26, 'fuse') for s in (-1, 1)] + [wing(0, s * 6.4, 2.9, 1.7, 12.2, 13.0, 2.6, 2.7, .3, .18, 'fuse') for s in (-1, 1)]
    bm = bmesh.new(); pts = [(9.6, 2.0), (12.0, 6.8), (12.6, 7.4), (14.9, 7.5), (15.4, 2.3)]; A = [[bm.verts.new((s * .16, y, z)) for z, y in pts] for s in (-1, 1)]
    bm.faces.new(A[0]); bm.faces.new(A[1][::-1]); [bm.faces.new((A[0][i], A[1][i], A[1][(i + 1) % 5], A[0][(i + 1) % 5])) for i in range(5)]; o.append(link(bm, 'fuse'))
    for s in (-1, 1):
        for x in (4.9, 9.7):
            y = 2.1 + x * .02
            o += [lathe([(-5.9, .02), (-5.8, .22), (-5.4, .42), (-4.6, .58), (-3.2, .62), (-1.4, .5), (-.2, .22), (-.1, .02)], 'fuse', 18, 'Z', (s * x, y - .15, 0)), lathe([(-5.95, .02), (-6.25, .12), (-6.35, .01), (-5.9, .01)], 'dark', 12, 'Z', (s * x, y - .15, 0)), box(.36, .3, 1.1, s * x, y - .72, -4.6, 'dark')]
            o += [box(.24, 1.8, .06, s * x + math.sin(a) * .98, y - .15 + math.cos(a) * .98, -6.0, 'black', 0, .35, -a) for a in (.4 + k * pi / 2 for k in range(4))]
            o += [box(.07, .3, .07, s * x + math.sin(a) * 1.78, y - .15 + math.cos(a) * 1.78, -6.0, 'yellow', 0, 0, -a) for a in (.4 + k * pi / 2 for k in range(4))]
        o += [loft([(-3.4, [(s * 2.0, -1.9), (s * 2.7, -1.8), (s * 2.9, -1.2), (s * 2.0, -.9)]), (-2.2, [(s * 1.9, -2.3), (s * 2.9, -2.1), (s * 3.1, -1.0), (s * 2.0, -.6)]), (2.4, [(s * 1.9, -2.3), (s * 2.9, -2.1), (s * 3.1, -1.0), (s * 2.0, -.6)]), (4.2, [(s * 1.9, -1.8), (s * 2.5, -1.7), (s * 2.6, -1.2), (s * 1.9, -.9)])], 'fuse', 1, False), ball(.55, (s * 13.4, 2.0, -1.8), 'fuse', (.75, .75, 3.4), 14)]
        o += [box(.03, .42, .42, s * 2.27, .9, z, 'glass') for z in (-7.2, -5.4, 2.6, 4.2)] + [box(.04, 1.5, .9, s * 2.29, -.2, 5.0, 'dark')]
        o += [box(.62, .5, .05, s * .36, 1.42, -11.72, 'glass', -.75, s * .1), box(.05, .5, .8, s * 1.12, 1.36, -11.2, 'glass', 0, s * -.45, s * -.35), box(.5, .3, .05, s * .95, .5, -12.75, 'glass', -.2, s * .75)]
        o += [B(s * 16.6 - .3, s * 16.6 + .3, 2.55, 2.75, -2.7, -2.4, 'lampr' if s < 0 else 'lampg')]
    o += [B(-1.5, 1.5, -2.0, -1.94, 5.6, 9.4, 'dark'), box(3.1, .06, 4.2, 0, -.9, 9.2, 'dark', -.36), ball(.5, (0, 2.6, -5), 'white', (1, .5, 1.8), 12), B(-.05, .05, 7.4, 8.0, 14.4, 14.6, 'steel')]
    return o
out('plane', plane(), rays=10, reach=2, ground=None, shade=.6)

# ---- ram-air canopy: nine cells, open noses, lines to the shoulders ----
def chute(d):
    o = []; n = 9; sub = 3 if d else 1; ang = lambda u: (u - .5) * 1.75; R = 5.0; Y = 1.9
    def at(u, v, lift): a = ang(u); r = R + lift; return (math.sin(a) * r * 1.08, math.cos(a) * r + Y - (1 - math.cos(a)) * .3, (v - .42) * 2.9)
    prof = [(0, .12), (.04, .34), (.18, .5), (.45, .42), (.75, .2), (1, .02)]; bot = [(0, .02), (.5, .0), (1, .0)]
    for c in range(n):
        m = ('orange', 'black', 'orange', 'black', 'cream')[min(c, n - 1 - c)]; m = {'orange': 'canvaso', 'black': 'canvask', 'cream': 'canvas'}[m]
        for k in range(sub):
            u0, u1 = (c + k / sub) / n, (c + (k + 1) / sub) / n; b0, b1 = (.2 * math.sin(pi * k / sub), .2 * math.sin(pi * (k + 1) / sub))
            top = [[at(u0, a[0], a[1] + b0), at(u1, a[0], a[1] + b1), at(u1, b[0], b[1] + b1 * (1 - b[0] * .6)), at(u0, b[0], b[1] + b0 * (1 - b[0] * .6))] for a, b in zip(prof, prof[1:])]
            under = [[at(u0, b[0], b[1]), at(u1, b[0], b[1]), at(u1, a[0], a[1]), at(u0, a[0], a[1])] for a, b in zip(bot, bot[1:])]
            o += [quads(top, m), quads(under, m), quads([[at(u0, 0, .02), at(u1, 0, .02), at(u1, .01, .12 + b1), at(u0, .01, .12 + b0)][::-1]], 'black')]
        if d: o.append(quads([[at(c / n, p[0], 0), at(c / n, q[0], 0), at(c / n, q[0], q[1]), at(c / n, p[0], p[1])] for p, q in zip(prof, prof[1:])], m))
    for s in (0, 1):
        o.append(quads([[at(s, p[0], 0), at(s, q[0], 0), at(s, q[0], q[1]), at(s, p[0], p[1])][::1 if s else -1] for p, q in zip(prof, prof[1:])], 'canvaso'))
        o.append(quads([[at(s, .1, 0), at(s, .9, 0), at(s, .9, -.55), at(s, .1, -.75)][::f] for f in (1, -1)], 'canvask'))
    for s in (-1, 1):
        hand = Vector((s * .24, 1.62, .02)); knot = Vector((s * .52, 2.7, .1)); o.append(rod(hand, knot, .018, 'canvask', 4))
        for i in range(n // 2 + 1):
            u = .5 + s * (i / n)
            for v in ((.06, .36, .7) if d else (.4,)): o.append(rod(knot, at(u, v, .02), .007 if d else .012, 'cream', 3))
        o.append(rod((s * .5, 2.2, .3), at(.5 + s * .42, 1, 0), .008, 'yellow', 3))
    return o
ws('canvaso', 'canvas', '#d4682a'); ws('canvask', 'canvas', '#2b3036'); hard._names = None
out('chute', chute(1), chute(0), rays=8, reach=.6, ground=None, shade=.5)

# ---- caches ----
def crate(open_):
    w, h, z = 1.1, .46, .62; o = [bevel(cut(box(w, h, z, 0, h / 2 + .04, 0, 'olive'), box(w - .1, h, z - .1, 0, h / 2 + .1, 0, 'dark')) if open_ else box(w, h, z, 0, h / 2 + .04, 0, 'olive'), .018, 2)]
    o += [B(x - .035, x + .035, .02, h + .05, -z / 2 - .02, z / 2 + .02, 'dark', .008) for x in (-.38, .38)] + [B(x - .1, x + .1, 0, .05, -z / 2, z / 2, 'dark') for x in (-.38, .38)] + [quads([[(-.22, .16, z / 2 + .003), (.22, .16, z / 2 + .003), (.22, .3, z / 2 + .003), (-.22, .3, z / 2 + .003)]], 'yellow')] + [pipe([(s * w / 2, .24, -.14), (s * (w / 2 + .06), .24, -.14), (s * (w / 2 + .06), .24, .14), (s * w / 2, .24, .14)], .012, 'steel', 6, .04) for s in (-1, 1)]
    lid = lambda: [bevel(box(w + .04, .11, z + .04, 0, 0, 0, 'olive'), .02, 2)] + [B(x - .035, x + .035, -.06, .065, -z / 2 - .03, z / 2 + .03, 'dark', .006) for x in (-.38, .38)] + [B(x - .05, x + .05, -.1, .03, z / 2 + .02, z / 2 + .05, 'steel', .006) for x in (-.2, .2)]
    L = lid(); M = (Matrix.Translation((0, .62, -.42)) @ Matrix.Rotation(-1.75, 4, 'X')) if open_ else Matrix.Translation((0, h + .09, 0))
    for q in L: q.data.transform(M)
    if open_: o += [B(-.5, .5, .1, .16, -.24, .24, 'black')] + [box(.3, .1, .2, x, .2, y, 'cream', 0, r) for x, y, r in ((-.28, .05, .3), (.2, -.06, -.2))]
    return o + L
out('crate', crate(0), [B(-.55, .55, 0, .6, -.31, .31, 'olive')], rays=14, limit=.7); out('opened', crate(1), [B(-.55, .55, 0, .5, -.31, .31, 'olive')], rays=14, limit=.7)
def supply():
    o = [bevel(box(1.5, 1.0, 1.1, 0, .62, 0, 'olive'), .03, 2)] + [B(x - .05, x + .05, .1, 1.15, -.58, .58, 'dark', .01) for x in (-.6, 0, .6)] + [B(-.78, .78, y - .04, y + .04, -.59, .59, 'dark', .01) for y in (.3, .9)] + [B(-.7, .7, 0, .12, z - .08, z + .08, 'wood') for z in (-.4, 0, .4)] + [quads([[(-.34, .45, .592), (.34, .45, .592), (.34, .75, .592), (-.34, .75, .592)]], 'yellow')]
    return o + [ball(.09, (.6, 1.22, .4), 'lampr', (1, .6, 1), 10)] + [pipe([(s * .7, 1.14, -.45), (s * .2, 1.5, 0), (s * .7, 1.14, .45)], .015, 'cream', 5, .2) for s in (-1, 1)]
out('supply', supply(), [B(-.75, .75, 0, 1.13, -.55, .55, 'olive')], rays=14)
def safe():
    o = [bevel(box(.74, .9, .66, 0, .5, 0, 'TINT'), .03, 3), bevel(box(.6, .74, .05, 0, .5, .34, 'TINT'), .015, 2)] + [B(x - .06, x + .06, 0, .06, z - .06, z + .06, 'dark') for x in (-.28, .28) for z in (-.24, .24)]
    o += [lathe([(.365, .01), (.365, .1), (.40, .095), (.43, .06), (.43, .01)], 'chrome', 24, 'Z', (.1, .56, 0)), rod((-.16, .56, .36), (-.16, .56, .42), .02, 'chrome', 10), rod((-.16, .44, .42), (-.16, .68, .42), .016, 'chrome', 8)] + [rod((-.31, y - .07, .33), (-.31, y + .07, .33), .025, 'steel', 8) for y in (.24, .76)]
    return o + [box(.16, .12, .1, .1, .78, .41, 'yellow'), rod((.1, .72, .43), (.1, .60, .43), .018, 'steel', 8), B(.06, .14, .8, .82, .455, .465, 'lampr')]
out('safe', safe(), [B(-.37, .37, 0, .95, -.33, .37, 'grey')], rays=14)

# ---- buy station: armoured kiosk with a screen, shelf and mast ----
def station():
    o = [bevel(box(1.5, .95, .8, 0, .52, 0, 'dark'), .03, 2), bevel(box(1.62, .07, .95, 0, 1.03, .04, 'yellow'), .015, 2), box(1.3, .62, .1, 0, 1.44, -.24, 'dark', -.14), box(1.16, .48, .02, 0, 1.45, -.18, 'lampg', -.14), B(-.78, .78, 0, .08, -.44, .44, 'steel', .01)]
    o += [B(x - .3, x + .3, .2, .8, .4, .42, 'olive', .008) for x in (-.36, .36)] + [B(x - .05, x + .05, .48, .54, .42, .45, 'steel', .006) for x in (-.36, .36)] + [B(-.72 + i * .18, -.63 + i * .18, .1, .17, .402, .408, 'yellow') for i in range(8)]
    o += [rod((.62, 1.0, -.3), (.62, 2.7, -.3), .03, 'steel', 8), ball(.09, (.62, 2.74, -.3), 'lampg', (1, .7, 1), 10), lathe([(0, .02), (.02, .26), (.05, .28), (.03, .02)], 'white', 18, 'Z', (.62, 2.2, -.26)), box(.34, .03, .16, -.45, 1.08, .2, 'black', .12), box(.16, .12, .12, .5, 1.12, .2, 'steel')] + [box(.10, .012, .05, -.05 + i * .13, 1.075, .26, 'cream', 0, i * .3) for i in range(3)]
    o += [pipe([(-.7, .3, -.4), (-.95, .3, -.5), (-.95, .04, -.7), (-1.3, .02, -.9)], .03, 'black', 6, .1), bevel(box(.5, .4, .4, -1.2, .22, -.2, 'olive'), .02, 2), B(-1.42, -.98, .3, .34, -.41, .01, 'dark')]
    return o
out('station', station(), [B(-.75, .75, 0, 1.0, -.4, .4, 'dark'), B(-.81, .81, 1.0, 1.06, -.43, .5, 'yellow'), box(1.3, .62, .1, 0, 1.44, -.24, 'lampg', -.14)], rays=16)

# ---- small pick-ups, a little over life size so they read at ten metres ----
out('ammo', [bevel(box(.36, .22, .2, 0, .11, 0, 'olive'), .012, 2), bevel(box(.37, .04, .21, 0, .235, 0, 'olive'), .008, 2), pipe([(-.1, .25, 0), (-.1, .29, 0), (.1, .29, 0), (.1, .25, 0)], .009, 'steel', 6, .03), B(.18, .2, .1, .2, -.04, .04, 'steel', .004), quads([[(-.12, .07, .1015), (.12, .07, .1015), (.12, .14, .1015), (-.12, .14, .1015)]], 'yellow')] + [rod((-.3 + i * .035, .012, .2), (-.3 + i * .035, .012, .28), .01, 'yellow', 6) for i in range(4)], rays=10)
def plate(): return [bevel(plan([(-.13, -.17), (.13, -.17), (.15, -.12), (.15, .08), (.08, .18), (-.08, .18), (-.15, .08), (-.15, -.12)], .02 + .045 * i, .055 + .045 * i, 'blue' if i else 'dark'), .01, 2) for i in range(2)] + [B(-.09, .09, .1, .104, -.03, .03, 'cream')]
out('plate', plate(), rays=10)
out('cash', [q for i, (x, z, r) in enumerate(((-.09, 0, .1), (.09, .03, -.15), (0, 0, .5))) for q in (bevel(box(.17, .05, .08, x, .028 + (.052 if i == 2 else 0), z, 'cashg', 0, r), .004, 1), box(.03, .053, .083, x, .028 + (.052 if i == 2 else 0), z, 'cream', 0, r))] if not ws('cashg', 'paint', '#5f9a5a') and not setattr(hard, '_names', None) else [], rays=10)
out('grenade', [ball(.062, (0, .07, 0), 'olive', (1, 1.15, 1), 14), rod((0, .13, 0), (0, .17, 0), .022, 'steel', 10), box(.014, .1, .03, .035, .13, 0, 'steel', 0, 0, -.35), pipe([(-.03 + .025 * math.cos(a), .165 + .025 * math.sin(a), .02) for a in np.linspace(0, tau, 9)[:-1]], .003, 'steel', 4, .01, True)] + [lathe([(y - .004, .01), (y - .004, r), (y + .004, r), (y + .004, .01)], 'dark', 14, 'Y') for y, r in ((.045, .06), (.07, .0645), (.095, .06))], rays=8)
def uav(): return [bevel(box(.46, .16, .34, 0, .09, 0, 'orange'), .02, 2), B(-.2, .2, .17, .185, -.13, .13, 'dark', .004), box(.24, .01, .16, 0, .19, 0, 'lampg'), rod((.17, .17, -.12), (.17, .5, -.12), .006, 'black', 5), pipe([(-.1, .09, .17), (-.1, .09, .22), (.1, .09, .22), (.1, .09, .17)], .012, 'dark', 6, .03)]
out('uav', uav(), rays=10)
def tablet(): return [bevel(box(.5, .3, .36, 0, .15, 0, 'dark'), .02, 2), B(-.22, .22, .3, .305, -.15, .15, 'steel')] + [box(.44, .025, .3, 0, .4, -.02, 'black', .55), box(.38, .006, .24, 0, .415, -.012, 'contract', .55), box(.05, .2, .03, 0, .35, -.07, 'steel', .2)] + [B(-.24 + i * .1, -.19 + i * .1, .1, .18, .181, .184, 'yellow') for i in range(5)]
ws('contract', 'lamp', '#ffb52e'); hard._names = None
out('contract', tablet(), rays=10)
def tag(): return [q for s, m in ((-1, 'TINT'), (1, 'steel')) for q in (bevel(plan([(s * .02 - .07, -.12), (s * .02 + .07, -.12), (s * .02 + .08, -.05), (s * .02 + .08, .1), (s * .02 + .04, .15), (s * .02 - .04, .15), (s * .02 - .08, .1), (s * .02 - .08, -.05)], .012 * s, .012 * s + .014, m), .005, 1),)] + [pipe([(.0, .0, -.14), (.09, .0, -.24), (0, .0, -.36), (-.09, .0, -.24)], .006, 'chrome', 5, .05, True)]
T = tag(); [q.data.transform(Matrix.Rotation(pi / 2, 4, 'X')) for q in T]
out('tag', T, rays=6, ground=None)
# loot added for battle royale: a first-aid case, a training card in a sleeve, a boxed gun part
ws('kitw', 'paint', '#dfe3dc'); ws('kitg', 'paint', '#2f9a58'); ws('perkp', 'lamp', '#b46bff'); hard._names = None
def medkit(): return [bevel(box(.42, .2, .28, 0, .1, 0, 'kitw'), .025, 3), B(-.215, .215, .095, .11, -.145, .145, 'dark', .003), B(-.075, .075, .2, .206, -.026, .026, 'kitg'), B(-.026, .026, .2, .206, -.075, .075, 'kitg'), B(-.06, .06, .05, .062, .14, .146, 'kitg'), B(-.01, .01, .02, .09, .14, .146, 'kitg'), pipe([(-.07, .1, .14), (-.07, .1, .19), (.07, .1, .19), (.07, .1, .14)], .011, 'dark', 6, .025)] + [B(x - .025, x + .025, .08, .13, .138, .152, 'steel', .003) for x in (-.14, .14)]
out('medkit', medkit(), rays=10)
def perk():
    o = [bevel(box(.24, .035, .34, 0, .2, 0, 'dark', .9), .01, 2), box(.19, .01, .28, 0, .213, .016, 'perkp', .9), bevel(box(.3, .05, .2, 0, .025, 0, 'steel'), .01, 2), rod((0, .04, -.05), (0, .16, -.03), .016, 'steel', 8)]
    return o + [box(.03, .012, .13, x, .222 + y, .026, 'black', .9, 0, r) for x, y, r in ((-.03, 0, .7), (.03, 0, -.7), (-.03, .05, .7), (.03, .05, -.7))]
out('perk', perk(), rays=10)
def part(): return [bevel(cut(box(.5, .12, .26, 0, .06, 0, 'dark'), box(.44, .12, .2, 0, .1, 0, 'black')), .012, 2), B(-.215, .215, .04, .052, -.095, .095, 'cream'), lathe([(-.17, .01), (-.17, .026), (.05, .026), (.055, .018), (.055, .01)], 'steel', 16, 'X', (-.02, .078, -.045)), bevel(box(.13, .05, .05, -.1, .078, .045, 'black'), .006, 1), rod((-.17, .085, .045), (-.03, .085, .045), .019, 'steel', 12), bevel(box(.05, .035, .12, .12, .07, .03, 'black'), .006, 1), box(.5, .02, .26, 0, .2, -.19, 'dark', -1.2)] + [B(x - .03, x + .03, .05, .09, .126, .14, 'steel', .003) for x in (-.15, .15)]
out('part', part(), rays=10)
ws('tan', 'paint', '#8f7f5c'); ws('strap', 'canvas', '#3b4034'); ws('packc', 'canvas', '#5b6446'); ws('can', 'paint', '#1f6fd0'); hard._names = None
def helmet():
    dome = [(.0, .150), (.02, .153), (.06, .150), (.10, .136), (.135, .108), (.158, .070), (.168, .030), (.170, .004)]
    o = [lathe(dome, 'tan', 28, 'Y', (0, .03, 0)), lathe([(.0, .150), (.0, .138), (.05, .134), (.1, .115)], 'black', 24, 'Y', (0, .031, 0)), lathe([(-.008, .146), (-.008, .157), (.012, .157), (.012, .146)], 'dark', 28, 'Y', (0, .032, 0))]
    o += [bevel(box(.05, .055, .02, 0, .13, -.142, 'dark', -.25), .005, 2), bevel(box(.03, .03, .025, 0, .13, -.155, 'steel', -.25), .003, 1)] + [q for s in (-1, 1) for q in (bevel(box(.012, .022, .17, s * .156, .085, .01, 'dark'), .003, 1), bevel(box(.03, .1, .075, s * .15, .03, .03, 'black'), .012, 2), pipe([(s * .145, .03, -.05), (s * .1, -.0, -.1), (0, .012, -.13)], .006, 'strap', 5, .03))]
    return o
out('helmet', helmet(), rays=12)
def pack():
    o = [bevel(box(.34, .46, .2, 0, .25, 0, 'packc'), .045, 3), bevel(box(.27, .2, .08, 0, .17, -.13, 'packc'), .025, 3), bevel(box(.33, .09, .21, 0, .475, -.005, 'packc'), .035, 3), rod((-.2, .06, -.02), (.2, .06, -.02), .055, 'strap', 14)]
    o += [bevel(box(.07, .24, .13, s * .195, .2, 0, 'packc'), .022, 2) for s in (-1, 1)] + [B(x - .012, x + .012, .06, .5, -.108, -.1, 'strap', .002) for x in (-.11, .11)] + [B(x - .017, x + .017, .33, .36, -.118, -.1, 'dark', .003) for x in (-.11, .11)] + [B(-.16, .16, y - .009, y + .009, -.176, -.168, 'strap', .002) for y in (.13, .18, .23)]
    return o + [pipe([(s * .09, .46, .1), (s * .12, .4, .17), (s * .12, .2, .16), (s * .13, .07, .1)], .016, 'strap', 6, .06) for s in (-1, 1)] + [pipe([(-.04, .52, .06), (-.04, .57, .06), (.04, .57, .06), (.04, .52, .06)], .008, 'strap', 5, .02)]
out('pack', pack(), rays=12)
def drink(x, z): return [lathe([(0, .034), (.006, .043), (.17, .043), (.186, .034), (.19, .034), (.19, .030), (.186, .004)], 'can', 20, 'Y', (x, 0, z)), lathe([(.06, .0435), (.06, .0442), (.11, .0442), (.11, .0435)], 'yellow', 20, 'Y', (x, 0, z)), lathe([(.176, .040), (.19, .0345), (.193, .034), (.193, .030), (.187, .004)], 'chrome', 20, 'Y', (x, 0, z)), box(.014, .004, .026, x, .192, z - .008, 'steel')]
out('boost', drink(-.05, 0) + drink(.055, .03), rays=10)
write(OUT + '/gear.owm')

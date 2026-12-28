"""The armoury behind the menus: room, gun wall, workbench, lockers, podium.
  blender -b --factory-startup -P tools/blender/lobby.py -- <out folder>
Same conventions as props.py. The visitor stands at the origin, camera on +Z."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from worldlib import *
OUT = os.path.abspath(sys.argv[sys.argv.index('--') + 1]).replace('\\', '/'); rng = random.Random(3)
for a in (('wallp', 'precast', .34), ('wallq', 'precast', .26), ('flr', 'concrete', .34), ('flr2', 'concrete', .27), ('frame', 'paint', .055), ('frame2', 'paint', .09), ('mesh', 'steel', .22), ('gold', 'paint', '#d19a22'), ('cold', 'lamp', '#cfe6ff'), ('warm', 'lamp', '#ffd9a0'), ('lockr', 'paint', '#39423a'), ('case', 'paint', '#3d4434'), ('mat', 'matte', '#1c2226'), ('benchw', 'planks', .62)): ws(*a)
H = 4.3; W2 = 7.2; Z0 = -4.6

def room():
    o = []
    for i in range(-6, 6):                                                                       # floor slabs with a thin joint
        for j in range(-4, 6): o.append(B(i * 1.2 + .008, (i + 1) * 1.2 - .008, -.12, 0, j * 1.2 + .008, (j + 1) * 1.2 - .008, 'flr' if (i + j) % 2 else 'flr2'))
    o += [B(-7.4, 7.4, -.2, -.02, -5, 7.4, 'black')]
    for i in range(-5, 6):                                                                       # back wall: precast panels between columns
        x = i * 1.44; o += [B(x - .69, x + .69, .32, 2.0, Z0 - .18, Z0, 'wallp', .012), B(x - .69, x + .69, 2.03, H, Z0 - .18, Z0, 'wallq', .012)]
    o += [B(-W2, W2, 0, .30, Z0 - .2, Z0 + .05, 'frame', .01), B(-W2, W2, H - .42, H - .30, Z0 - .1, Z0 + .16, 'frame', .01), B(-W2, W2, H - .296, H - .27, Z0 + .02, Z0 + .13, 'cold')]
    for x in (-5.76, -2.88, 0, 2.88, 5.76): o += [B(x - .11, x + .11, 0, H, Z0 - .02, Z0 + .20, 'frame', .01), B(x - .16, x + .16, 0, .22, Z0 - .02, Z0 + .26, 'frame2', .01), B(x - .115, x + .115, 1.55, 1.75, Z0 + .18, Z0 + .206, 'gold')]
    for s in (-1, 1):                                                                            # side walls and roof beams
        for j in range(8): z = Z0 + .75 + j * 1.44; o += [B(s * W2 + min(0, s * .18), s * W2 + max(0, s * .18), .3, H, z - .69, z + .69, 'wallq' if j % 2 else 'wallp', .012)]
        o += [B(s * W2 - .08, s * W2 + .08, 0, .30, Z0, 7, 'frame'), B(s * (W2 - .06) - .03, s * (W2 - .06) + .03, 2.7, 2.75, Z0 + .5, 5.5, 'warm')]
    for z in (-3.0, -.6, 1.8): o += [B(-W2, W2, H, H + .28, z - .08, z + .08, 'frame'), B(-W2, W2, H - .02, H + .02, z - .16, z + .16, 'frame2')]
    for x in (-3.4, 0, 3.4): o += [B(x - .09, x + .09, H - .30, H - .22, -3.6, 2.4, 'frame2', .01), B(x - .055, x + .055, H - .312, H - .296, -3.5, 2.3, 'cold')] + [rod((x, H - .22, z), (x, H + .1, z), .008, 'steel', 5) for z in (-3, -.6, 1.8)]
    o += [pipe([(-7.0, 3.75, -4.2), (7.0, 3.75, -4.2)], .16, 'steeld', 16, .1)] + [lathe([(-.03, .16), (-.03, .185), (.03, .185), (.03, .16)], 'steel', 16, 'X', (x, 3.75, -4.2)) for x in (-5, -2, 1, 4)]
    o += [pipe([(x, 3.55, -4.42), (x, 3.0, -4.48), (x, .5, -4.48)], .022, 'frame2', 6, .1) for x in (-4.32, -4.24, -4.16)] + [B(-4.42, -4.06, 1.25, 1.75, -4.60, -4.44, 'grey', .01), B(-4.36, -4.12, 1.60, 1.68, -4.445, -4.435, 'lampg')]
    # a painted lane under the visitor's feet
    o += [B(-3.3, 3.3, .0005, .003, z - .03, z + .03, 'gold') for z in (-1.75, 1.75)] + [quads([[(x, .003, 1.55), (x + .14, .003, 1.55), (x + .30, .003, 1.31), (x + .16, .003, 1.31)]], 'gold') for x in np.arange(-3.2, 3, .3)]
    return o
out('armoury', room(), rays=16, reach=1.4, limit=.8)

def gunwall():
    """4.3 m of backlit mesh with pegs at the heights the game hangs its guns on."""
    o = [B(-2.2, 2.2, .62, 2.86, -.10, -.06, 'black'), B(-2.24, 2.24, .52, .62, -.12, .06, 'frame', .008), B(-2.24, 2.24, 2.86, 2.96, -.12, .10, 'frame', .008), B(-2.1, 2.1, 2.845, 2.862, .0, .07, 'cold')]
    for x in (-2.22, -.74, .74, 2.22): o.append(B(x - .03, x + .03, .1, 2.96, -.12, .02, 'frame', .006))
    for i in range(43): x = -2.1 + i * .1; o.append(rod((x, .64, -.045), (x, 2.84, -.045), .0045, 'mesh', 4))
    for i in range(22): y = .70 + i * .1; o.append(rod((-2.18, y, -.052), (2.18, y, -.052), .0045, 'mesh', 4))
    for y in (1.02, 1.62, 2.22):
        for cx in (-1.48, 0, 1.48):
            for dx in (-.20, .16): o += [rod((cx + dx, y + .02, -.05), (cx + dx, y + .02, .075), .007, 'steel', 6), rod((cx + dx, y + .02, .075), (cx + dx, y + .05, .08), .007, 'steel', 6)]
            o.append(B(cx - .16, cx + .16, y - .20, y - .165, -.05, -.02, 'frame2', .003))
    o += [B(-2.2, 2.2, .06, .50, -.42, .02, 'frame', .01)] + [B(-2.16 + i * 1.09, -1.11 + i * 1.09, .10, .46, .02, .035, 'frame2', .006) for i in range(4)] + [B(-1.75 + i * 1.09, -1.52 + i * 1.09, .27, .29, .035, .055, 'steel', .004) for i in range(4)]
    return o
out('gunwall', gunwall(), rays=14)

def bench():
    o = [B(-1.1, 1.1, .86, .93, -.42, .42, 'benchw', .008), B(-1.08, 1.08, .80, .86, -.40, .40, 'frame', .006), B(-.62, .58, .930, .937, -.27, .31, 'mat', .003)] + [B(x - .04, x + .04, 0, .80, z - .04, z + .04, 'frame', .006) for x in (-1.02, 1.02) for z in (-.34, .34)] + [B(-1.0, 1.0, .20, .24, -.36, .36, 'tread')]
    o += [B(-1.1, 1.1, .93, 1.62, -.44, -.41, 'frame2', .006)] + [B(-1.0, 1.0, 1.58, 1.60, -.41, -.36, 'cold')]
    for i, (x, h) in enumerate(((-.9, .24), (-.8, .30), (-.7, .20), (-.6, .27), (-.5, .22), (.55, .28), (.65, .22), (.75, .30), (.85, .24))): o += [rod((x, 1.50, -.395), (x, 1.50 - h * .5, -.395), .011, ('gold', 'red', 'frame')[i % 3], 8), rod((x, 1.50 - h * .5, -.395), (x, 1.50 - h, -.395), .006, 'steel', 6)]
    o += [B(.66, 1.02, .93, 1.12, -.20, .02, 'red', .012), B(.70, .98, 1.12, 1.135, -.10, -.08, 'steel'), B(-1.0, -.78, .93, 1.05, .02, .30, 'case', .008), B(-1.0, -.78, 1.05, 1.07, .02, .30, 'frame2', .004), B(.70, .92, .93, 1.02, .14, .34, 'case', .008)]
    o += [rod((-.98, .93, -.25), (-.98, 1.02, -.25), .05, 'frame', 14), pipe([(-.98, 1.0, -.25), (-.98, 1.38, -.25), (-.68, 1.52, -.12)], .012, 'frame', 8, .06), lathe([(0, .03), (.02, .075), (.11, .085), (.11, .078), (.03, .066)], 'frame', 18, 'Y', (-.66, 1.42, -.10)), ball(.035, (-.66, 1.46, -.10), 'warm', (1, .6, 1), 10)]
    o += [rod((.30 + i * .035, .937, .2 + .01 * (i % 2)), (.30 + i * .035, .985, .2 + .01 * (i % 2)), .008, 'gold', 8) for i in range(6)] + [B(-.6, .5, .24, .62, -.25, .25, 'case', .012), B(-.62, .52, .56, .60, -.27, .27, 'frame2', .006)] + [B(x, x + .06, .50, .62, .25, .28, 'steel', .004) for x in (-.35, .20)]
    return o
out('workbench', bench(), rays=16)

def lockers():
    o = []
    for i in range(5):
        x = -1.25 + i * .5; o += [B(x + .008, x + .492, .10, 2.05, -.5, 0, 'lockr', .008), B(x + .03, x + .47, .14, 2.01, 0, .018, 'lockr', .006), B(x + .40, x + .425, 1.02, 1.18, .018, .045, 'steel', .004), B(x + .14, x + .36, 1.80, 1.87, .018, .022, 'cream')] + [B(x + .12, x + .38, 1.60 - k * .035, 1.612 - k * .035, .018, .024, 'black') for k in range(4)] + [B(x + .12, x + .38, .42 - k * .035, .432 - k * .035, .018, .024, 'black') for k in range(4)]
    return o + [B(-1.25, 1.25, 0, .10, -.48, -.02, 'frame'), B(-1.26, 1.26, 2.05, 2.09, -.52, .02, 'frame'), B(-1.0, -.45, 2.09, 2.38, -.42, -.05, 'case', .012), B(.2, .95, 2.09, 2.31, -.44, -.04, 'case', .012), B(-1.15, 1.15, .42, .47, .55, .85, 'benchw', .008)] + [B(x - .03, x + .03, 0, .42, .58, .82, 'frame', .004) for x in (-1, 1)]
out('lockers', lockers(), rays=14)

pod = [tube([(0, 0), (0, .98), (.05, .98), (.075, .955), (.075, 0)], 'frame', 56), tube([(.0752, 0), (.0752, .90), (.0785, .90), (.0785, 0)], 'tread', 56), lathe([(.030, .975), (.030, .988), (.048, .988), (.048, .975)], 'cold', 56, 'Y')]
out('podium', pod, rays=12)
write(OUT + '/lobby.owm')

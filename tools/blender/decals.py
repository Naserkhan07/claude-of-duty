"""Signs, stencils, cracks, stains, tyre tracks and broken glass, as one atlas of 8 x 8 cells (2048 px).
  blender -b --factory-startup -P tools/blender/decals.py -- <out folder> <preview.png>
The layout is mirrored by DECALS in src/world/decals.js. Row 0 is the top row."""
import sys, os, math, random, numpy as np, bpy, tempfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from soldierlib import srgb
OUT = os.path.abspath(sys.argv[sys.argv.index('--') + 1]).replace('\\', '/'); TMP = tempfile.mkdtemp().replace('\\', '/'); N = 2048; C = 256
sc = bpy.context.scene; [bpy.data.objects.remove(o) for o in list(bpy.data.objects)]
sc.render.engine = 'CYCLES'; sc.cycles.samples = 16; sc.cycles.use_denoising = False; sc.render.film_transparent = True; sc.view_settings.view_transform = 'Standard'; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'; cam.location = (4, -4, 10); cam.data.ortho_scale = 8; sc.render.resolution_x = sc.render.resolution_y = N
mats = {}
def mat(h):
    if h not in mats: m = bpy.data.materials.new(h); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); o = t.nodes.new('ShaderNodeOutputMaterial'); e = t.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (*srgb(h), 1); t.links.new(e.outputs[0], o.inputs[0]); mats[h] = m
    return mats[h]
def poly(P, col, z=0): me = bpy.data.meshes.new('p'); me.from_pydata([(x, -y, z) for x, y in P], [], [list(range(len(P)))]); me.materials.append(mat(col)); o = bpy.data.objects.new('p', me); sc.collection.objects.link(o)
def rect(x, y, w, h, col, z=0): poly([(x, y), (x + w, y), (x + w, y + h), (x, y + h)], col, z)
def disc(x, y, r, col, z=0, n=40): poly([(x + r * math.cos(i * math.tau / n), y + r * math.sin(i * math.tau / n)) for i in range(n)], col, z)
def text(s, x, y, size, col, z=.02, w=None, bold=.012, turn=0):
    c = bpy.data.curves.new('t', 'FONT'); c.body = s; c.size = size; c.align_x = 'CENTER'; c.align_y = 'CENTER'; c.offset = bold; c.space_character = 1.04; c.materials.append(mat(col)); o = bpy.data.objects.new('t', c); o.location = (x, -y, z); o.rotation_euler[2] = turn; sc.collection.objects.link(o); bpy.context.view_layer.update()
    if w and o.dimensions.x > w: o.scale[0] = w / o.dimensions.x
rng = random.Random(4)
# row 0: warning signs, one cell each
def sign(i, j, head, body, hc='#a32a1e', sub=''): rect(i + .05, j + .14, .9, .72, '#d8d4c6'); rect(i + .08, j + .17, .84, .24, hc, .01); text(head, i + .5, j + .29, .19, '#f0ead8', w=.76); text(body, i + .5, j + .56, .15, '#1d1c1a', w=.78); text(sub, i + .5, j + .75, .075, '#1d1c1a', w=.76, bold=.004)
sign(0, 0, 'DANGER', 'NO ENTRY', sub='AUTHORISED PERSONNEL ONLY'); sign(1, 0, 'RESTRICTED', 'MILITARY AREA', '#1f3c5c', 'USE OF FORCE AUTHORISED'); sign(2, 0, 'WARNING', 'HIGH VOLTAGE', '#c28a1a', 'KEEP CLEAR'); sign(3, 0, 'NOTICE', 'CHECKPOINT 4', '#2f5a3a', 'STOP ENGINE  SHOW PAPERS')
poly([(4.5, .10), (4.95, .88), (4.05, .88)], '#1c1b19'); poly([(4.5, .19), (4.88, .84), (4.12, .84)], '#d3a321', .01); poly([(4.53, .33), (4.40, .60), (4.50, .60), (4.44, .79), (4.62, .52), (4.52, .52)], '#1c1b19', .02)
disc(5.5, .5, .44, '#a32a1e'); disc(5.5, .5, .33, '#d8d4c6', .01); poly([(5.24, .32), (5.32, .24), (5.76, .68), (5.68, .76)], '#a32a1e', .02)
rect(6.05, .30, .9, .4, '#2d5b3c'); text('EXIT', 6.40, .5, .26, '#e8e4d2', w=.5); poly([(6.72, .40), (6.88, .5), (6.72, .60)], '#e8e4d2', .02)
rect(7.12, .05, .76, .9, '#c9c1a8'); text('CURFEW', 7.5, .22, .17, '#7c1f16', w=.66); [rect(7.2, .38 + k * .075, .60 * rng.uniform(.7, 1), .025, '#4a463c', .01) for k in range(6)]; disc(7.72, .82, .08, '#7c1f16', .01)
# row 1: stencils (paint straight on concrete and steel)
for i, s in enumerate(('A1', 'B2', 'C7', '04', '17')): text(s, i + .5, 1.5, .72, '#d9d6cc', w=.86, bold=.02)
rect(5.04, 1.30, 1.92, .40, '#d9d6cc'); text('SECTOR 7', 6, 1.5, .38, '#23282b', w=1.8); text('FUEL', 7.5, 1.36, .34, '#d9d6cc', w=.86, bold=.016); text('NO SMOKING', 7.5, 1.68, .2, '#d9d6cc', w=.86)
# row 2: hazard stripes, arrows, hatch
for k in range(12): poly([(k * .16 + .02, 2.32), (k * .16 + .10, 2.32), (min(1.99, k * .16 + .22), 2.68), (min(1.98, k * .16 + .14), 2.68)], '#1b1a18', .01)
rect(0, 2.32, 2, .36, '#c99a22'); poly([(2.5, 2.08), (2.86, 2.44), (2.62, 2.44), (2.62, 2.94), (2.38, 2.94), (2.38, 2.44), (2.14, 2.44)], '#d9d6cc'); rect(3.42, 2.03, .16, .94, '#d9d6cc'); disc(4.5, 2.5, .42, '#4a4a48'); [poly([(4.5 + .30 * a - .02, 2.2), (4.5 + .30 * a + .02, 2.2), (4.5 + .30 * a + .02, 2.8), (4.5 + .30 * a - .02, 2.8)], '#262625', .01) for a in (-1, -.5, 0, .5, 1)]; disc(4.5, 2.5, .46, '#2c2c2b', -.01)
rect(5.1, 2.06, .8, .88, '#48523f'); text('7TH', 5.5, 2.3, .3, '#c8c2a4', w=.6); text('LOGISTICS', 5.5, 2.55, .16, '#c8c2a4', w=.68); poly([(5.5, 2.64), (5.62, 2.86), (5.38, 2.86)], '#c8c2a4', .02)
for q, (bg, a, b) in enumerate((('#8c4a2a', 'DUST', 'MOTORS'), ('#2c4f5e', 'BLUE', 'HARBOUR'))): rect(6.06 + q, 2.05, .88, .9, bg); disc(6.5 + q, 2.36, .22, '#dcc890', .01); text(a, 6.5 + q, 2.70, .22, '#efe6cc', w=.76); text(b, 6.5 + q, 2.87, .1, '#efe6cc', w=.7)
# row 3: shop fascias, two cells each
for i, (bg, fg, s) in enumerate((('#5a2b22', '#e6d9b4', 'CAFE ORIEL'), ('#1f4038', '#e8dfc4', 'PHARMACY'), ('#2a3550', '#e5e0cf', 'HARDWARE'), ('#6b5a26', '#1d1a12', 'GARAGE 24H'))): rect(i * 2 + .02, 3.28, 1.96, .44, bg); text(s, i * 2 + 1, 3.5, .34, fg, w=1.7)
sc.render.filepath = TMP + '/a.png'; bpy.ops.render.render(write_still=True); im = bpy.data.images.load(TMP + '/a.png'); im.colorspace_settings.name = 'Non-Color'; a = np.empty(N * N * 4, 'f'); im.pixels.foreach_get(a); a = a.reshape(N, N, 4)[::-1].copy()  # row 0 on top
g = np.random.default_rng(5)
def noise(h, w, c):
    q = g.random((c + 1, c + 1)); y = np.linspace(0, c - 1e-4, h); x = np.linspace(0, c - 1e-4, w); i, j = y.astype(int), x.astype(int); f = lambda t: t * t * (3 - 2 * t); u, v = f(y - i)[:, None], f(x - j)[None]; return (q[i][:, j] * (1 - u) + q[i + 1][:, j] * u) * (1 - v) + (q[i][:, j + 1] * (1 - u) + q[i + 1][:, j + 1] * u) * v
fb = lambda h, w, c, n=5: sum(noise(h, w, min(c * 2 ** k, 200)) * .5 ** k for k in range(n)) / sum(.5 ** k for k in range(n))
# weather everything drawn so far: chips, fading, streaks, rust bleeding from the bolts
top = slice(0, 4 * C); wear = fb(4 * C, N, 24, 5); chip = np.clip((wear - .30) / .05, 0, 1); st = fb(4 * C, N, 60, 2) * .5 + np.repeat(noise(16, N, 150), 4 * C // 16, 0) * .5; a[top][..., 3] *= chip * .94; a[top][..., :3] *= (.62 + .5 * st)[..., None]; rust = np.clip((fb(4 * C, N, 30, 5) - .60) / .1, 0, .6)[..., None]; a[top][..., :3] = a[top][..., :3] * (1 - rust) + np.array([.36, .22, .13]) * rust
Y, X = np.mgrid[0:C, 0:C] / C - .5; R = np.hypot(X, Y); TH = np.arctan2(Y, X)
def put(i, j, rgb, al): h, w = al.shape; a[j * C:j * C + h, i * C:i * C + w, :3] = rgb; a[j * C:j * C + h, i * C:i * C + w, 3] = np.clip(al, 0, 1)
edge = lambda d=.06: np.clip((.5 - np.maximum(abs(X), abs(Y))) / d, 0, 1)
def lines(segs, w, h=C, wd=C):
    out = np.zeros((h, wd)); yy, xx = np.mgrid[0:h, 0:wd] / C
    for x0, y0, x1, y1, k in segs: dx, dy = x1 - x0, y1 - y0; L = dx * dx + dy * dy + 1e-9; t = np.clip(((xx - x0) * dx + (yy - y0) * dy) / L, 0, 1); d = np.hypot(xx - x0 - t * dx, yy - y0 - t * dy); out = np.maximum(out, np.clip(1.5 - d / (w * k), 0, 1))
    return out
def crack(seed, n):
    r = random.Random(seed); S = []
    def go(x, y, an, L, k):
        while L > 0: x1, y1 = x + math.cos(an) * .035, y + math.sin(an) * .035; S.append((x, y, x1, y1, k)); x, y = x1, y1; an += r.uniform(-.5, .5); L -= .035; k *= .96; (r.random() < .16 and k > .35) and go(x, y, an + r.choice((-1, 1)) * r.uniform(.5, 1.1), L * .6, k * .7)
    [go(.5, .5, i * math.tau / n + r.uniform(-.4, .4), .5, 1) for i in range(n)]; return lines(S, .0045)
# row 4: cracks, plaster loss, bullet pocks, soot, oil, stain, rust streak
put(0, 4, (.07, .065, .06), crack(1, 5) * .85); put(1, 4, (.07, .065, .06), crack(2, 3) * .85)
f = fb(C, C, 5, 6) + .30 - R * 1.15; m = np.clip((f - .5) / .03, 0, 1); rim = np.clip(1 - abs(f - .5) / .035, 0, 1); bk = np.array([.36, .19, .14]) * (.6 + .7 * fb(C, C, 30, 3))[..., None]; mort = (np.mod((Y + .5) * 11, 1) < .13) | (np.mod((X + .5) * 5 + .5 * (np.floor((Y + .5) * 11) % 2), 1) < .06); bk[mort] = (.42, .39, .35); put(2, 4, bk * (1 - .6 * rim[..., None]), m)
po = np.zeros((C, C)); dk = np.zeros((C, C))
for _ in range(16): x, y, r = rng.uniform(-.38, .38), rng.uniform(-.38, .38), rng.uniform(.018, .04); d = np.hypot(X - x, Y - y) / r * (1 + .3 * (fb(C, C, 40, 2) - .5)); po = np.maximum(po, np.clip((1.9 - d) * 2, 0, 1)); dk = np.maximum(dk, np.clip((.75 - d) * 3, 0, 1))
put(3, 4, (np.array([.60, .57, .52]) * (1 - dk[..., None]) + .035 * dk[..., None]), po)
put(4, 4, (.03, .028, .026), np.clip((fb(C, C, 6, 5) + .35 - R * 1.6) * 1.6, 0, .88) * edge()); put(5, 4, (.035, .03, .028), np.clip((fb(C, C, 4, 4) + .22 - R * 1.5) * 4, 0, .78)); put(6, 4, (.16, .13, .10), np.clip((fb(C, C, 5, 6) + .25 - R * 1.4) * 1.4, 0, .55) * edge()); put(7, 4, (.30, .16, .08), np.clip(np.repeat(noise(1, C, 24), C, 0) * 1.6 - .5 - (Y + .5) * .9 + (fb(C, C, 20, 3) - .5) * .5, 0, .8) * edge(.1))
# row 5: tyre tracks (two cells long), skid marks, leaves, paper litter, glass on the ground, shattered pane
YY, XX = np.mgrid[0:C, 0:2 * C] / C; tr = np.zeros((C, 2 * C))
for c in (.22, .78): d = abs(YY - c); tr = np.maximum(tr, (d < .125) * (np.mod(XX * 14 + d * 9 * np.sign(YY - c), 1) < .58) * (.45 + .55 * fb(C, 2 * C, 12, 4)))
ends = np.clip(np.minimum(XX, 2 - XX) / .3, 0, 1); put(0, 5, (.10, .082, .062), tr * ends * .62); sk = np.maximum(*[(abs(YY - c - .05 * np.sin(XX * 1.6)) < .06) * 1. for c in (.27, .73)]) * np.clip(noise(C, 2 * C, 40) * .5 + .45, 0, 1); put(2, 5, (.03, .03, .03), sk * ends * .7)
def scatter(n, make, i, j, h=C, w=C, sq=.35):
    al = np.zeros((h, w)); col = np.zeros((h, w, 3)); yy, xx = np.mgrid[0:h, 0:w] / C
    for _ in range(n):
        x, y, an, sx, sy, c = make(); dx, dy = xx - x, yy - y; u, v = dx * math.cos(an) + dy * math.sin(an), -dx * math.sin(an) + dy * math.cos(an); m = np.maximum(abs(u) / sx + (abs(v) / sy) * sq, abs(v) / sy + (abs(u) / sx) * sq) < 1; al[m] = 1; col[m] = np.array(c) * (.8 + .4 * (v[m] / sy * .5 + .5))[:, None]
    put(i, j, col, al)
gs = lambda s=.17: min(.95, max(.05, rng.gauss(.5, s)))
scatter(90, lambda: (gs(), gs(), rng.uniform(0, 3), rng.uniform(.012, .022), rng.uniform(.006, .011), rng.choice(((.42, .30, .15), (.36, .33, .16), (.30, .20, .11), (.50, .40, .20)))), 4, 5); scatter(46, lambda: (gs(.2), gs(.2), rng.uniform(0, 3), rng.uniform(.012, .042), rng.uniform(.010, .026), rng.choice(((.72, .70, .64), (.60, .57, .50), (.42, .36, .28), (.30, .34, .40), (.52, .24, .18)))), 5, 5, sq=.04); scatter(150, lambda: (gs(.18), gs(.18), rng.uniform(0, 3), rng.uniform(.006, .02), rng.uniform(.004, .012), rng.choice(((.62, .72, .72), (.40, .50, .52), (.80, .86, .85)))), 6, 5)
r2 = random.Random(8); K = 17; an = [i * math.tau / K + r2.uniform(-.17, .17) for i in range(K)]; rad = []
for t in an:
    x, y, d, L = .47, .54, t, r2.uniform(.22, .75)
    while L > 0: x1, y1 = x + math.cos(d) * .07, y + math.sin(d) * .07; rad.append((x, y, x1, y1, .9)); x, y = x1, y1; d += r2.uniform(-.13, .13); L -= .07
for rr in (.035, .07, .13, .22): rad += [(.47 + math.cos(an[i]) * rr * p, .54 + math.sin(an[i]) * rr * p, .47 + math.cos(an[(i + 1) % K]) * rr * q, .54 + math.sin(an[(i + 1) % K]) * rr * q, .6) for i in range(K) for p, q in [(r2.uniform(.75, 1.3), r2.uniform(.75, 1.3))] if r2.random() < .95 - rr * 2.6]
put(7, 5, (.80, .86, .87), lines(rad, .004) * .85)
# row 6-7: rubble dust fans, moss, sand drift, blast mark (2 x 2), graffiti
put(0, 6, (.50, .45, .37), np.clip((fb(C, C, 7, 5) + .3 - R * 1.7) * 2, 0, .85)); put(1, 6, (.20, .22, .11), np.clip((fb(C, C, 9, 6) + .12 - R * 1.1) * 3, 0, .8) * edge()); put(2, 6, (.44, .38, .29), np.clip((Y + .5) * 1.7 - .55 + (fb(C, C, 8, 4) - .5) * 1.2, 0, .9) * np.clip((.5 - abs(X)) / .1, 0, 1)); put(3, 6, (.25, .22, .18), np.clip(1 - np.repeat(noise(1, C, 30), C, 0) * 1.1 - (Y + .5) * .7 + (fb(C, C, 16, 3) - .5) * .6, 0, .6) * edge(.12))
D = 2 * C; Y2, X2 = np.mgrid[0:D, 0:D] / D - .5; R2 = np.hypot(X2, Y2); T2 = np.arctan2(Y2, X2); ray = np.interp(T2.ravel(), np.linspace(-math.pi, math.pi, 73), np.r_[(q := g.random(72)), q[0]]).reshape(D, D); put(4, 6, (np.array([.05, .045, .04]) * (1 - np.clip(1 - R2 * 6, 0, 1))[..., None] + np.array([.24, .20, .15]) * np.clip(1 - R2 * 6, 0, 1)[..., None]), np.clip((1 - R2 * (2.1 + ray * 1.5)) * 1.7 * (.5 + fb(D, D, 14, 4)), 0, .9))
gr = [(.1, .75, .22, .3, 1), (.22, .3, .34, .72, 1), (.15, .56, .30, .54, 1), (.45, .3, .45, .74, 1), (.45, .3, .66, .34, 1), (.66, .34, .66, .5, 1), (.66, .5, .47, .53, 1), (.80, .3, .92, .5, 1), (.92, .5, .78, .74, 1), (.05, .84, .96, .80, .8)]; put(6, 6, (.55, .13, .10), np.clip(lines(gr, .022) * (.55 + .6 * fb(C, C, 30, 3)), 0, .9)); gr2 = [(.2 + .3 * math.cos(t / 10 * 6.28) + .3, .5 + .3 * math.sin(t / 10 * 6.28), .2 + .3 * math.cos((t + 1) / 10 * 6.28) + .3, .5 + .3 * math.sin((t + 1) / 10 * 6.28), 1) for t in range(10)] + [(.3, .3, .7, .7, 1), (.7, .3, .3, .7, 1)]; put(7, 6, (.10, .12, .16), np.clip(lines(gr2, .024) * (.55 + .6 * fb(C, C, 30, 3)), 0, .9))
# colour bleeds outward so mips stay clean
c = a[..., :3] * a[..., 3:]; w = a[..., 3].copy()
for s in (1, 2, 4, 8):
    c2, w2 = c.copy(), w.copy()
    for ax in (0, 1):
        for d in (-s, s): c2 += np.roll(c, d, ax) * .5; w2 += np.roll(w, d, ax) * .5
    c, w = c2, w2
fl = c / np.maximum(w, 1e-5)[..., None]; k = a[..., 3:]; a[..., :3] = a[..., :3] * k + fl * (1 - k)
def save(px, path, fmt): im = bpy.data.images.new('o', N, N, alpha=True); im.pixels.foreach_set(np.clip(px, 0, 1)[::-1].astype('f').ravel()); im.update(); im.filepath_raw = path; im.file_format = fmt; sc.render.image_settings.quality = 90; im.save()
save(a, OUT + '/decals.webp', 'WEBP'); p = a.copy(); p[..., :3] = p[..., :3] * k + .42 * (1 - k); p[..., 3] = 1; save(p, sys.argv[-1], 'PNG'); print('PART decals')

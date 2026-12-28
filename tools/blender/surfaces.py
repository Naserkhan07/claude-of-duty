"""The world's materials: 24 seamless PBR surfaces, authored as height fields and lit by nothing.
  blender -b --factory-startup -P tools/blender/surfaces.py -- <out folder> [preview.png]
Writes three sheets of 6 x 4 tiles: world_base (colour), world_nrm (normal xy, occlusion), world_orm (roughness, metalness, height)."""
import bpy, sys, os, time
import numpy as np
A = sys.argv[sys.argv.index('--') + 1:]; OUT = os.path.abspath(A[0]).replace('\\', '/'); PREV = os.path.abspath(A[1]).replace('\\', '/') if len(A) > 1 else None
N, T = 1024, 512; t0 = time.time(); rng = np.random.default_rng(11); f4 = np.float32
Y, X = np.meshgrid((np.arange(N) + .5) / N, (np.arange(N) + .5) / N, indexing='ij'); Y = Y.astype(f4); X = X.astype(f4)  # Y up the wall
FX, FY = np.meshgrid(np.fft.rfftfreq(N, 1 / N), np.fft.fftfreq(N, 1 / N)); smooth = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))

def fbm(lo=2, hi=256, slope=1.6, sx=1., sy=1.):
    """Seamless cloud noise, 0..1; sx/sy > 1 stretches it that way."""
    R = np.hypot(FX * sx, FY * sy); amp = np.where((R >= lo) & (R <= hi), np.maximum(R, 1) ** -slope, 0); q = np.fft.irfft2(np.fft.rfft2(rng.standard_normal((N, N))) * amp, s=(N, N)); q = (q - q.mean()) / (q.std() + 1e-9); return np.clip(.5 + q * .19, 0, 1).astype(f4)
def blur(h, px): return np.fft.irfft2(np.fft.rfft2(h) * np.exp(-2 * (np.pi * px / N) ** 2 * (FX ** 2 + FY ** 2)), s=(N, N)).astype(f4)
def cells(n, jit=.9, rows=None):
    """Voronoi: distance to nearest and second nearest centre (in cells), id 0..1 of the nearest."""
    m = rows or n; c = rng.random((m, n, 2)) * jit + (1 - jit) / 2; ids = rng.random((m, n)); gx, gy = X * n, Y * m; ix, iy = gx.astype(int), gy.astype(int); d1 = np.full((N, N), 9., f4); d2 = d1.copy(); who = np.zeros((N, N), f4)
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            j, i = (iy + a) % m, (ix + b) % n; d = np.hypot(ix + b + c[j, i, 0] - gx, iy + a + c[j, i, 1] - gy).astype(f4); near = d < d1; d2 = np.where(near, d1, np.minimum(d2, d)); who = np.where(near, ids[j, i], who); d1 = np.where(near, d, d1)
    return d1, d2, who.astype(f4)
def bricks(nx, ny, gap, shift=.5, wob=0.):
    """Running bond: how deep inside a brick (0 joint .. 1), and three random numbers per brick."""
    y = Y * ny; r = y.astype(int); x = X * nx + (r % 2) * shift; c = x.astype(int) % nx; u, v = x % 1, y % 1; w = (fbm(8, 90) - .5) * wob; ex = np.minimum(u, 1 - u) / nx; ey = np.minimum(v, 1 - v) / ny; return smooth(gap * .5, gap * 1.15, np.minimum(ex, ey) + w), [rng.random((ny, nx)).astype(f4)[r % ny, c] for _ in range(3)], u, v
def cracks(n, width, keep=.5):
    d1, d2, _ = cells(n); wob = (fbm(6, 120) - .5) * .5; return (1 - smooth(0, width, np.abs(d2 - d1 + wob * .3))) * smooth(1 - keep - .08, 1 - keep + .08, fbm(2, 5))
mix = lambda a, b, t: a + (np.asarray(b, f4) - a) * (t[..., None] if np.ndim(t) == 2 else t)
flat = lambda c: np.broadcast_to(np.asarray(c, f4), (N, N, 3)).copy(); hexc = lambda h: np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], f4)
OUTS = []
def put(name, size, col, h, rough, metal=0., relief=1.):
    """col sRGB 0..1; h in metres; size = metres per repeat."""
    h = np.asarray(h, f4) * relief; k = N / size; gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k / 2; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k / 2; l = 1 / np.sqrt(gx ** 2 + gy ** 2 + 1)
    ao = np.ones((N, N), f4)
    for px, g in ((3, 90), (10, 45), (32, 16)): ao *= 1 - np.clip((blur(h, px) - h) * g, 0, .55)
    col = np.clip(col, 0, 1) * (.55 + .45 * ao[..., None]); full = lambda v: np.broadcast_to(np.asarray(v, f4), (N, N)); hh = (h - h.min()) / (np.ptp(h) + 1e-9)
    half = lambda a: a.reshape(T, 2, T, 2, -1).mean((1, 3)).astype(f4)
    OUTS.append((name, size, half(col), half(np.dstack([-gx * l * .5 + .5, -gy * l * .5 + .5, ao])), half(np.dstack([np.clip(full(rough), .03, 1), full(metal), hh])))); print(f'{time.time() - t0:.0f}s', len(OUTS) - 1, name, flush=True)
streak = lambda: smooth(.52, .8, fbm(3, 200, 1.1, 1, 9)) * smooth(.35, .7, fbm(1, 6))

# 0 stucco -----------------------------------------------------------------------------
grit, soft, stain = fbm(60, 512, .3), fbm(3, 40), fbm(1, 9); ck = cracks(4, .035, .38)
put('stucco', 2.4, mix(mix(flat((.83, .815, .79)) * (.90 + .16 * soft[..., None]) * (.95 + .1 * grit[..., None]), (.47, .43, .38), smooth(.5, .85, stain) * .30 + streak() * .30), (.27, .25, .23), ck * .6), grit * .0016 + soft * .004 - ck * .0035, .86 + .1 * grit)
# 1 stucco fallen off the brick ----------------------------------------------------------
bk, (r1, r2, r3), u, v = bricks(10, 30, .010, wob=.004); g2 = fbm(30, 400, .6); bcol = mix(flat((.45, .24, .17)) * (.65 + .6 * r1[..., None]), (.60, .37, .26), r2 * .5) * (.8 + .4 * g2[..., None]); bcol = mix(flat((.52, .49, .44)), bcol, bk)
hole = fbm(2, 60, 1.75); gone = smooth(.575, .60, hole); rim = smooth(.50, .575, hole) * (1 - gone); base = OUTS[0]
c = mix(flat((.80, .78, .75)) * (.9 + .16 * soft[..., None]), (.42, .37, .32), rim * .55 + streak() * .35)
put('stucco_worn', 2.4, mix(c, bcol, gone), (1 - gone) * (.014 + grit * .0014 + soft * .003) + gone * (bk * .006 + g2 * .002), .88)
# 2 brick -------------------------------------------------------------------------------
bk, (r1, r2, r3), u, v = bricks(8, 24, .010, wob=.003); g2 = fbm(30, 400, .5); pit = smooth(.62, .8, fbm(50, 300, .4))
bcol = mix(flat((.47, .235, .165)) * (.62 + .62 * r1[..., None]), (.62, .40, .29), r2 ** 2 * .7); bcol = mix(bcol, (.20, .15, .14), (r3 > .86) * .6); bcol *= (.78 + .44 * g2[..., None])
put('brick', 1.92, mix(mix(flat((.56, .53, .48)) * (.8 + .4 * g2[..., None]), bcol, bk), (.72, .70, .66), smooth(.60, .8, fbm(2, 30)) * .28), bk * (.007 + r1 * .002) + g2 * .0016 - pit * .0022 * bk, .84 + .1 * g2)
# 3 cast concrete ------------------------------------------------------------------------
ln = np.abs((Y * 6) % 1 - .5); seam = smooth(.492, .5, ln); hx, hy = (X * 4) % 1 - .5, (Y * 2) % 1 - .5; tie = 1 - smooth(.016, .020, np.hypot(hx / 4 * 3, hy / 2 * 3)); por = smooth(.70, .80, fbm(60, 420, .2)); tone = fbm(1, 30, 1.3); board = rng.random(6).astype(f4)[(Y * 6 + .5).astype(int) % 6]
put('concrete', 3., mix(mix(flat((.56, .55, .525)) * (.80 + .28 * tone[..., None]) * (.93 + .14 * board[..., None]), (.30, .275, .245), streak() * .45 + seam * .4 + por * .35), (.17, .16, .15), tie * .8), tone * .003 - seam * .004 - tie * .014 - por * .0025 + fbm(60, 500, .3) * .0009 + board * .0012, .82 + .12 * fbm(20, 200))
# 4 precast panel -------------------------------------------------------------------------
agg, _, w = cells(120); jx = np.minimum(X, 1 - X) * 3; jy = np.minimum(Y, 1 - Y) * 3; jt = 1 - smooth(.009, .014, np.minimum(jx, jy)); tone = fbm(1, 20)
put('precast', 3., mix(mix(flat((.70, .685, .655)) * (.90 + .16 * tone[..., None]) * (.93 + .12 * w[..., None]), (.38, .345, .30), streak() * .42 + smooth(.12, 0, jy) * .18), (.12, .115, .11), jt), -jt * .012 + (1 - agg) * .0012 + tone * .001, .80)
# 5 block -----------------------------------------------------------------------------------
bk, (r1, r2, _), u, v = bricks(4, 8, .012); g2 = fbm(60, 500, .25); put('block', 1.6, mix(flat((.50, .485, .46)), flat((.60, .59, .565)) * (.86 + .18 * r1[..., None]) * (.8 + .4 * g2[..., None]), bk), bk * .006 + g2 * .0026, .92)
# 6 corrugated sheet --------------------------------------------------------------------------
w = np.abs(((X * 6) % 1) - .5) * 2; rib = smooth(.28, .62, w); run = fbm(2, 200, 1.0, 1, 7); rst = smooth(.60, .74, fbm(3, 200, 1.35, 1, 2.4)); lap = 1 - smooth(.004, .010, np.abs(Y - .02)); sc = 1 - smooth(.006, .009, np.hypot((((X * 6) % 1) - .5) / 6, ((Y * 2) % 1 - .5) / 2)); 
put('corrugated', 1.2, mix(mix(flat((.74, .74, .73)) * (.84 + .24 * run[..., None]), (.38, .185, .085), rst * .85), (.2, .19, .18), np.maximum(lap * .7, sc * .5)), rib * .022 + sc * .003 - lap * .004 + rst * .0006, .46 + .42 * rst + .12 * run, (1 - rst) * .25)
# 7 painted metal ------------------------------------------------------------------------------
wear = fbm(4, 260, 1.15); chip = smooth(.655, .665, wear); edge = smooth(.61, .655, wear) * (1 - chip); scr = smooth(.74, .82, fbm(20, 400, .7, 14, 1)) * .5; tone = fbm(1, 14)
put('paint', 1.6, mix(mix(flat((.78, .78, .77)) * (.90 + .16 * tone[..., None]), (.55, .47, .38), edge * .35 + streak() * .3), mix(flat((.33, .17, .09)), (.16, .10, .07), fbm(20, 200)), np.maximum(chip, scr * .4)), (1 - chip) * .0011 + fbm(6, 60) * .0008, np.where(chip > .5, .88, .46 + .14 * tone), chip * .3)
# 8 rust -----------------------------------------------------------------------------------------
a, b2, c2 = fbm(3, 300, 1.1), fbm(40, 500, .4), fbm(2, 24); put('rust', 1.6, mix(mix(flat((.36, .18, .09)) * (.7 + .6 * b2[..., None]), (.56, .30, .13), smooth(.45, .72, a) * .7), (.15, .095, .07), smooth(.5, .75, c2) * .75), a * .003 + b2 * .0018, .86 + .1 * b2, .25)
# 9 bare steel -------------------------------------------------------------------------------------
d1, d2, w = cells(26); br = fbm(30, 500, .5, 10, 1); put('steel', 1.6, mix(flat((.58, .59, .60)) * (.86 + .16 * w[..., None]) * (.92 + .16 * br[..., None]), (.36, .30, .25), smooth(.6, .8, fbm(3, 90)) * .4), br * .0003 + w * .0002, .34 + .16 * w + .12 * br, .92)
# 10 flat roof ----------------------------------------------------------------------------------------
grain = fbm(120, 512, .05); sm = np.abs((X * 3) % 1 - .5); sm = smooth(.482, .492, sm); patch = smooth(.56, .575, fbm(1, 6, 1.4)); put('roofing', 3., mix(mix(flat((.35, .345, .335)) * (.72 + .56 * grain[..., None]), (.22, .215, .21), patch * .5), (.13, .13, .13), sm * .7) * (.86 + .24 * fbm(1, 10)[..., None]), sm * .004 + grain * .0016 + patch * .002, .92)
# 11 clay roof tiles ------------------------------------------------------------------------------------
nx, ny = 8, 5; r = (Y * ny).astype(int); u, v = (X * nx) % 1, (Y * ny) % 1; idt = rng.random((ny, nx)).astype(f4)[r % ny, (X * nx).astype(int) % nx]; arch = np.sin(np.pi * u) ** .7; g2 = fbm(20, 300, .7); put('rooftile', 1.6, mix(flat((.56, .29, .19)) * (.68 + .5 * idt[..., None]) * (.8 + .4 * g2[..., None]), (.30, .27, .22), smooth(.55, .78, fbm(3, 60)) * .6), arch * .035 + (1 - v) * .022 + g2 * .001, .84)
# 12 planks ---------------------------------------------------------------------------------------------------
nb = 8; b = (X * nb).astype(int) % nb; u = (X * nb) % 1; off = rng.random(nb).astype(f4)[b]; gr = np.take_along_axis(fbm(6, 420, .9, 1, 16), ((np.arange(N)[:, None] + (off * N).astype(int)) % N), 0); gap = 1 - smooth(.012, .03, np.minimum(u, 1 - u)); knot = smooth(.75, .9, fbm(5, 30)); e = np.abs((Y + off) % 1 - .5); butt = 1 - smooth(.0015, .003, e)
put('planks', 1.6, mix(flat((.50, .385, .27)) * (.60 + .5 * gr[..., None]) * (.8 + .4 * off[..., None]), (.12, .09, .07), np.maximum(np.maximum(gap, butt) * .9, knot * .4)), (1 - np.maximum(gap, butt)) * .006 + gr * .0016, .74 + .14 * gr)
# 13 asphalt ---------------------------------------------------------------------------------------------------------
d1, _, w = cells(150); st = 1 - smooth(.2, .55, d1); ck = np.maximum(cracks(3, .03, .45), cracks(9, .05, .22)); worn = fbm(1, 12); pt = smooth(.60, .608, fbm(1, 5, 1.2)); put('asphalt', 3., mix(mix(flat((.235, .235, .24)) * (.84 + .26 * worn[..., None]) * (.72 + .5 * (st * (.4 + .6 * w))[..., None]), (.155, .155, .16), pt * .6), (.07, .07, .07), ck * .85), st * .0022 * (1 - pt * .5) - ck * .008 + pt * .003, .88 - pt * .06)
# 14 pavers --------------------------------------------------------------------------------------------------------------
bk, (r1, r2, r3), u, v = bricks(4, 4, .012, 0.); g2 = fbm(60, 500, .3); ck = cracks(4, .03, .3) * bk; put('pavers', 2., mix(mix(flat((.30, .285, .25)), flat((.58, .565, .535)) * (.84 + .2 * r1[..., None]) * (.86 + .28 * g2[..., None]), bk), (.30, .275, .24), smooth(.5, .8, fbm(2, 60)) * .38 + ck * .7), bk * .008 + r2 * bk * .003 + g2 * .001 - ck * .004, .86)
# 15 floor tiles ----------------------------------------------------------------------------------------------------------------
bk, (r1, r2, r3), u, v = bricks(4, 4, .006, 0.); dirt = fbm(2, 90); put('tiles', 1.2, mix(mix(flat((.36, .345, .32)), flat((.74, .725, .69)) * (.92 + .1 * r1[..., None]), bk), (.40, .355, .29), smooth(.45, .8, dirt) * .55), bk * .0022, .34 + .5 * smooth(.4, .75, dirt) + (1 - bk) * .3)
# 16 grass --------------------------------------------------------------------------------------------------------------------------
h = np.zeros((N, N), f4); gcol = flat((.13, .115, .07)); bend = (fbm(2, 12) - .5) * .10
for k in range(5):
    s = fbm(50, 420, .15, *( (1, 6) if k % 2 else (6, 1) )); s = np.roll(s, rng.integers(0, N, 2), (0, 1)); m = smooth(.56, .70, s) * smooth(.30, .55, fbm(3, 24)); tint = np.array([(.27, .34, .13), (.33, .38, .17), (.22, .30, .11), (.42, .42, .22), (.30, .36, .15)][k], f4); gcol = mix(gcol, tint * (.75 + .5 * s[..., None]), m); h = np.maximum(h, m * (.010 + .004 * k))
put('grass', 3., gcol * (.80 + .4 * fbm(1, 10)[..., None]), h + fbm(4, 40) * .01, .94, 0, .6)
# 17 dirt ----------------------------------------------------------------------------------------------------------------------------------
peb = lambda n, k: (lambda d, w: (np.sqrt(np.clip(1 - (d / (.18 + .28 * w)) ** 2, 0, 1)) * (w > k), w))(*[cells(n)[i] for i in (0, 2)])
g2 = fbm(20, 500, .7); base = fbm(1, 20, 1.5); p1, w1 = peb(22, .72); p2, w2 = peb(60, .55); put('dirt', 3., mix(mix(flat((.42, .335, .235)) * (.72 + .34 * base[..., None]) * (.75 + .5 * g2[..., None]), (.50, .455, .39), (p1 > .05) * .75), (.46, .40, .33), (p2 > .05) * .5), base * .022 + g2 * .004 + p1 * .012 + p2 * .004, .95, 0, .8)
# 18 rock ----------------------------------------------------------------------------------------------------------------------------------------
rd = lambda lo, hi, s: 1 - np.abs(fbm(lo, hi, s) * 2 - 1); a, b2 = rd(2, 60, 1.5), fbm(20, 400, .9); ly = fbm(3, 200, 1.2, 1, .28); put('rock', 4., mix(flat((.42, .405, .38)) * (.62 + .42 * a[..., None]) * (.72 + .55 * b2[..., None]), (.30, .30, .20), smooth(.6, .8, fbm(3, 60)) * .35), a * .10 + ly * .07 + b2 * .010, .90, 0, .8)
# 19 snow -----------------------------------------------------------------------------------------------------------------------------------------------
a, b2 = fbm(1, 30, 1.7), fbm(80, 512, .2); put('snow', 4., mix(flat((.90, .925, .955)), (.80, .85, .92), smooth(.4, .7, a) * .4) * (.96 + .06 * b2[..., None]), a * .05 + b2 * .0014, .62 + .2 * b2)
# 20 gravel --------------------------------------------------------------------------------------------------------------------------------------------------
d1, d2, w = cells(26); d3, d4, w3 = cells(64); s1 = smooth(0, .42, d2 - d1); s2 = smooth(0, .4, d4 - d3); put('gravel', 2., mix(flat((.21, .19, .165)), flat((.50, .475, .44)) * (.55 + .7 * w[..., None]) * (.8 + .3 * w3[..., None]), np.maximum(s1, s2 * .6)), s1 * .013 * (.5 + w * .7) + s2 * .003, .90)
# 21 tread plate -------------------------------------------------------------------------------------------------------------------------------------------------------
def dia(a, ox, oy):
    x, y = ((X * 16 + ox) % 2) - 1, ((Y * 16 + oy) % 2) - 1; q, p = x * np.cos(a) + y * np.sin(a), -x * np.sin(a) + y * np.cos(a); return 1 - smooth(.7, 1., np.hypot(q / .62, p / .17))
t = np.maximum(dia(.785, 0, 0), dia(-.785, 1, 0)); t = np.maximum(t, np.maximum(dia(.785, 1, 1), dia(-.785, 0, 1))); g2 = fbm(5, 200); put('tread', .8, mix(flat((.40, .40, .405)) * (.75 + .3 * g2[..., None]) * (.8 + .5 * t[..., None]), (.33, .20, .12), smooth(.58, .75, g2) * .7), t * .0022 + g2 * .0002, .5 + .3 * g2 - t * .1, .8)
# 22 canvas ----------------------------------------------------------------------------------------------------------------------------------------------------------------
wv = (np.sin(X * 2 * np.pi * 110) * np.sin(Y * 2 * np.pi * 110)) * .5 + .5; fold = fbm(1, 14, 1.8); put('canvas', .9, mix(flat((.70, .665, .58)) * (.82 + .2 * wv[..., None].astype(f4)) * (.82 + .3 * fold[..., None]), (.38, .33, .26), smooth(.55, .8, fbm(2, 60)) * .35), wv * .0005 + fold * .018, .95)
# 23 bark -------------------------------------------------------------------------------------------------------------------------------------------------------------------------
a = 1 - np.abs(fbm(5, 160, 1.0, 1, 3.4) * 2 - 1); b2 = fbm(20, 400, .7); put('bark', 1., mix(flat((.34, .27, .205)) * (.42 + .75 * (1 - smooth(.72, .98, a))[..., None]) * (.7 + .6 * b2[..., None]), (.33, .36, .24), smooth(.6, .8, fbm(2, 40)) * .35), -smooth(.7, 1, a) * .02 + b2 * .003, .95)

# ---- sheets ---------------------------------------------------------------------------------------------
def sheet(k): return np.concatenate([np.concatenate([OUTS[r * 6 + c][k] for c in range(6)], 1) for r in range(3, -1, -1)], 0)  # images are bottom-up
def save(name, px, q):
    i = bpy.data.images.new(name, px.shape[1], px.shape[0]); i.colorspace_settings.name = 'Non-Color'; i.pixels.foreach_set(np.dstack([np.clip(px, 0, 1), np.ones(px.shape[:2], f4)]).astype(f4).ravel()); s = bpy.context.scene.render.image_settings; s.file_format = 'WEBP'; s.quality = q; s.color_mode = 'RGB'; bpy.context.scene.view_settings.view_transform = 'Raw'; i.save_render(f'{OUT}/{name}.webp'); print(name, os.path.getsize(f'{OUT}/{name}.webp') // 1024, 'kB')
save('world_base', sheet(2), 88); save('world_nrm', sheet(3), 92); save('world_orm', sheet(4), 82)
if PREV:
    c, n, o = (sheet(k)[::3, ::3] for k in (2, 3, 4)); nx, ny = n[..., 0] * 2 - 1, n[..., 1] * 2 - 1; nz = np.sqrt(np.clip(1 - nx ** 2 - ny ** 2, 0, 1)); L = np.array([-.55, .55, .63]); lit = np.clip(nx * L[0] + ny * L[1] + nz * L[2], 0, 1); s = np.clip(nx * -.3 + ny * .3 + nz * .9, 0, 1) ** (2 / np.clip(o[..., 0], .1, 1) ** 4) * (1 - o[..., 0]) * .6; p = np.clip((c ** 2.2 * (.35 + 1.25 * lit)[..., None] * n[..., 2:3] + s[..., None]), 0, 1) ** (1 / 2.2)
    i = bpy.data.images.new('p', p.shape[1], p.shape[0]); i.pixels.foreach_set(np.dstack([p, np.ones(p.shape[:2])]).astype(f4).ravel()); i.filepath_raw = PREV; i.file_format = 'PNG'; i.save()
print('SURFACES', [(n, s) for n, s, *_ in OUTS])

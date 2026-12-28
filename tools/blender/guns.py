"""The rifles that came with the licensed soldiers, as working game weapons.

  blender -b --factory-startup -P tools/blender/guns.py -- <folder with the .glb files> <out folder>

Weapon space: muzzle toward -Z, +Y up, bore line at y = 0.075, trigger at z = -0.0055.
Magazine and trigger become their own parts so the reload and trigger animate.
"""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import soldierlib as L
from soldierlib import np, load, simplify_part, Sheet, Builder, srgb
SRC, OUT = [os.path.abspath(p).replace('\\', '/') for p in sys.argv[sys.argv.index('--') + 1:][:2]]
np.set_printoptions(precision=3, suppress=True)
BORE, TRIG = .075, -.0055
sheets = [Sheet(2048), Sheet(2048)]; parts = []; meta = {}

def components(P, idx):
    inv = np.unique(np.round(P, 5), axis=0, return_inverse=True)[1].ravel(); par = np.arange(inv.max() + 1)
    def root(i):
        while par[i] != i: par[i] = par[par[i]]; i = par[i]
        return i
    for a, b, c in inv[idx]: r = root(a); par[root(b)] = r; par[root(c)] = r
    return np.array([root(i) for i in inv[idx[:, 0]]])

def gun(name, file, pick, tiles, scale=1.0, flip=1, trig=(0, 0), mag=None, drop=(), length=None):
    """trig/mag are measured on the side view: x along the gun from its middle, y up."""
    G = load(f'{SRC}/{file}.glb'); P = [p for p in G['parts'] if pick(p) and int(p['name'].split('_')[1]) not in drop]
    A = np.concatenate([p['pos'] for p in P if True]) * scale; al = np.concatenate([p['pos'] for p in G['parts'] if pick(p)]) * scale; c = al.mean(0); v = np.linalg.svd(al[::9] - c, full_matrices=False)[2]
    R = np.stack([v[0], np.cross(v[2], v[0]), v[2]])
    if R[1][1] < 0: R[1] *= -1; R[2] *= -1
    q = [(p['pos'] * scale - c) @ R.T for p in P]; n = [p['nrm'] @ R.T for p in P]
    # level it: on a gun nearly every face is square to the bore
    h = np.zeros(1800)
    for a, p in zip(q, P):
        t = a[p['idx']]; f = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); np.add.at(h, ((np.degrees(np.arctan2(f[:, 1], f[:, 0])) % 90) * 20).astype(int) % 1800, np.linalg.norm(f[:, :2], axis=1))
    h = sum(np.roll(h, k) for k in range(-6, 7)); ang = h.argmax() / 20; ang = ang - 90 if ang > 45 else ang; r = math.radians(-ang); Z = np.array([[math.cos(r), -math.sin(r), 0], [math.sin(r), math.cos(r), 0], [0, 0, 1]])
    q = [a @ Z.T for a in q]; n = [a @ Z.T for a in n]; T = Z @ np.array([*trig, 0]); al = np.concatenate(q)
    end = al[al[:, 0] * flip > (al[:, 0] * flip).max() - .012]; by, bz = (end.min(0) + end.max(0))[1:] / 2
    # x along the gun -> -Z, y stays, and keep it right-handed
    M = np.array([[0, 0, flip], [0, 1, 0], [-flip, 0, 0]]); off = M @ np.array([T[0], by, bz]); 
    q = [a @ M.T - off + [0, BORE, TRIG] for a in q]; n = [a @ M.T for a in n]; T = M @ T - off + [0, BORE, TRIG]
    if mag is not None: mg = M @ (Z @ np.array([*mag, 0])) - off + [0, BORE, TRIG]
    out = {'body': [], 'mag': [], 'trigger': []}
    for p, a, b in zip(P, q, n):
        t = tiles[G['j']['materials'][p['mat']]['name']]; s, x, y, z = t; sheets[s].tile(G, p['mat'], x, y, z)
        C = components(p['pos'], p['idx'])
        for k in np.unique(C):
            f = p['idx'][C == k]; u = a[f].reshape(-1, 3); lo, hi = u.min(0), u.max(0); m = (lo + hi) / 2
            if name == 'm4' and p['name'] == 'Object_142' and lo[1] > BORE + .02: continue  # laser box and folded sight: they block the red dot
            w = 'mag' if (mag is None and p['name'] == 'Object_137') or (mag is not None and abs(m[2] - mg[2]) < .055 and m[1] < mg[1] + .055 and lo[1] < mg[1] - .02 and hi[1] - lo[1] > .02 and hi[2] - lo[2] < .16) else 'trigger' if abs(m[2] - TRIG) < .013 and abs(m[1] - T[1]) < .02 and hi[1] - lo[1] < .05 and hi[2] - lo[2] < .03 and abs(m[0]) < .006 else 'body'
            out[w].append((a, b, p['uv'], f, t))
    ext = {k: np.concatenate([a[f].reshape(-1, 3) for a, _, _, f, _ in v]) for k, v in out.items() if v}
    print(name, 'tilt', round(ang, 2), {k: (len(v) // 3, v.min(0), v.max(0)) for k, v in ext.items()}); return out, ext, T

def emit(name, items, pivot, near, far, extra=()):
    B = Builder(); 
    for a, b, uv, f, (s, x, y, n) in items: B.raw(a - pivot, b, uv, f, s, (x / 2048, y / 2048, n / 2048))
    for e in extra: e(B)
    for part in B.finish(name, near, far): parts.append(part)

SPARE = (1, 1024, 1024, 1024)  # plain painted metal, for what is modelled here
sheets[1].plain(1024, 1024, 1024, .16, .5, .75)
def metal(b, items):
    for kind, args, shade in items: b.solid(kind, args, shade, 1, (1024 / 2048, 1024 / 2048, 1024 / 2048))
def info(name, body, T, mag, top, **k):
    z0, z1 = body[:, 2].min(), body[:, 2].max(); near = body[(np.abs(body[:, 0]) < .012)]
    rail = lambda a, b: float(near[(near[:, 2] > a) & (near[:, 2] < b)][:, 1].max())
    meta[name] = dict(muzzle=float(z0), butt=float(z1), trigger=[0, float(T[1]) + .012, TRIG], mag=[round(float(x), 4) for x in mag], rail=rail(*top), **k); print(name, meta[name])

# ---- carbine -------------------------------------------------------------------
o, e, T = gun('m4', 'swat', lambda p: 142 <= int(p['name'].split('_')[1]) <= 146, {'lambert1.003': (0, 0, 0, 1024), 'material': (0, 1024, 0, 1024), 'material_11': (0, 0, 1024, 1024), 'material_12': (0, 1024, 1024, 1024)}, flip=-1, trig=(.2014, -.056), mag=(.125, -.115), drop=(146,))
mt = np.array([0, e['mag'][:, 1].max(), e['mag'][e['mag'][:, 1] > e['mag'][:, 1].max() - .03][:, 2].mean()])
emit('m4_mag', o['mag'], mt, 1600, 160); emit('m4_trigger', o['trigger'], np.array([0, T[1] + .012, TRIG]), 300, 40) if o['trigger'] else None
emit('m4_body', o['body'], np.zeros(3), 17000, 1500); info('m4', e['body'], T, mt, (-.05, 0))
z = e['body'][:, 2].min()
can = [('rod', ((0, BORE, z + .03), (0, BORE, z - .135), .0205, 40), .8), ('rod', ((0, BORE, z - .135), (0, BORE, z - .142), .017, 40), .6), ('rod', ((0, BORE, z + .036), (0, BORE, z + .026), .0165, 32), 1.3)] + [('rod', ((0, BORE, z + .012 - i * .012), (0, BORE, z + .008 - i * .012), .0212, 40), .95) for i in range(3)] + [('rod', ((0, BORE, z - .1421), (0, BORE, z - .1424), .0055, 20), .05)]
parts_before = len(parts); emit('can', [], np.zeros(3), 9999, 160, [lambda b: metal(b, can)]); meta['sd'] = dict(meta['m4'], muzzle=float(z) - .143)

# ---- compact AK ------------------------------------------------------------------
o, e, T = gun('aks', 'fsb', lambda p: 134 <= int(p['name'].split('_')[1]) <= 139 and not p['name'].endswith('135'), {'Krinkov': (1, 0, 0, 1024), 'Magazine': (1, 1024, 0, 1024)}, flip=1, trig=(-.07, -.025))
mt = np.array([0, e['mag'][:, 1].max(), e['mag'][e['mag'][:, 1] > e['mag'][:, 1].max() - .03][:, 2].mean()])
emit('aks_mag', o['mag'], mt, 1500, 160); emit('aks_trigger', o['trigger'], np.array([0, T[1] + .012, TRIG]), 300, 40) if o['trigger'] else None
emit('aks_body', o['body'], np.zeros(3), 17000, 1500); info('aks', e['body'], T, mt, (-.10, -.03))

# ---- modern AK, and the machine gun made from it ------------------------------------
o, e, T = gun('ak12', 'camo', lambda p: p['mat'] == 0, {'material': (1, 0, 1024, 1024)}, scale=.001025 * .93, flip=1, trig=(-.138 * .93, -.042 * .93), mag=(-.02 * .93, -.13 * .93))
mt = np.array([0, e['mag'][:, 1].max(), e['mag'][e['mag'][:, 1] > e['mag'][:, 1].max() - .03][:, 2].mean()])
emit('ak12_mag', o['mag'], mt, 1700, 160); emit('ak12_trigger', o['trigger'], np.array([0, T[1] + .012, TRIG]), 300, 40) if o['trigger'] else None
emit('ak12_body', o['body'], np.zeros(3), 17000, 1500); info('ak12', e['body'], T, mt, (-.06, 0)); z = e['body'][:, 2].min()
drum = [('rod', ((0, -.085, .050), (0, -.085, -.050), .058, 44), .8), ('rod', ((0, -.085, .055), (0, -.085, .049), .050, 44), .6), ('rod', ((0, -.085, -.049), (0, -.085, -.055), .050, 44), .6), ('box', ((0, -.022, 0), (.026, .06, .062), .004), .75), ('rod', ((0, -.085, .060), (0, -.085, .054), .012, 20), 1.3)] + [('box', ((math.sin(a) * .058, -.085 + math.cos(a) * .058, 0), (.006, .006, .094), .002), 1.0) for a in np.arange(0, 6.28, 6.283 / 14)]
emit('drum', [], np.zeros(3), 9999, 200, [lambda b: metal(b, drum)])
hz = z + .16
heavy = [('rod', ((0, BORE, z + .10), (0, BORE, z - .10), .0125, 28), .9), ('rod', ((0, BORE, z - .10), (0, BORE, z - .150), .0165, 28), .7)] + [('box', ((0, BORE, z - .108 - i * .012), (.036, .008, .005), .0012), .5) for i in range(3)] + [('box', ((0, BORE - .022, hz), (.034, .016, .03), .003), .9)] + [q for s_ in (-1, 1) for q in (('rod', ((s_ * .012, BORE - .026, hz + .01), (s_ * .016, BORE - .032, hz + .20), .0055, 14), 1.1), ('box', ((s_ * .016, BORE - .032, hz + .205), (.013, .011, .022), .003), .5))]
emit('heavy', [], np.zeros(3), 9999, 260, [lambda b: metal(b, heavy)]); meta['lmg'] = dict(meta['ak12'], muzzle=float(z) - .152)

L.pack.write(f'{OUT}/guns.owm', parts, dict(guns=meta))
for i, s in enumerate(sheets): s.save(f'{OUT}/gun{i}')

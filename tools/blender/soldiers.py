"""Turns the licensed soldier models into the game's own format.

  blender -b --factory-startup -P tools/blender/soldiers.py -- <folder with the .glb files> <out folder>

Every source soldier is moved from the pose it was exported in to the game's
rifle carry: each bone's piece of the mesh goes from the source bone's frame to
the game bone's frame, and vertices blend between them with their own weights.
Hands are placed by the gun they already hold. Guns and real unit patches are
left out. See public/models/CREDITS.md for the artists.
"""
import sys, os, json, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, numpy as np
from mathutils import kdtree, Vector
from glbread import load
import pack
from partlib import *

SRC, OUT = [os.path.abspath(p).replace('\\', '/') for p in sys.argv[sys.argv.index('--') + 1:][:2]]
def frame(d, hint):
    y = unit(d); x = unit(np.cross(y, hint)); return np.stack([x, y, np.cross(x, y)], 1)

GREY = {'uniform', 'boots', 'pouch', 'mask'}  # neutral cloth, coloured per operator in the game
def pixels(G, t, size):
    j = G['j']; b, m = G['image'](j['textures'][t['index']]['source']); f = os.path.join(bpy.app.tempdir, 't.' + ('png' if 'png' in m else 'jpg')); open(f, 'wb').write(b)
    im = bpy.data.images.load(f, check_existing=False); im.colorspace_settings.name = 'Non-Color'; im.scale(size, size)
    a = np.empty(size * size * 4, np.float32); im.pixels.foreach_get(a); bpy.data.images.remove(im)
    return a.reshape(size, size, 4)[::-1, :, :3]  # row 0 on top, like the UVs

def tile(G, mat, name):
    s, x, y, n = TILES[name]; m = G['j']['materials'][mat]; p = m.get('pbrMetallicRoughness', {})
    base = pixels(G, p['baseColorTexture'], n)
    if name in GREY:
        l = base.mean(2, keepdims=True); base = np.repeat(np.clip(l * (.58 / l.mean()), 0, 1), 3, 2)
    if name == 'helmet': base = np.clip(base * 2.6, 0, 1)  # dark paint: lift it so tints show
    sheets[s][0][y:y + n, x:x + n] = base
    if 'normalTexture' in m: sheets[s][1][y:y + n, x:x + n] = pixels(G, m['normalTexture'], n)
    r = sheets[s][2][y:y + n, x:x + n]; r[..., 1] = p.get('roughnessFactor', 1); r[..., 2] = p.get('metallicFactor', 1)
    if 'metallicRoughnessTexture' in p: q = pixels(G, p['metallicRoughnessTexture'], n); r[..., 1] *= q[..., 1]; r[..., 2] *= q[..., 2]
    if name == 'helmet': r[..., 1] = np.maximum(r[..., 1], .62)
    if 'occlusionTexture' in m: r[..., 0] = pixels(G, m['occlusionTexture'], n)[..., 0]

# ---- pose -------------------------------------------------------------------
MIX = {'Hips': 'Hips', 'Spine': 'Spine', 'Spine1': 'Spine1', 'Spine2': 'Spine2', 'Neck': 'Neck', 'Head': 'Head', 'HeadTop_End': 'Head'}
for a, b in (('Left', 'L'), ('Right', 'R')):
    MIX.update({a + 'Shoulder': 'Clavicle' + b, a + 'Arm': 'UpperArm' + b, a + 'ForeArm': 'Forearm' + b, a + 'Hand': 'Hand' + b, a + 'UpLeg': 'UpLeg' + b, a + 'Leg': 'Leg' + b, a + 'Foot': 'Foot' + b, a + 'ToeBase': 'Toe' + b, a + 'Toe_End': 'Toe' + b})
OZK = {'spine1': 'Hips', 'Bone': 'Hips', 'spine2': 'Spine1', 'spine3': 'Spine2', 'neck': 'Neck', 'head': 'Head'}
for b in 'LR':
    OZK.update({f'arm1.{b}': 'Clavicle' + b, f'arm2.{b}': 'UpperArm' + b, f'arm3.{b}': 'Forearm' + b, f'wrist.{b}': 'Hand' + b, f'leg1.{b}': 'UpLeg' + b, f'leg2.{b}': 'Leg' + b, f'leg3.{b}': 'Foot' + b, f'leg4.{b}': 'Toe' + b})

def bone_of(name):
    n = name.replace('mixamorig:', '').rsplit('_', 1)[0]
    if n in MIX: return MIX[n]
    if n in OZK: return OZK[n]
    for a, b in (('LeftHand', 'L'), ('RightHand', 'R')):
        if n.startswith(a): return 'Hand' + b
    for f in ('big', 'pointer', 'middle', 'noname', 'little'):
        if n.startswith(f): return 'Hand' + ('L' if '.L' in n else 'R')
    return None

def retarget(J, face, wrists, hands=None):
    """J: source joint positions by game bone name. Returns 4x4 per game bone."""
    T = dict(TP); T['HandR'], T['HandL'] = wrists
    M = {}
    def put(n, sd, td, sh, th, stretch=True, sp=None, tp=None, girth=1.0):
        A = frame(sd, sh); B = frame(td, th); k = np.linalg.norm(td) / np.linalg.norm(sd) if stretch else 1
        L = B @ np.diag([girth, k, girth]) @ A.T; m = np.eye(4); m[:3, :3] = L; m[:3, 3] = (T[n] if tp is None else tp) - L @ (J[n] if sp is None else sp); M[n] = m
    lat = unit(J['UpLegL'] - J['UpLegR']); slat = unit((J['UpperArmL'] - J['UpperArmR']) * [1, 0, 1])
    f0 = unit(np.cross(lat, UP)); f2 = unit(np.cross(slat, UP)); chain = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head']
    for i, n in enumerate(chain[:-1]):
        f = f0 + (f2 - f0) * min(1, i / 3); put(n, J[chain[i + 1]] - J[n], T[chain[i + 1]] - T[n], f, FWD)
    hf = unit((face - J['Head']) * [1, 0, 1]); put('Head', UP, UP, hf, FWD, False)
    for b, s in (('R', -1), ('L', 1)):
        U, F, H, C = 'UpperArm' + b, 'Forearm' + b, 'Hand' + b, 'Clavicle' + b
        put(C, J[U] - J[C], T[U] - T[C], f2, FWD)
        sh = np.cross(J[F] - J[U], J[H] - J[F]); th = np.cross(T[F] - T[U], T[H] - T[F])
        put(U, J[F] - J[U], T[F] - T[U], sh, th); put(F, J[H] - J[F], T[H] - T[F], sh, th)
        if hands: M[H] = hands[b]
        else: put(H, J[H] - J[F], T[H] - T[F], sh, th, False)
        UL, L, FT, TO = 'UpLeg' + b, 'Leg' + b, 'Foot' + b, 'Toe' + b
        sf = unit((J[TO] - J[FT]) * [1, 0, 1]); tf = unit(np.array([s * .16, 0, 1])); ank = np.array([T[FT][0], J[FT][1], T[FT][2]])
        put(UL, J[L] - J[UL], T[L] - T[UL], sf, tf); put(L, J[FT] - J[L], ank - T[L], sf, tf)
        put(FT, sf, tf, UP, UP, False, tp=ank)
        put(TO, sf, tf, UP, UP, False, sp=J[FT], tp=ank)
    return M

def skin(P, N, W, M):
    A = np.stack([M.get(n, M['Head']) for n in NAMES]); X = np.einsum('vk,kab,vb->va', W, A, np.c_[P, np.ones(len(P))])[:, :3]
    Q = np.einsum('vk,kab,vb->va', W, np.stack([np.linalg.inv(a[:3, :3]).T for a in A]), N); return X, Q / np.maximum(np.linalg.norm(Q, axis=1, keepdims=True), 1e-9)

def remap(p):
    W = np.zeros((len(p['pos']), len(NAMES)))
    for k, n in enumerate(p['names']):
        b = bone_of(n)
        if b: W[:, NAMES.index(b)] += p['w'][:, k]
        elif p['w'][:, k].sum() > .01: print('UNMAPPED', n, p['w'][:, k].sum())
    s = W.sum(1, keepdims=True); W[s[:, 0] < 1e-6, NAMES.index('Hips')] = 1; return W / W.sum(1, keepdims=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
# ==== the operator ================================================================
G = load(f'{SRC}/swat.glb'); j = G['j']; by = {p['name']: p for p in G['parts']}; mname = lambda p: j['materials'][p['mat']]['name']
J = {bone_of(k): v for k, v in G['joints'].items() if k.startswith('mixamorig') and not any(s in k for s in ('End', 'Thumb', 'Index', 'Middle', 'Ring', 'Pinky'))}
gun = np.concatenate([by[f'Object_{i}']['pos'] for i in range(142, 147)]); gc = gun.mean(0); _, _, vt = np.linalg.svd(gun[::7] - gc, full_matrices=False)
hR, hL = by['Object_73']['pos'].mean(0), by['Object_71']['pos'].mean(0)
bore = vt[0] * np.sign(vt[0] @ (hL - hR)); side = vt[2]; gup = np.cross(bore, side); gup *= np.sign(gup[1]); gx = np.cross(gup, bore)
t = (gun - gc) @ bore; tip = gun[t > t.max() - .06].mean(0); A = np.stack([gx, gup, bore], 1)
tb = np.array(RIG['bore']); tx = unit(np.cross(UP, tb)); B = np.stack([tx, np.cross(tb, tx), tb], 1); R = B @ A.T
print('gun length', t.max() - t.min(), 'hands along bore', (hR - tip) @ bore, (hL - tip) @ bore, 'height', (hR - tip) @ gup, (hL - tip) @ gup)
hands = {}
for b, h, along, drop in (('R', hR, .26 + .012, .1), ('L', hL, .26 + .215, .055)):
    src = tip + bore * ((h - tip) @ bore) + gup * ((h - tip) @ gup)  # hand centre, on the gun's mid plane
    dst = np.array(RIG['bore0']) + tb * along - np.cross(tb, tx) * drop
    m = np.eye(4); m[:3, :3] = R; m[:3, 3] = dst - R @ src; hands[b] = m
wr = [(hands[b] @ np.r_[J['Hand' + b], 1])[:3] for b in 'RL']; print('wrists', wr)
M = retarget(J, by['Object_13']['pos'].mean(0), wr, hands)
TN = {'boots': 'boots', 'helmet': 'helmet', 'face': 'face', 'eyes': 'eyes', 'mask': 'mask', 'night_vis_goggles': 'nvg', 'pouch': 'pouch', 'uniform': 'uniform', 'gloves': 'gloves', 'lambert1.003': 'mag'}
LABEL = {37: 'trouserR', 63: 'trouserL', 75: 'jacket', 71: 'gloveL', 73: 'gloveR', 11: 'helmet', 13: 'face', 15: 'eyes', 25: 'balaclava', 27: 'nvg', 7: 'bootR', 9: 'bootL', 29: 'pouch1', 31: 'pouch2', 33: 'pouch3', 35: 'pouch4', 17: 'mag2', 19: 'mag3', 21: 'mag4', 23: 'mag1'}
BUD = {'boots': (900, 160), 'helmet': (2600, 420), 'face': (1300, 80), 'eyes': (420, 30), 'mask': (1037, 200), 'nvg': (1300, 160), 'pouch': (420, 70), 'mag': (120, 24), 'gloves': (289, 90)}
done = set(); graft = {}
for i, p in ((int(p['name'].split('_')[1]), p) for p in G['parts']):
    if i >= 140: continue
    tn = TN[mname(p)]
    if tn not in done: tile(G, p['mat'], tn); done.add(tn)
    W = remap(p)
    if i in (71, 73): W[:] = 0; W[:, NAMES.index('HandL' if i == 71 else 'HandR')] = 1
    X, N = skin(p['pos'], p['nrm'], W, M); idx = p['idx']; n = len(idx)
    if tn == 'face':  # only the strip between helmet and mask shows: give it the whole tile
        c = X[idx].mean(1); idx = idx[(c[:, 2] > .02) & (c[:, 1] > 1.585) & (c[:, 1] < 1.745) & (np.abs(c[:, 0]) < .095)]; uv = p['uv'] - np.floor(p['uv'][idx].mean((0, 1))); e_ = uv[idx].mean(1)[(np.abs(c[(c[:, 2] > .02) & (c[:, 1] > 1.585) & (c[:, 1] < 1.745) & (np.abs(c[:, 0]) < .095)][:, 1] - 1.648) < .02)]; md = np.median(e_, 0); in_ = np.abs(uv[idx].mean(1) - md).max(1) < .16; lo, hi = np.percentile(uv[idx[in_]].reshape(-1, 2), [1, 99], axis=0); wd = (hi - lo).max() * 1.04; lo = np.clip((lo + hi) / 2 - wd / 2, 0, 1 - wd); print('kept', in_.mean()); p['uv'] = (uv - lo) / wd; print('FACE CROP', lo.round(3), wd.round(3))
        s_, x_, y_, n_ = TILES['face']; mt = j['materials'][p['mat']]
        for k_, t_ in ((0, mt['pbrMetallicRoughness']['baseColorTexture']), (1, mt['normalTexture']), (2, mt['pbrMetallicRoughness']['metallicRoughnessTexture'])):
            big = pixels(G, t_, 4096); a0, b0, w0 = int(lo[0] * 4096), int(lo[1] * 4096), max(8, int(wd * 4096)); q_ = np.clip((np.arange(n_) + .5) / n_ * w0 - .5, 0, w0 - 1.001); i_ = q_.astype(int); fr = (q_ - i_)[:, None]; c_ = big[b0:b0 + w0 + 1, a0:a0 + w0 + 1]; c_ = np.pad(c_, ((0, w0 + 1 - c_.shape[0]), (0, w0 + 1 - c_.shape[1]), (0, 0)), 'edge')
            m_ = c_[i_] * (1 - fr[..., None]) + c_[i_ + 1] * fr[..., None]; m_ = m_[:, i_] * (1 - fr) + m_[:, i_ + 1] * fr; sheets[s_][k_][y_:y_ + n_, x_:x_ + n_] = m_ * ([1, 1, 1] if k_ < 2 else [1, 1, 0])
    if tn == 'eyes': u_ = p['uv'][idx].mean(1) % 1; idx = idx[~((u_[:, 0] > .84) & (u_[:, 1] < .16))]  # the opaque cornea
    a, b = BUD.get(tn, (n, max(12, int(n * .45)))); add(LABEL.get(i, f'vest{i}'), X, N, W, p['uv'], idx, tn, a, b, body='op')

# ==== the hazard suit ===============================================================
G = load(f'{SRC}/ozk.glb'); j = G['j']; J = {}
for k, v in G['joints'].items():
    b = bone_of(k)
    if b and not k.startswith(('big', 'pointer', 'middle', 'noname', 'little')) and b not in J: J[b] = v
J['Hips'] = next(v for k, v in G['joints'].items() if k.startswith('spine1')); J['Spine'] = (J['Hips'] + J['Spine1']) / 2
by = {p['name']: p for p in G['parts']}; M = retarget(J, by['Object_13']['pos'].mean(0), wr)
TN = {'komptuter': 'device', 'mag_holder': 'pocket', 'filtr': 'filter', 'gasmask': 'gasmask', 'kostum': 'suit', 'details': 'details'}
LB = {7: 'arm_device', 11: 'filter1', 13: 'gasmask', 15: 'suit', 19: 'harness', 21: 'arm_strap', 23: 'gauge', 25: 'tank', 33: 'filter2'}
BUD = {7: (400, 80), 11: (260, 50), 33: (260, 50), 13: (1100, 180), 15: (4146, 1100), 19: (2200, 300), 23: (200, 40), 25: (900, 160)}
for p in G['parts']:
    i = int(p['name'].split('_')[1]); tn = TN[mname(p)]
    if tn not in done: tile(G, p['mat'], tn); done.add(tn)
    W = remap(p); X, N = skin(p['pos'], p['nrm'], W, M); idx = p['idx']
    if i == 15: h = W[:, NAMES.index('HandR')] + W[:, NAMES.index('HandL')]; idx = idx[h[idx].min(1) < .5]
    n = len(idx); a, b = BUD.get(i, (n, max(12, n // 4))); add(LB.get(i, f'pocket{i}'), X, N, W, p['uv'], idx, tn, min(a, n), b, body='suit')

# ==== the flecktarn trooper: a statue with no skeleton, so its joints were measured by hand ====
G = load(f'{SRC}/camo.glb'); p = G['parts'][0]; tile(G, p['mat'], 'flecktarn'); P = p['pos']; P = (P - [(P[:, 0].min() + P[:, 0].max()) / 2, P[:, 1].min(), (P[:, 2].min() + P[:, 2].max()) / 2]) * .00102
J = {k: np.array(v, float) for k, v in dict(Hips=(.01, .97, 0), Spine=(.01, 1.08, 0), Spine1=(.01, 1.2, .01), Spine2=(.01, 1.33, .01), Neck=(.01, 1.49, 0), Head=(.01, 1.57, .02), HeadTop=(.01, 1.84, .03),
    ClavicleR=(-.03, 1.42, 0), UpperArmR=(-.175, 1.44, -.02), ForearmR=(-.30, 1.21, -.035), HandR=(-.34, 1.04, .06), ClavicleL=(.05, 1.42, 0), UpperArmL=(.195, 1.44, -.02), ForearmL=(.345, 1.24, -.04), HandL=(.25, 1.09, .17),
    UpLegR=(-.09, .93, 0), LegR=(-.125, .53, 0), FootR=(-.17, .115, -.03), ToeR=(-.2, .04, .07), UpLegL=(.11, .93, 0), LegL=(.17, .53, 0), FootL=(.2, .115, -.03), ToeL=(.235, .04, .07)).items()}
_, first, inv = np.unique(np.round(P, 4), axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); par = np.arange(len(first))
def root(i):
    while par[i] != i: par[i] = par[par[i]]; i = par[i]
    return i
for t in inv[p['idx']]: r = root(t[0]); par[root(t[1])] = r; par[root(t[2])] = r
R = np.array([root(i) for i in range(len(first))])[inv]; TR = R[p['idx'][:, 0]]
def near(P, pairs, soft):  # weights from the distance to each bone
    D = np.stack([np.linalg.norm(P - (J[a] + np.clip(((P - J[a]) @ (J[b] - J[a])) / ((J[b] - J[a]) @ (J[b] - J[a])), 0, 1)[:, None] * (J[b] - J[a])), axis=1) / r for a, b, r in pairs], 1)
    w = np.exp(-(D - D.min(1, keepdims=True)) / soft); w[w < .04] = 0; W = np.zeros((len(P), len(NAMES)))
    for k, (a, _, _) in enumerate(pairs): W[:, NAMES.index(a)] += w[:, k]
    return W / W.sum(1, keepdims=True)
SPINE = [('Hips', 'Spine', 1), ('Spine', 'Spine1', 1), ('Spine1', 'Spine2', 1), ('Spine2', 'Neck', 1)]
ARMS = [q for b in 'RL' for q in (('Clavicle' + b, 'UpperArm' + b, .8), ('UpperArm' + b, 'Forearm' + b, .42), ('Forearm' + b, 'Hand' + b, .36))]
LEGS = [q for b in 'RL' for q in (('UpLeg' + b, 'Leg' + b, 1), ('Leg' + b, 'Foot' + b, 1))]
groups = {}
for r in np.unique(R):
    q = P[R == r]; n = int((TR == r).sum()); lo, hi = q.min(0), q.max(0); c = (lo + hi) / 2
    k = 'jacket' if n == 486 else 'trousers' if n == 465 else None if n == 289 else 'boots' if hi[1] < .25 else 'head' if lo[1] > 1.55 or (c[1] > 1.56 and abs(c[0]) < .12 and c[2] > .1) else 'vest'
    if k: groups.setdefault(k, []).append(r)
hd = P[np.isin(R, groups['head'])]; M = retarget(J, hd.mean(0) + [0, 0, .1], wr)
for k, rs in groups.items():
    v = np.isin(R, rs)
    if k == 'jacket': W = near(P, SPINE + ARMS, .035)
    elif k == 'trousers': W = near(P, [('Hips', 'Spine', 1.3)] + LEGS, .03); W[P[:, 1] > .93] = 0; W[P[:, 1] > .93, 0] = 1
    elif k == 'boots':
        W = np.zeros((len(P), len(NAMES))); W[P[:, 0] < 0, NAMES.index('FootR')] = 1; W[P[:, 0] >= 0, NAMES.index('FootL')] = 1
    elif k == 'head': W = np.zeros((len(P), len(NAMES))); W[:, NAMES.index('Head')] = 1
    else:
        W = near(P, SPINE, .1)
    X, N = skin(P, p['nrm'], W, M); idx = p['idx'][np.isin(TR, rs)]; n = len(idx); add('fleck_' + k, X, N, W, p['uv'], idx, 'flecktarn', n, int(n * .4), body='fleck')

# ==== plain tiles for gear modelled from scratch ====
yy, xx = np.mgrid[0:256, 0:256] / 256 * 2 * np.pi; rs = np.random.default_rng(3)
def plain(name, h, base, rough, strength):
    _, x, y, n = TILES[name]; gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * strength
    N = np.stack([-gx, gy, np.ones_like(gx)], 2); N /= np.linalg.norm(N, axis=2, keepdims=True)
    sheets[0][0][y:y + n, x:x + n] = np.repeat(np.clip(base[..., None], 0, 1), 3, 2); sheets[0][1][y:y + n, x:x + n] = N * .5 + .5; sheets[0][2][y:y + n, x:x + n] = [1, rough, 0]
w = np.sin(xx * 32) * np.sin(yy * 32); f = sum(np.sin(xx * a + yy * b + c) / (abs(a) + abs(b)) for a, b, c in ((2, 3, 1), (5, -2, 2), (-3, 7, 4), (8, 5, 0), (1, 9, 5)))
plain('weave', w * .12 + f * 1.5, .84 + w * .015 + f * .08, .92, .9)
g = rs.random((256, 256)); plain('hard', g * .2, .88 + (g - .5) * .05, .55, .5)
k = np.abs(np.sin(xx * 12 + yy * 6)) * np.abs(np.sin(yy * 12 - xx * 6)); plain('net', k * 2, .45 + .5 * k, .95, 1.2)
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'soldiergear.py')).read())

exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'moregear.py')).read())

# ==== write ==========================================================================
os.makedirs(OUT, exist_ok=True)
np.savez(os.path.join(bpy.app.tempdir, '..', 'soldier_wrists.npz'), R=wr[0], L=wr[1])
size = pack.write(f'{OUT}/soldiers.owm', parts, dict(bones=NAMES)); print('SIZE', size)
sc = bpy.context.scene; sc.view_settings.view_transform = 'Raw' if 'Raw' in [v.identifier for v in type(sc.view_settings).bl_rna.properties['view_transform'].enum_items] else 'Standard'
for s, sh in enumerate(sheets):
    for k, a in zip(('base', 'normal', 'orm'), sh):
        im = bpy.data.images.new('o', 2048, 2048); im.colorspace_settings.name = 'Non-Color'; im.pixels.foreach_set(np.concatenate([a[::-1], np.ones((2048, 2048, 1))], 2).astype(np.float32).ravel())
        im.filepath_raw = f'{OUT}/soldier{s}_{k}.webp'; im.file_format = 'WEBP'; im.save(quality=82 if k != 'normal' else 88); print(im.filepath_raw, os.path.getsize(im.filepath_raw))

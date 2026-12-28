"""Fits bodies made by tools/kaggle onto the game's skeleton, without re-sculpting them.
A body keeps the shape it was made in; each game bone gets one matrix that turns it from
there into the skeleton's rest pose, and its own joints (`rest`), so the game bends it once and never stretches it.
  bash bl.sh -P tools/blender/people.py -- <characters folder> <public/models/people> [ids...]"""
import sys, os, json, numpy as np, bpy
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import glbread, pack
from lod import islands, small
SRC, OUT, *ONLY = sys.argv[sys.argv.index('--') + 1:]
SRC, OUT = map(os.path.abspath, (SRC, OUT))
RIG = json.load(open(HERE + '/rig.json')); NAMES = RIG['names']; RP = np.array(RIG['pos'], float); RT = np.array(RIG['tail'], float); B = {n: i for i, n in enumerate(NAMES)}
unit = lambda v: np.asarray(v, float) / max(np.linalg.norm(v), 1e-9)

def turn(axis, a):
    x, y, z = unit(axis); K = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]]); return np.eye(3) + np.sin(a) * K + (1 - np.cos(a)) * K @ K
def least(a, b):
    a, b = unit(a), unit(b); c = np.cross(a, b); s = np.linalg.norm(c); return np.eye(3) if s < 1e-7 else turn(c, np.arctan2(s, a @ b))
def frame(d, n):
    d = unit(d); n = unit(n - d * (n @ d)); return np.stack([d, n, np.cross(d, n)], 1)
def seat(at, to, R=np.eye(3), along=None, k=1.):
    """at -> to, turned by R, stretched by k along one direction."""
    S = np.eye(3) if along is None else np.eye(3) + (k - 1) * np.outer(unit(along), unit(along)); M = np.eye(4); M[:3, :3] = R @ S; M[:3, 3] = to - M[:3, :3] @ at; return M

def skeleton(g):
    """Which of the auto-rigger's numbered bones is which, from how they branch and where they are."""
    N = g['j']['nodes']; nm = lambda i: N[i].get('name'); J = g['joints']; par = {}
    for i, n in enumerate(N):
        for c in n.get('children', []): par[nm(c)] = nm(i)
    kids = {k: [c for c in J if par.get(c) == k] for k in J}
    def under(k): return [k] + [q for c in kids[k] for q in under(c)]
    low = lambda k: min(J[q][1] for q in under(k)); side = lambda k: np.mean([J[q][0] for q in under(k)]) - J[hips][0]; size = lambda k: len(under(k))
    k = max([q for q in J if par.get(q) not in J], key=size)
    while len(kids[k]) < 3: k = max(kids[k], key=size)
    hips = k; legs = sorted(kids[k], key=low)[:2]; spine = []; k = max([c for c in kids[k] if c not in legs], key=size)
    while True:
        spine.append(k); out_ = [side(c) for c in kids[k] if size(c) > 2]
        if not kids[k] or (len(out_) > 1 and min(out_) < -.05 and max(out_) > .05): break
        k = max(kids[k], key=size)
    arms = [min(kids[k], key=side), max(kids[k], key=side)]; heads = [c for c in kids[k] if c not in arms]; neck = max(heads, key=lambda c: max(J[q][1] for q in under(c)))
    def chain(k, n):
        out = [k]
        while len(out) < n and kids[out[-1]]: out.append(max(kids[out[-1]], key=size))
        return out
    out = dict(hips=hips, spine=spine, neck=chain(neck, 9), under=under, kids=kids)
    for s, a, l in zip('RL', sorted(arms, key=lambda c: np.mean([J[q][0] for q in under(c)])), sorted(legs, key=lambda c: J[c][0])):
        a = chain(a, 9); hand = next((i for i, q in enumerate(a) if len(kids[q]) >= 3), min(3, len(a) - 1)); out['arm' + s] = a[max(0, hand - 3):hand + 1]; out['leg' + s] = chain(l, 4)
        assert len(out['arm' + s]) == 4 and len(out['leg' + s]) >= 3, (s, out['arm' + s], out['leg' + s])
    return out

def fingers(J, K, s, X, w, idx, curl, P):
    """Close an open hand a little, so it holds rather than hovers. Returns along, across-the-palm and palm directions.
    The rigger gives a hand five chains, or just a thumb and one chain for all four fingers together."""
    hand = K['arm' + s][3]; at = J[hand]; ch = [q for q in map(K['under'], K['kids'][hand]) if len(q) >= 2]; sg = -1 if s == 'L' else 1
    if len(ch) < 2:
        d = unit(at - J[K['arm' + s][2]]); across = unit(np.array([0, 0, 1.]) - d * d[2]); return d, across, np.cross(across, d) * sg
    d = unit(np.mean([J[q[0]] for q in ch], 0) - at); thumb = min(ch, key=lambda q: (J[q[0]] - at) @ d); four = sorted([q for q in ch if q is not thumb], key=lambda q: np.linalg.norm(J[q[0]] - J[thumb[0]]))
    d = unit(np.mean([J[q[0]] for q in four], 0) - at); across = (J[four[0][0]] - J[four[-1][0]]) if len(four) > 2 else J[thumb[1]] - at; across = unit(across - d * (across @ d))
    if len(four) < 3:  # which way the palm faces: the direction in which the fingers are thinnest
        v = P[w[:, [idx[k] for q in four for k in q]].sum(1) > .6]; v = v - v.mean(0); v -= np.outer(v @ d, d); e = np.linalg.eigh(v.T @ v)[1]; wide = e[:, 2]; wide = wide * np.sign(wide @ across); across = unit(wide - d * (wide @ d))
    palm = np.cross(across, d) * sg; print('  hand', s, len(ch), 'chains, along', d.round(2), 'palm', palm.round(2))
    for q in four + [thumb]:
        M = np.eye(4); c = curl if q is not thumb else [.25, .3, .2]; tip = q
        for n, k in enumerate(tip):
            if n >= len(c): break
            p = (M @ np.r_[J[k], 1])[:3]; M = seat(p, p, turn(np.cross(d, palm), c[n])) @ M; w_ = w[:, [idx[z] for z in ([k] if n + 1 < min(len(tip), len(c)) else tip[n:])]].sum(1); X[1] += w_[:, None, None] * M
            X[0] += w_
    return d, across, palm

def fit(k, src, out):
    g = glbread.load(src); ps = [p for p in g['parts'] if p['w'] is not None]; J = g['joints']; names = ps[0]['names']; idx = {n: i for i, n in enumerate(names)}
    P = np.concatenate([p['pos'] for p in ps]); N = np.concatenate([p['nrm'] for p in ps]); uv = np.concatenate([p['uv'] for p in ps]); w = np.concatenate([p['w'] for p in ps]); at = np.cumsum([0] + [len(p['pos']) for p in ps]); F = np.concatenate([p['idx'] + a for p, a in zip(ps, at)])
    foot = lambda K: J[K['legR'][-1]] - J[K['legR'][min(2, len(K['legR']) - 2)]]
    K = skeleton(g)
    if foot(K)[2] < 0:  # facing away
        T = np.diag([-1., 1, -1]); P = P @ T; N = N @ T; J = {n: T @ p for n, p in J.items()}; g['joints'] = J; K = skeleton(g)
    s = (RP[B['HeadTop']][1] + .055) / (P[:, 1].max() - P[:, 1].min()); off = np.array([J[K['hips']][0], P[:, 1].min(), J[K['hips']][2]]); P = (P - off) * s; J = {n: (p - off) * s for n, p in J.items()}
    # weights onto the game's bones: whatever hangs from a bone moves with it
    own = {}
    def give(top, bone):
        for q in K['under'](top): own[q] = bone
    give(K['hips'], 'Hips')
    for top, *bones in ([(q, n) for q, n in zip(K['legR'], ('UpLegR', 'LegR', 'FootR', 'ToeR'))] + [(q, n) for q, n in zip(K['legL'], ('UpLegL', 'LegL', 'FootL', 'ToeL'))]): give(top, bones[0])
    sp = K['spine']; h = np.array([J[q][1] for q in sp]); top = J[K['neck'][0]][1]; want = (RP[[B[n] for n in ('Spine', 'Spine1', 'Spine2')]][:, 1] - RP[0][1]) / (RP[B['Neck']][1] - RP[0][1]); have = (h - J[K['hips']][1]) / (top - J[K['hips']][1])
    for q, f in zip(sp, have): give(q, ('Spine', 'Spine1', 'Spine2')[int(np.argmin(np.abs(want - f)))])
    give(sp[-1], 'Spine2'); give(K['neck'][0], 'Neck'); give(K['neck'][1] if len(K['neck']) > 1 else K['neck'][0], 'Head')
    for z in 'RL':
        for q, n in zip(K['arm' + z], ('Clavicle', 'UpperArm', 'Forearm', 'Hand')): give(q, n + z)
        for c in K['kids'][K['arm' + z][3]]: give(c, 'Fingers' + z)
    # curl the fingers
    P0 = P; n = len(P); acc = [np.zeros(n), np.zeros((n, 4, 4))]; grip = {}
    for z, c in (('R', (.75, 1., .55)), ('L', (.7, .85, .5))): grip[z] = fingers(J, K, z, acc, w, idx, c, P)
    M = acc[1] + (1 - acc[0])[:, None, None] * np.eye(4); P = np.einsum('vab,vb->va', M, np.c_[P, np.ones(n)])[:, :3]; N = np.einsum('vab,vb->va', M[:, :3, :3], N); N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    W = np.zeros((n, len(NAMES)))
    for q, b in own.items():
        if q in idx: W[:, B[b]] += w[:, idx[q]]
    W, F = part_arms(P0, W, F, J, K)
    # one matrix per bone, body as made -> skeleton at rest. Bones only turn and move, they never stretch: every body
    # brings its own joints (Q), as long and as wide as it was made, pointing the way the game's skeleton points
    up = np.array([0, 1., 0]); A = [None] * len(NAMES); Q = [None] * len(NAMES); nk = J[K['neck'][0]]; hp = J[K['hips']]; legs = {}
    for z in 'RL':  # the ankle belongs where the animations put it, just above the ground, on this body's own shin
        a, b, c = [J[q] for q in K['leg' + z][:3]]; legs[z] = [a, b, b + (c - b) * (b[1] - RP[B['Foot' + z]][1]) / (b[1] - c[1])]
    drop = lambda z: sum(np.linalg.norm(legs[z][n + 1] - legs[z][n]) * unit(RP[B[x + z]] - RP[B[y + z]])[1] for n, (y, x) in enumerate((('UpLeg', 'Leg'), ('Leg', 'Foot'))))
    Q[0] = np.array([RP[0][0], np.mean([RP[B['Foot' + z]][1] - drop(z) - (legs[z][0] - hp)[1] for z in 'RL']), RP[0][2]])
    def put(n_, p, to, R=np.eye(3)): Q[B[n_]] = to; A[B[n_]] = seat(p, to, R)
    put('Hips', hp, Q[0]); grow = np.linalg.norm(nk - hp) / np.linalg.norm(RP[B['Neck']] - RP[0])
    for n_, f in zip(('Spine', 'Spine1', 'Spine2'), want): put(n_, hp + (nk - hp) * f, Q[0] + (RP[B[n_]] - RP[0]) * grow)
    put('Neck', nk, Q[0] + (RP[B['Neck']] - RP[0]) * grow); hd = J[K['neck'][min(1, len(K['neck']) - 1)]]; put('Head', hd, Q[B['Neck']] + hd - nk); A[B['HeadTop']] = A[B['Head']]; Q[B['HeadTop']] = Q[B['Head']] + RP[B['HeadTop']] - RP[B['Head']]
    for z in 'RL':
        a = [J[q] for q in K['arm' + z]]; r = [RP[B[n_ + z]] for n_ in ('Clavicle', 'UpperArm', 'Forearm', 'Hand')]
        put('Clavicle' + z, a[0], Q[B['Neck']] + a[0] - nk); at_ = Q[B['Clavicle' + z]] + a[1] - a[0]; R = np.eye(3)
        for i, n_ in ((1, 'UpperArm'), (2, 'Forearm')):
            e = unit(r[i + 1] - r[i]); R = least(R @ (a[i + 1] - a[i]), e) @ R; put(n_ + z, a[i], at_, R); at_ = at_ + e * np.linalg.norm(a[i + 1] - a[i])
        d, across, palm = grip[z]; tip = RT[B['Hand' + z]] - r[3]
        face = np.array([1., 0, .1]) if z == 'R' else np.array([-.35, 1., .1])  # right palm on the side of the grip, left palm up under the handguard
        if z == 'L': tip = np.array([-.55, .1, .8])  # fingers reach round the far side
        H = frame(tip, face) @ frame(d, palm).T; put('Hand' + z, a[3], at_, H); A[B['Fingers' + z]] = A[B['Hand' + z]]; Q[B['Fingers' + z]] = at_ + RP[B['Fingers' + z]] - r[3]
        # half of the wrist's twist belongs to the forearm
        q = H @ R.T; q = np.arctan2((np.cross(np.eye(3), (q @ np.eye(3)).T) @ e).sum(), max(1e-6, 1 + np.trace(q))); put('Forearm' + z, a[2], Q[B['Forearm' + z]], turn(e, np.clip(q, -.8, .8)) @ R)
        l = legs[z]; r = [RP[B[n_ + z]] for n_ in ('UpLeg', 'Leg', 'Foot', 'Toe')]; at_ = Q[0] + l[0] - hp; R = np.eye(3)
        for i, n_ in ((0, 'UpLeg'), (1, 'Leg')):
            e = unit(r[i + 1] - r[i]); R = least(R @ (l[i + 1] - l[i]), e) @ R; put(n_ + z, l[i], at_, R); at_ = at_ + e * np.linalg.norm(l[i + 1] - l[i])
        t = J[K['leg' + z][3]] - l[2] if len(K['leg' + z]) > 3 else np.array([0, 0, .1]); at_[1] = l[2][1]; put('Foot' + z, l[2], at_, turn(up, -np.arctan2(t[0], t[2]))); A[B['Toe' + z]] = A[B['Foot' + z]]; Q[B['Toe' + z]] = at_ + r[3] - r[2]
    print('  hips %.3f (game %.3f)' % (Q[0][1], RP[0][1]), 'arm %.3f (game %.3f)' % tuple(sum(np.linalg.norm(X[B[b]] - X[B[a]]) for a, b in (('UpperArmL', 'ForearmL'), ('ForearmL', 'HandL'))) for X in (Q, RP)))
    # four strongest bones, split across the seams the texture needs
    top4 = np.argsort(-W, 1)[:, :4]; v4 = np.take_along_axis(W, top4, 1); v4 /= np.maximum(v4.sum(1, keepdims=True), 1e-9); q8 = np.floor(v4 * 255).astype(int); q8[:, 0] += 255 - q8.sum(1)
    key = np.unique(np.round(np.c_[P * 1e5, uv * 65535, N * 60]).astype(np.int64), axis=0, return_index=True, return_inverse=True); first = key[1]; F = key[2].reshape(-1)[F]; P, N, uv, top4, q8 = P[first], N[first], uv[first], top4[first], q8[first]
    F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
    lods = [F, small(P, uv, F, 6500)]; os.makedirs(out, exist_ok=True)
    size = pack.write(f'{out}/{k}.owm', [dict(name='body', pos=P, nrm=N, uv=uv, ji=top4, jw=q8, lods=lods)], dict(bones=NAMES, rest=[q.round(6).tolist() for q in Q], toBind=[m.T.ravel().round(6).tolist() for m in A]))
    textures(g, ps[0]['mat'], f'{out}/{k}'); print('PERSON', k, len(P), 'verts', [len(l) for l in lods], size // 1024, 'kB')

def part_arms(P, W, F, J, K):
    """Where an arm touches a pouch the generator welds the two together. Away from the shoulder every point belongs
    either to an arm or to the body, never both, and the faces that bridge them go. P is the body as made, hands open."""
    seg = lambda a, b: np.linalg.norm(P - a - np.clip(((P - a) @ (b - a)) / max((b - a) @ (b - a), 1e-9), 0, 1)[:, None] * (b - a), axis=1)
    side = np.zeros(len(P), int); gap = np.full(len(P), 9.); W = W.copy()
    for n_, z in ((1, 'R'), (2, 'L')):
        cols = [B[b + z] for b in ('UpperArm', 'Forearm', 'Hand', 'Fingers')]; _, sh, el, wr = [J[q] for q in K['arm' + z]]; limb = np.minimum(seg(sh, el), seg(el, wr)); hand = np.full(len(P), 9.)
        for c in K['kids'][K['arm' + z][3]]:
            q = [wr] + [J[k] for k in K['under'](c)]; q.append(q[-1] + (.03 * unit(q[-1] - q[-2]))); hand = np.minimum.reduce([hand] + [seg(a, b) for a, b in zip(q, q[1:])])
        arm = W[:, cols].sum(1); mine = (arm > .5) & ((limb < .125) | (hand < .08)) | (arm > .15) & (np.minimum(limb, hand) < .04)
        d = np.linalg.norm(P - sh, axis=1); soft = np.clip((d - .15) / .1, 0, 1)[:, None]; rest = np.setdiff1d(np.arange(W.shape[1]), cols); G = W.copy()
        G[np.ix_(mine, rest)] = 0; off = ~mine & (arm > 0); keep = G[off]; keep[:, cols] = 0; lost = keep.sum(1) < 1e-3; keep[lost, B['Hips']] = 1; G[off] = keep
        G /= np.maximum(G.sum(1, keepdims=True), 1e-9); W = W * (1 - soft) + G * soft; side[mine] = n_; gap = np.minimum(gap, d)
    s = side[F]; cut = (s.min(1) != s.max(1)) & (gap[F].mean(1) > .2); F0, F = F, F[~cut]
    # a cut can leave crumbs behind: small loose bits that were not loose before
    _, spot = np.unique(np.round(P * 2e4).astype(int), axis=0, return_inverse=True); spot = spot.reshape(-1); was, now = islands(spot[F0], spot.max() + 1), islands(spot[F], spot.max() + 1)
    n0, n1 = np.bincount(was[spot[F0[:, 0]]], minlength=len(was)), np.bincount(now[spot[F[:, 0]]], minlength=len(now)); at = spot[F[:, 0]]; crumb = (n1[now[at]] < 60) & (n0[was[at]] > n1[now[at]])
    print('  cut', cut.sum(), 'faces between arms and body,', crumb.sum(), 'crumbs'); return W, F[~crumb]

def textures(g, mat, path):
    m = g['j']['materials'][mat]; pbr = m.get('pbrMetallicRoughness', {}); T = g['j']['textures']
    for name, t, q in (('base', pbr.get('baseColorTexture'), 84), ('normal', m.get('normalTexture'), 88), ('orm', pbr.get('metallicRoughnessTexture'), 80)):
        if t is None: px = np.ones((4, 4, 4), np.float32) * np.array([[.5, .5, 1, 1]] if name == 'normal' else [[1, pbr.get('roughnessFactor', .8), pbr.get('metallicFactor', 0), 1]], np.float32); im = bpy.data.images.new(name, 4, 4); im.colorspace_settings.name = 'Non-Color'; im.pixels.foreach_set(px.ravel())
        else:
            tx = T[t['index']]; k = tx.get('source', tx.get('extensions', {}).get('EXT_texture_webp', {}).get('source')); raw, mime = g['image'](k); tmp = f'{path}_{name}.tmp.{mime.split("/")[-1]}'; open(tmp, 'wb').write(raw); im = bpy.data.images.load(tmp); im.colorspace_settings.name = 'Non-Color'; im.pixels[0]; im.pack()
            if im.size[0] > (1024 if name == 'orm' else 2048): im.scale(*(2 * [1024 if name == 'orm' else 2048]))
            os.remove(tmp)
        im.filepath_raw = f'{path}_{name}.webp'; im.file_format = 'WEBP'; im.save(quality=q); print('  ', name, im.size[:], os.path.getsize(im.filepath_raw) // 1024, 'kB')

for k in sorted(os.listdir(SRC)):
    f = f'{SRC}/{k}/{k}_rigged.glb'
    if os.path.isfile(f) and (not ONLY or k in ONLY):
        try: fit(k, f, OUT)
        except Exception as e:
            import traceback; traceback.print_exc(); print('FAILED', k, e)
json.dump(sorted(f[:-4] for f in os.listdir(OUT) if f.endswith('.owm')), open(OUT + '/index.json', 'w'))

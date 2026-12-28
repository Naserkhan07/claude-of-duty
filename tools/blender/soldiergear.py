# The first set of soldiers' gear, run by soldiers.py once the bodies are done.
from gearlib import *
PART.update({p['name']: p for p in parts})

# ---- skulls, projected from the front ----
def skull_uv(T): return np.stack([(T[..., 0] + .1) / .2, (1.76 - T[..., 1]) / .25], -1)
bump = lambda v, w: np.exp(-(v / w) ** 2)
def relief(X, Y):
    ax = np.abs(X); eye = np.sqrt(((ax - .034) / .024) ** 2 + ((Y - 1.647 + ax * .10) / .019) ** 2); r = .0055 * bump(Y - (1.676 - ax * .16), .009) * (ax < .075) - .004 * np.clip(1.5 - eye, 0, 1)
    r += .0065 * bump(ax - .055, .016) * bump(Y - 1.617, .011) - .005 * bump(ax - .062, .016) * bump(Y - 1.578, .018) + .004 * bump(X, .007) * bump(Y - 1.648, .014); nose = np.clip(1 - np.maximum(ax / np.maximum((1.632 - Y) * .50, 1e-4), np.abs(Y - 1.614) / .017), 0, 1) * (Y < 1.632)
    r -= .006 * np.minimum(1, nose * 4); jaw = (Y < 1.590) & (Y > 1.524) & (ax < .052); r += np.where(jaw, .003 * (1 - (ax / .052) ** 4), 0); r -= np.where(jaw, .0018 * bump(((X / .0118) % 1) - .5, .13) + .003 * bump(Y - 1.557 + ax * .06, .0022), 0); return r
_, sx, sy, sn = TILES['skull']; v, u = np.mgrid[0:sn, 0:sn] / sn; X = u * .2 - .1; Y = 1.76 - v * .25; ax = np.abs(X); fz = sum(np.sin(X * a + Y * b + c) for a, b, c in ((90, 140, 1), (210, -160, 2), (-330, 270, 4), (520, 610, 0), (900, -700, 3), (1500, 1300, 5))) / 6
def smooth(a, n):
    for _ in range(n): a = (a + np.roll(a, 1, 0) + np.roll(a, -1, 0) + np.roll(a, 1, 1) + np.roll(a, -1, 1)) / 5
    return a
grit = smooth(rng.random((sn, sn)), 2); grit = (grit - grit.min()) / np.ptp(grit); blot = smooth(rng.random((sn // 16, sn // 16)), 1).repeat(16, 0).repeat(16, 1); blot = smooth(blot, 40); blot = (blot - blot.min()) / np.ptp(blot)
h = relief(X, Y); cav = np.clip((smooth(h, 60) - h) * 260, 0, 1.4)  # dirt gathers in the hollows
crack = sum(np.abs(X - x0 - (Y - y0) * k - .0018 * np.sin(Y * 420 + x0 * 99) - .0009 * np.sin(Y * 1300)) < .00055 for x0, y0, k in ((.021, 1.70, .5), (.026, 1.71, -.35), (-.058, 1.69, .8))) * (Y > 1.675); teethline = (Y < 1.590) & (Y > 1.524) & (ax < .052) & ((np.abs(((X / .0118) % 1) - .5) < .07) | (np.abs(Y - 1.557 + ax * .06) < .0016))
eye = ((ax - .034) / .024) ** 2 + ((Y - 1.647 + ax * .10) / .019) ** 2; socket = np.clip((1.9 - eye) * 1.2, 0, 1); hole = (h < -.0035) & (ax < .012) & (Y < 1.632) & (Y > 1.596)
bone = (.74 + fz * .05 + (grit - .5) * .10) * (1 - .62 * cav) * (1 - .30 * blot) * (1 - .88 * socket); bone[hole] = .02; bone[crack > 0] *= .22; bone[teethline] *= .16; worn = (grit > .70) & (blot > .55); bone[worn] *= .45
bone = np.clip(bone, 0, 1); tilt = np.stack([np.ones_like(bone), .955 - .05 * cav - .03 * blot, .85 - .13 * cav - .08 * blot], 2); hh = h * 420 - (crack > 0) * .8 - teethline * .9 + grit * 1.1 - worn * .5; gx = (np.roll(hh, -1, 1) - np.roll(hh, 1, 1)); gy = (np.roll(hh, -1, 0) - np.roll(hh, 1, 0)); NM = np.stack([-gx, gy, np.ones_like(gx) * 1.6], 2); NM /= np.linalg.norm(NM, axis=2, keepdims=True)
sheets[0][0][sy:sy + sn, sx:sx + sn] = np.clip(np.sqrt(bone[..., None]) * tilt, 0, 1); sheets[0][1][sy:sy + sn, sx:sx + sn] = NM * .5 + .5; sheets[0][2][sy:sy + sn, sx:sx + sn] = np.stack([1 - cav * .4, .50 + blot * .25 + (grit - .5) * .2, bone * 0], 2)
hole_ = lambda p: np.sqrt(((np.abs(p[:, 0]) - .034) / .0225) ** 2 + ((p[:, 1] - 1.647 + np.abs(p[:, 0]) * .10) / .0145) ** 2) - 1

T = split4(faces('balaclava', lambda c: (c[:, 1] > 1.50) & (c[:, 1] < 1.77) & (c[:, 2] > .0), .0085))
T = clip(T, lambda p: p[:, 2] - .022 - .9 * np.maximum(0, 1.60 - p[:, 1])); T = clip(T, lambda p: 1.748 - p[:, 1] - .012 * np.sin(np.abs(p[:, 0]) * 40)); T = clip(T, lambda p: p[:, 1] - 1.518); T = clip(T, hole_)
q = T.reshape(-1, 3); r_ = relief(q[:, 0], q[:, 1]); d_ = (q - [0, 1.63, -.03]) * [1, .15, 1]; T = (q + d_ / np.linalg.norm(d_, axis=1, keepdims=True) * r_[:, None]).reshape(-1, 3, 3)
G_ = Gear('skullmask', 'skull'); G_.tris(T, WHITE, 'Head', skull_uv(T)); R_ = rim(T, .007); G_.tris(R_, WHITE * [.35, .33, .3, 1], 'Head', skull_uv(R_)); G_.grid(lambda u, v: ((lambda a: (math.sin(a) * .098, 1.655 + (v - .5) * .022, .006 + math.cos(a) * .108))(1.45 + u * 3.38)), 18, 1, STRAP, 'Head', two=True); G_.done()
T = split4(faces('balaclava', lambda c: (c[:, 2] > .0) & (c[:, 1] > 1.50) & (c[:, 1] < 1.77), .0012)); T = clip(clip(T, lambda p: p[:, 2] - .02), lambda p: 1.75 - p[:, 1])
G_ = Gear('skullprint', 'skull'); G_.tris(T, WHITE, 'Head', skull_uv(T)); G_.done()

# ---- hats ----
G_ = Gear('beanie', 'weave', 7); G_.tris(faces('balaclava', lambda c: c[:, 1] > 1.70 - c[:, 2] * .12, .012), TINT, 'Head'); G_.tris(faces('balaclava', lambda c: (c[:, 1] > 1.685 - c[:, 2] * .12) & (c[:, 1] < 1.735 - c[:, 2] * .12), .019), TINT * [.86, .86, .86, 1], 'Head'); G_.done()
G_ = Gear('cap', 'weave', 7); G_.tris(faces('balaclava', lambda c: c[:, 1] > 1.70, .014), TINT, 'Head')
def brim(u, v): a = (u - .5) * 2.3; r = v * .075; return (math.sin(a) * (.09 + r * .55), 1.713 - v * .016 - abs(u - .5) ** 2 * .06, .02 + math.cos(a) * (.098 + r) + .012)
G_.grid(brim, 14, 3, TINT * [.9, .9, .9, 1], 'Head', two=True); G_.ball((0, 1.794, .025), (.007, .005, .007), TINT, 'Head', seg=8); G_.done()
G_ = Gear('headset'); s_ = 1
for s_ in (-1, 1):
    G_.box((s_ * .104, 1.648, -.004), (.034, .082, .062), DARK, 'Head', bevel=.014); G_.box((s_ * .124, 1.65, -.004), (.014, .058, .042), TINT, 'Head', bevel=.006)
G_.grid(lambda u, v: (math.cos(math.pi * u) * .108, 1.69 + math.sin(math.pi * u) * .112, -.014 + v * .024), 16, 1, DARK, 'Head', two=True)
G_.rod((.112, 1.622, .02), (.075, 1.572, .128), .0035, BLACK, 'Head', seg=6); G_.box((.066, 1.568, .137), (.026, .013, .013), BLACK, 'Head', bevel=.005); G_.done()

# ---- eyes and faces ----
G_ = Gear('shades'); G_.grid(lens(.013, .042, 1.650, .13), 18, 3, paint('#0a0b0d'), 'Head'); G_.grid(lens(.0145, .007, 1.671), 18, 1, BLACK, 'Head', two=True)
for s_ in (-1, 1): G_.box((s_ * .094, 1.664, .035), (.005, .009, .075), BLACK, 'Head', rot=(0, s_ * 5, 0), bevel=.002, seg=1)
G_.done()
G_ = Gear('goggles'); G_.grid(lens(.022, .066, 1.655), 18, 4, paint('#c4682a', True), 'Head'); 
for dy in (-.035, .035): G_.grid(lens(.024, .012, 1.655 + dy), 18, 1, BLACK, 'Head', two=True)
G_.grid(lambda u, v: ((lambda a: (math.sin(a) * .102, 1.655 + (v - .5) * .034, math.cos(a) * -.106 + .012))((u - .5) * 3.5)), 16, 1, STRAP, 'Head', two=True); G_.done()
def fold(P): return .012 + .005 * np.sin(P[:, 1] * 190 + P[:, 0] * 60) + .003 * np.sin(P[:, 0] * 160 + P[:, 2] * 90)
G_ = Gear('bandana', 'weave', 7); G_.tris(faces('balaclava', lambda c: (c[:, 1] < 1.628 - (c[:, 2] < .04) * .02) & (c[:, 1] > 1.48), fold), TINT, 'Head')
def drape(u, v): a = (u - .5) * 2.0; k = (1 - abs(u - .5) * 2) ** .8; return (math.sin(a) * (.088 + v * .05), 1.545 - v * (.03 + .13 * k), .03 + math.cos(a) * (.115 + v * .045) + .004 * math.sin(u * 40 + v * 6))
G_.grid(drape, 20, 6, TINT, {'Head': .4, 'Spine2': .6}, two=True); G_.done()
def ring(y, rx, rz, t, cz, tw):
    def f(u, v):
        a, b = u * 2 * math.pi, -v * 2 * math.pi; k = 1 + .17 * math.sin(a * 3 + tw) + .10 * math.sin(a * 7 + b * 2 + tw); r = t * k
        return (math.sin(a) * (rx + math.cos(b) * r), y + math.sin(b) * r * 1.15 + .012 * math.sin(a * 2 + tw) + .018 * -math.cos(a), cz + math.cos(a) * (rz + math.cos(b) * r))
    return f
G_ = Gear('scarf', 'weave', 7); N1 = {'Neck': .5, 'Spine2': .5}
G_.grid(ring(1.497, .098, .098, .036, .008, 0), 26, 8, TINT, N1); G_.grid(ring(1.542, .088, .090, .027, .014, 2), 24, 7, TINT * [.93, .93, .93, 1], N1)
G_.done()

# ---- hood: the hazard suit's own, on its own ----
p = PART['suit']; hd = NAMES.index('Head'); nk = NAMES.index('Neck'); w = ((p['ji'] == hd) * p['jw'] + (p['ji'] == nk) * p['jw']).sum(1) / 255
for part_, keep in (('hood', lambda q: q.min(1) > .35),):
    lods = [I[keep(w[I])] for I in p['lods']]; use = np.unique(np.concatenate([l.ravel() for l in lods])); re_ = np.full(len(w), -1); re_[use] = np.arange(len(use))
    e = {k: p[k][use] for k in ('pos', 'nrm', 'uv', 'ji', 'jw')}; parts.append(dict(e, name=part_, mat=1, col=None, lods=[re_[l] for l in lods], extra=dict(tile='suit', body='gear'))); print('PART', part_, [len(l) for l in lods])

# ---- strips of burlap: a sniper's suit ----
G_ = Gear('ghillie', 'net', 6)
def strips(src, keep, bones, count, length):
    p = PART[src]; I = p['lods'][0]; Q = p['pos'][I]; ok = keep(Q.mean(1)); Q = Q[ok]; NN = p['nrm'][I][ok].mean(1); a = np.linalg.norm(np.cross(Q[:, 1] - Q[:, 0], Q[:, 2] - Q[:, 0]), axis=1); pick = rng.choice(len(Q), count, p=a / a.sum())
    for t in pick:
        k = rng.dirichlet((1, 1, 1)); c = k @ Q[t] + NN[t] * .012; d = unit(np.array([rng.normal(0, .5), -1.1, rng.normal(0, .5)]) + NN[t] * .55); s_ = unit(np.cross(d, NN[t] + rng.normal(0, .3, 3))) * rng.uniform(.007, .015); L = length * rng.uniform(.6, 1.4); e = c + d * L + NN[t] * .01
        g = rng.uniform(.55, 1.15); G_.tris([[c - s_, e, c + s_], [c - s_, c + s_, e]], np.r_[np.clip(TINT[:3] * g * [1, rng.uniform(.93, 1.05), rng.uniform(.8, 1)], 0, 1), 1], bones)
strips('balaclava', lambda c: (c[:, 1] > 1.66) | (c[:, 2] < .02), 'Head', 260, .09)
strips('jacket', lambda c: (c[:, 1] > 1.36) & (np.abs(c[:, 0]) < .16), 'Spine2', 240, .14); strips('vest43', lambda c: (c[:, 2] < 0) & (c[:, 1] > 1.1), 'Spine1', 220, .15)
strips('jacket', lambda c: c[:, 0] < -.17, 'UpperArmR', 120, .11); strips('jacket', lambda c: (c[:, 0] > .15) & (c[:, 1] > 1.25), 'UpperArmL', 120, .11); G_.done(far=.5)

# ---- packs ----
G_ = Gear('pack', 'weave', 5); B = 'Spine1'; Z = -.30
G_.box((0, 1.27, Z), (.32, .44, .20), TINT, B, bevel=.05, seg=3, taper=.9); G_.box((0, 1.20, Z - .125), (.25, .22, .08), TINT * [.94, .94, .94, 1], B, bevel=.03); G_.box((0, 1.40, Z - .105), (.22, .11, .06), TINT, B, bevel=.025)
for s_ in (-1, 1): G_.box((s_ * .185, 1.19, Z), (.07, .23, .13), TINT * [.92, .92, .92, 1], B, bevel=.028); G_.box((s_ * .09, 1.27, Z - .108), (.022, .42, .012), STRAP, B, bevel=.003, seg=1); G_.box((s_ * .09, 1.31, Z - .172), (.03, .022, .012), BLACK, B, bevel=.003, seg=1)
G_.rod((-.19, 1.515, Z - .01), (.19, 1.515, Z - .01), .052, TINT * [.85, .85, .85, 1], B, seg=14)
for s_ in (-1, 1): G_.rod((s_ * .11, 1.515, Z - .01), (s_ * .135, 1.515, Z - .01), .055, STRAP, B, seg=14)
G_.done()
G_ = Gear('radiopack', 'hard', 5); G_.box((0, 1.27, Z), (.31, .42, .15), TINT, B, bevel=.018)
for s_ in (-1, 1): G_.rod((s_ * .17, 1.02, Z - .03), (s_ * .17, 1.56, Z - .03), .011, STEEL, B, seg=8)
for y in (1.05, 1.27, 1.53): G_.rod((-.17, y, Z - .06), (.17, y, Z - .06), .009, STEEL, B, seg=8)
G_.box((-.06, 1.36, Z - .085), (.14, .15, .03), DARK, B, bevel=.006); G_.box((.08, 1.36, Z - .085), (.09, .15, .03), BLACK, B, bevel=.006)
for i in range(3): G_.rod((.06 + i * .022, 1.33, Z - .10), (.06 + i * .022, 1.33, Z - .115), .008, STEEL, B, seg=8)
G_.box((0, 1.15, Z - .085), (.27, .16, .05), TINT * [.9, .9, .9, 1], B, bevel=.014); G_.rod((-.13, 1.46, Z), (-.15, 2.12, Z - .05), .0045, BLACK, B, .002, 6); G_.rod((.12, 1.46, Z), (.13, 1.86, Z - .02), .006, BLACK, B, .003, 6); G_.done()

# ---- heavy armour: overlapping curved plates with rolled edges ----
G_ = Gear('armour', 'hard', 4); plate_on = plate; plate = lambda *a, **k: plate_on(G_, *a, **k)
def front(y0, y1, rx, rz, arc, ridge=0, top=1, z0=0): return lambda u, v: (lambda t, k: (math.sin(t) * rx * k, y0 + (y1 - y0) * v, z0 + math.cos(t) * rz + ridge * math.exp(-(t / .2) ** 2)))((u - .5) * arc, 1 + (top - 1) * v)
bolt = lambda p, n, b: G_.rod(np.array(p) - np.array(n) * .004, np.array(p) + np.array(n) * .007, .0075, STEEL, b, .006, 8)
plate(front(1.235, 1.475, .185, .205, 1.75, .012, .82), TINT, 'Spine2', .018, .26, 14, 8)
for i, (y, bn) in enumerate(((1.175, 'Spine1'), (1.115, 'Spine1'), (1.055, 'Spine'))): plate(front(y - .012, y + .068, .186 - i * .004, .203 - i * .006, 1.7, .006), TINT * [.93, .93, .93, 1], bn, .013, .30, 12, 5)
plate(lambda u, v: ((u - .5) * (.10 + .15 * v), .80 + .215 * v, .158 + .022 * math.cos((u - .5) * 3) + .012 * v), TINT * [.9, .9, .9, 1], 'Hips', .013, .35, 10, 6)
plate(lambda u, v: (lambda t: (math.sin(t) * .185, 1.16 + .32 * v, -.03 - math.cos(t) * .20))((u - .5) * 1.6), TINT * [.9, .9, .9, 1], 'Spine2', .016, .2, 12, 6)
for s_ in (-1, 1):
    for y in (1.27, 1.43): bolt((s_ * .115, y, .182), (s_ * .3, 0, .95), 'Spine2')
    G_.box((s_ * .105, 1.485, .10), (.045, .02, .17), STRAP, 'Spine2', rot=(24, 0, 0), bevel=.006, seg=1); G_.box((s_ * .108, 1.482, .165), (.052, .014, .03), STEEL, 'Spine2', rot=(50, 0, 0), bevel=.004, seg=1)
for b, s_ in (('R', -1), ('L', 1)):
    sh, el, wr_ = TP['UpperArm' + b], TP['Forearm' + b], TP['Hand' + b]; UL, L_, FT = TP['UpLeg' + b], TP['Leg' + b], TP['Foot' + b]; out = np.array([s_ * 1.0, .55, .25])
    for i in range(3): plate(limb(sh, el, out, .100 - i * .005, -.24 + i * .23, .10 + i * .23, 2.5, 0, .022), TINT * ([1, 1, 1, 1] if i == 0 else [.92, .92, .92, 1]), 'UpperArm' + b, .013, .30, 12, 5)
    plate(limb(el, wr_, out, .062, .12, .72, 2.4, .004, -.008), TINT * [.95, .95, .95, 1], 'Forearm' + b, .010, .25, 10, 6)
    fr = np.array([s_ * .55, 0, 1.0]); plate(limb(UL, L_, fr, .112, .12, .66, 2.3, .006, -.022), TINT, 'UpLeg' + b, .014, .24, 12, 8); plate(limb(UL, L_, fr, .098, .60, .80, 2.1, 0, -.01), TINT * [.9, .9, .9, 1], 'UpLeg' + b, .012, .3, 10, 5)
    G_.ball(L_ + [s_ * .008, .0, .040], (.060, .074, .050), DARK, 'Leg' + b, keep=lambda q: q.z > -.1); plate(limb(L_, FT, np.array([s_ * .2, 0, 1.0]), .083, -.10, .10, 1.9, .010, -.004), TINT, 'Leg' + b, .012, .4, 10, 5); plate(limb(L_, FT, np.array([s_ * .2, 0, 1.0]), .078, .13, .80, 2.1, .011, -.014), TINT, 'Leg' + b, .012, .22, 10, 8)
    for a_, b_, k, R_, bn in ((UL, L_, .26, .108, 'UpLeg'), (UL, L_, .52, .101, 'UpLeg'), (L_, FT, .30, .076, 'Leg'), (L_, FT, .62, .071, 'Leg')):
        d_ = unit(b_ - a_); f_ = unit(np.cross(d_, [1, 0, 0])); k_ = np.cross(d_, f_); c_ = a_ + (b_ - a_) * k; G_.grid(lambda u, v: c_ + d_ * (v - .5) * .032 + (f_ * math.cos(u * 6.283) + k_ * math.sin(u * 6.283)) * R_, 20, 1, STRAP, bn + b, two=True)
plate(lambda u, v: (lambda t: (math.sin(t) * (.122 + v * .034), 1.475 + v * .085 - .02 * math.cos(t), .012 + math.cos(t) * (.134 + v * .03)))((u - .5) * 6.0), TINT, 'Spine2', .012, .3, 26, 5); G_.done(far=.16)
G_ = Gear('heavyhelm', 'hard', 5); c0 = (0, 1.665, .012)
G_.ball(c0, (.128, .146, .150), TINT, 'Head', keep=lambda q: q.y > -.62, seg=24)
def face_(u, v, o=0): a, e = (u - .5) * 2.1, -.50 + v * .86; return (math.sin(a) * math.cos(e) * (.130 + o), 1.665 + math.sin(e) * (.148 + o), .012 + math.cos(a) * math.cos(e) * (.152 + o))
G_.grid(lambda u, v: face_(.06 + u * .88, .08 + v * .84, .003), 18, 8, paint('#0b0f12'), 'Head')
for v0 in (0, .92): G_.grid(lambda u, v, w=v0: face_(u, w + v * .08, .009), 18, 1, TINT * [.8, .8, .8, 1], 'Head', two=True)
for u0 in (0, .94): G_.grid(lambda u, v, w=u0: face_(w + u * .06, v, .009), 1, 8, TINT * [.8, .8, .8, 1], 'Head', two=True)
G_.grid(lambda u, v: ((lambda a: (math.sin(a) * .134, 1.545 + v * .055 - (1 - abs(u - .5) * 2) * .012, .012 + math.cos(a) * .158))((u - .5) * 2.5)), 14, 2, TINT * [.88, .88, .88, 1], 'Head', two=True)
for s_ in (-1, 1): G_.box((s_ * .128, 1.665, .01), (.02, .06, .06), DARK, 'Head', bevel=.008)
G_.box((0, 1.79, .06), (.05, .02, .13), TINT * [.85, .85, .85, 1], 'Head', rot=(24, 0, 0), bevel=.007); G_.done()
G_ = Gear('visor'); G_.grid(lens(.030, .046, 1.652), 20, 3, paint('#20e0ff', True) * [1.35, 1.35, 1.35, 1], 'Head'); 
for dy in (-.027, .027): G_.grid(lens(.031, .009, 1.652 + dy), 20, 1, BLACK, 'Head', two=True)
G_.done()

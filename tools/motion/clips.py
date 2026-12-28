"""Every body animation in the game, made with MotionBricks from the key poses below.
  python -I tools/motion/clips.py <onnxruntime dir> <soma_fp16.onnx> <out dir> [preview.png] [clip,clip] [kimodo clip dir]
With a list of clips, only those are made and put in with the ones already there.
Writes motion.bin + motion.json: per clip the turns of 18 joints, the hips and both wrists, 30 per second."""
import sys, os; sys.path[:0] = [sys.argv[1], os.path.dirname(os.path.abspath(__file__))]
import json, zlib, struct, numpy as np; from mb import *
HERE = os.path.dirname(os.path.abspath(__file__)); k = Soma(HERE + '/soma.json'); MODEL, OUT = sys.argv[2:4]; PREVIEW = sys.argv[4] if len(sys.argv) > 4 else None; ONLY = sys.argv[5].split(',') if len(sys.argv) > 5 and sys.argv[5] else None; KIMODO = sys.argv[6] if len(sys.argv) > 6 else None; b = Bricks(MODEL, k)
def mix(*ds):
    r = {}
    for d in ds:
        for n, e in d.items(): r[n] = tuple(np.add(r.get(n, (0, 0, 0)), e))
    return r
def mirror(d): return {(n.replace('Left', 'Right') if 'Left' in n else n.replace('Right', 'Left')): (e[0], -e[1], -e[2]) for n, e in d.items()}
def leg(s, thigh, knee, foot=0, out=0, turn=0): g = -1 if s == 'Left' else 1; return {s + 'Leg': (-thigh, g * -turn, g * out), s + 'Shin': (knee, 0, 0), s + 'Foot': (foot, 0, 0)}
def legs(tl, kl, tr, kr, fl=None, fr=None, out=0): return {**leg('Left', tl, kl, (tl - kl) if fl is None else fl, out), **leg('Right', tr, kr, (tr - kr) if fr is None else fr, out)}
def arm(s, fwd, out, elbow, twist=0): g = -1 if s == 'Left' else 1; return {s + 'Arm': (-fwd, g * -twist, g * (out - 38)), s + 'ForeArm': (-elbow, 0, 0)}   # out 0 = hanging down
def arms(fwd, out, elbow, twist=0): return {**arm('Left', fwd, out, elbow, twist), **arm('Right', fwd, out, elbow, twist)}
def back(x, y=0, z=0): return {'Spine1': (x * .3, y * .3, z * .3), 'Spine2': (x * .35, y * .3, z * .35), 'Chest': (x * .35, y * .4, z * .35)}
def head(x, y=0, z=0): return {'Neck1': (x * .3, y * .3, z * .3), 'Head': (x * .7, y * .7, z * .7)}
GUN = {**arm('Left', 62, 10, 52, -28), **arm('Right', 28, 12, 88, 24)}; HANG = arms(4, 9, 14)
STAND = mix(legs(5, 9, -3, 6, out=5), back(4), head(-2)); READY = mix(legs(13, 22, -6, 20, out=7), back(11), head(-8), GUN)
CROUCH = mix(legs(66, 98, 20, 112, -30, 34, out=8), back(20), head(-14), GUN)
clips = {}
def poses(seq):
    """[(turns, dict(at, yaw, hips, lift))] -> (D, P)"""
    return [k.pose(t, **o) for t, o in seq]
def chain(start, keys, pin=True):
    """start pose, then keys (pose, tokens). Every stretch goes on from the last four frames of the one before."""
    mo = [start] * 4
    for tgt, tok in keys: m = b.between(mo[-4:], tgt if isinstance(tgt, list) else [tgt], tok if isinstance(tok, (list, tuple)) else [tok])[0]; mo += m[1:]
    return mo[3:]
def close(m):
    """Make the last frame meet the first: spread the difference over the loop."""
    n = len(m) - 1; d = m[-1][1][0] - m[0][1][0]; h = [mixr(m[-1][0][j].T @ m[0][0][j], 1) for j in range(30)]; r = []
    for f in range(n): w = f / n - .5; D = np.stack([m[f][0][j] @ mixr(h[j], w) for j in range(30)]); y = m[f][1][0] - np.array([0, d[1] * w, 0]); r.append((D, k.world(D, y)))
    return r
def smooth(m, r=1):
    n = len(m); W0 = [.25, .5, .25]; q = []
    for f in range(n): D = np.stack([ortho(sum(w * m[(f + o) % n][0][j] for w, o in zip(W0, (-1, 0, 1)))) for j in range(30)]); q.append((D, k.world(D, m[f][1][0])))
    return q
def loco(name, dirz, cyc, tok, contact, warm=3, up=0, cycles=1, crouch=False):
    """A steady gait: the same foot lands again every `cyc` metres. dirz is the walking direction in degrees from ahead."""
    a = np.radians(dirz); at = lambda i: (np.sin(a) * cyc * i, np.cos(a) * cyc * i); C = lambda i: k.pose(contact, at=at(i), lift=up); st = k.pose(CROUCH if crouch else READY)
    ks = [(C(.55), [8, 9])] + [(C(.55 + i + 1), tok) for i in range(warm)]; mo = chain(st, ks); n = tok * 4 - 7; L = mo[-(n * cycles + 1):]; clips[name] = dict(m=smooth(close(L)), loop=1, dist=cyc * cycles, dir=dirz)
def hold(name, base, vary, tok=12, gun=True, **o):
    """Standing about: from the pose through small shifts and back to it."""
    p = k.pose(base, **o); mo = chain(p, [(k.pose(mix(base, v), **o), tok) for v in vary] + [(p, tok), (k.pose(mix(base, vary[0]), **o), tok)]); n = (tok * 4 - 7); clips[name] = dict(m=close(mo[n:n + n * (len(vary) + 1) + 1]), loop=1, dist=0)
def act(name, keys, start=STAND, so={}, loop=0, **meta): mo = chain(k.pose(start, **so), [(k.pose(t, **o), tok) for t, o, tok in keys]); clips[name] = dict(m=mo, loop=loop, dist=0, **meta)
def cycle(name, keys, start=STAND, so={}, warm=1, **meta):
    """keys go round; the last round is kept."""
    P = [(k.pose(t, **o), tok) for t, o, tok in keys]; mo = chain(k.pose(start, **so), P * (warm + 1)); n = sum(tok * 4 - 7 for _, tok in P); clips[name] = dict(m=smooth(close(mo[-(n + 1):])), loop=1, dist=0, **meta)
want = lambda n: not ONLY or n in ONLY
def make(n, f, *a, **o):
    if want(n): f(n, *a, **o); print(n, len(clips[n]['m']), flush=True)
# ---------------------------------------------------------------- moving, rifle in hand
WC = mix(legs(24, 6, -17, 12, 14, 12, out=3), back(8, 6), head(-6, -5), GUN); RC = mix(legs(44, 42, -20, 28, 8, 20, out=2), back(17, 9), head(-13, -8), GUN); SC = mix(legs(56, 60, -30, 38, 4, 26, out=2), back(24, 12), head(-20, -10), {**arm('Left', 40, 14, 95, -20), **arm('Right', 20, 18, 100, 20)})
make('walk', loco, 0, 1.46, 9, WC); make('walkB', loco, 180, 1.16, 9, mix(legs(-10, 10, 20, 24, 8, 0, out=4), back(9), head(-7), GUN)); make('walkL', loco, 90, 1.10, 9, mix(legs(8, 14, 4, 22, out=15), back(9), head(-7), GUN)); make('walkR', loco, -90, 1.10, 9, mix(legs(4, 22, 8, 14, out=15), back(9), head(-7), GUN))
make('run', loco, 0, 2.75, 7, RC); make('sprint', loco, 0, 3.55, 7, SC); make('runB', loco, 180, 1.55, 7, mix(legs(-8, 20, 24, 36, 8, 0, out=5), back(10), head(-7), GUN)); make('runL', loco, 90, 1.95, 7, mix(legs(12, 26, 4, 36, out=20), back(12), head(-9), GUN)); make('runR', loco, -90, 1.95, 7, mix(legs(4, 36, 12, 26, out=20), back(12), head(-9), GUN))
make('crouchWalk', loco, 0, 1.0, 9, mix(legs(64, 74, 14, 92, 6, 40, out=7), back(27, 6), head(-20, -4), GUN), crouch=True)
make('hurtIdle', hold, mix(legs(30, 46, -2, 34, out=8), back(30, 14, 6), head(-6, -8), GUN), [mix(back(7, -4, 3), head(8)), mix(back(-4, 5), head(-5, 6))])
make('idle', hold, READY, [mix(back(-2, 5, 1.5), head(1, 12), {'Hips': (0, 2, 2)}), mix(back(2.5, -4, -1), head(-2, -14), {'Hips': (0, -2, -2)})]); make('crouchIdle', hold, CROUCH, [mix(back(3, 5), head(-3, 10)), mix(back(-2, -4), head(2, -12))])
make('turn', act, [(mix(legs(34, 52, -4, 18, out=5), back(10, 26), head(-8, 18), GUN), dict(yaw=36), 6), (READY, dict(yaw=80), 6)], start=READY)
# ---------------------------------------------------------------- once: vault, slide, air, landing, hits, reload
V = dict(hips=1.30)
make('vault', act, [(mix(legs(70, 84, -16, 40), back(26), head(-18), arms(70, 20, 20)), dict(at=(0, .55), hips=1.12), 6), (mix(legs(98, 110, 84, 104, -10, -10, out=6), back(30, 0, 8), head(-16), arms(48, 22, 10)), dict(at=(0, 1.15), hips=1.42), 6), (mix(legs(60, 88, 40, 90), back(24), head(-16), GUN), dict(at=(0, 1.95)), 6), (READY, dict(at=(0, 2.4)), 6)], start=READY, travel=1)
SL = mix({'Hips': (-34, 0, 0)}, leg('Left', 50, 14, -8, 4), leg('Right', 42, 126, 26, 22), back(36), head(-4), GUN); make('slide', act, [(SL, dict(at=(0, .8), hips=.36), 6), (mix(SL, back(3, 3), head(-2)), dict(at=(0, 1.0), hips=.34), 7)], start=mix(legs(50, 60, 10, 70, out=5), back(26), head(-16), GUN), hold=.45)
AIRP = mix(legs(52, 74, 14, 58, -12, 24, out=4), back(12), head(-8), GUN); make('air', act, [(mix(legs(30, 40, -10, 30, 10, 34), back(8), head(-10), GUN), dict(hips=1.22), 6), (AIRP, dict(hips=1.36), 6), (mix(AIRP, legs(6, 10, 8, 6)), dict(hips=1.34), 8)], start=mix(legs(46, 80, 40, 80), back(28), head(-18), GUN), hold=.5)
make('land', act, [(mix(legs(74, 116, 58, 108, out=8), back(40), head(-26), arms(40, 26, 50)), {}, 6), (READY, {}, 8)], start=mix(legs(24, 34, 10, 30), back(8), GUN), so=dict(hips=1.12))
for n, t in (('hitFront', mix(back(-22, 10), head(18, 8), legs(-4, 24, 16, 30))), ('hitLeft', mix(back(-6, -26, 20), head(6, -16, 10), legs(2, 30, 4, 16))), ('hitRight', mix(back(-6, 26, -20), head(6, 16, -10), legs(4, 16, 2, 30))), ('hitLegs', mix(back(26, 8), head(-8), legs(34, 58, 0, 62)))): make(n, act, [(mix(READY, t), {}, 6), (READY, {}, 7)], start=READY)
make('reload', act, [(mix(READY, back(4, -16), head(16, 14), arm('Left', -50, 6, 40)), {}, 8), (mix(READY, back(5, -12), head(18, 10), arm('Left', -14, 0, 24)), {}, 8), (READY, {}, 8)], start=READY)
# ---------------------------------------------------------------- the drop
FF = mix(legs(-12, 52, -12, 52, 34, 34, out=20), back(-20), head(-32), arms(8, 96, 62)); fl = [mix(FF, back(5, 0, 6), legs(8, 8, -4, -6), arms(6, 8, -8)), mix(FF, back(-4, 0, -6), legs(-4, -6, 8, 8), arms(-6, -8, 8))]
make('freefall', cycle, [(t, dict(hips=1.6), 7) for t in fl], start=FF, so=dict(hips=1.6)); DV = mix(legs(2, 6, -2, 8, 40, 40, out=3), back(-4), head(-16), arms(-16, 14, 10)); make('dive', cycle, [(mix(DV, back(2, 0, 3), legs(3, 4, -3, 0)), dict(hips=1.6), 7), (mix(DV, back(-2, 0, -3), legs(-3, 0, 3, 4)), dict(hips=1.6), 7)], start=DV, so=dict(hips=1.6))
CH = mix(legs(28, 40, 14, 30, 20, 20, out=6), back(2), head(8), arms(150, 18, 40)); make('chute', cycle, [(mix(CH, {'Hips': (-10, 0, 4)}, legs(10, 0, 6, 0)), dict(hips=1.5), 12), (mix(CH, {'Hips': (8, 0, -4)}, legs(-8, 6, -10, 8)), dict(hips=1.5), 12)], start=CH, so=dict(hips=1.5))
# lying down and sitting: the game tips or seats the whole body, so these are made upright
PR = lambda q: mix(legs(4 + 15 * (q > 0), 8 + 36 * (q > 0), 4 + 15 * (q < 0), 8 + 36 * (q < 0), 38, 38, out=11), {'Hips': (0, 0, 5 * q)}, back(-9), head(-46), GUN); make('crawl', cycle, [(PR(1), dict(hips=1.0), 7), (PR(-1), dict(hips=1.0), 7)], start=PR(1), so=dict(hips=1.0)); make('prone', hold, PR(0), [mix(back(1, 2), head(2, 6)), mix(back(-1, -2), head(-2, -6))], hips=1.0)
DR = mix({'Hips': (-8, 0, 0)}, legs(82, 66, 82, 66, 4, 4, out=7), back(5), head(-2), {**arm('Left', 52, 14, 34, -10), **arm('Right', 52, 14, 34, 10)}); make('drive', hold, DR, [mix(back(1.5, 3, 2), head(0, 14)), mix(back(-1, -3, -2), head(-1, -12))], hips=.998); QB = mix(legs(70, 92, 70, 92, 6, 6, out=24), back(28), head(-22), {**arm('Left', 46, 34, 30, -8), **arm('Right', 46, 34, 30, 8)}); make('ride', hold, QB, [mix(back(3, 2, 3), head(-2, 8)), mix(back(-2, -2, -3), head(1, -8))], hips=.998)
# ---------------------------------------------------------------- emotes and the lobby
SA = {'RightArm': (-26, 0, 46), 'RightForeArm': (-6, 0, 142), **arm('Left', 2, 7, 8)}; make('salute', act, [(mix(STAND, back(-7), head(2), SA), {}, 7), (mix(STAND, back(-7), head(2), SA), {}, 10), (mix(STAND, HANG), {}, 8)], start=mix(STAND, HANG))
wv = lambda s: mix(STAND, back(0, 0, 5 * s), head(-4, 0, -4 * s), arm('Left', 4, 8, 14), {'RightArm': (-20, 0, 112), 'RightForeArm': (-30, 0, 24 * s)}); make('wave', act, [(wv(1), {}, 7), (wv(-1), {}, 6), (wv(1), {}, 6), (wv(-1), {}, 6), (mix(STAND, HANG), {}, 8)], start=mix(STAND, HANG))
cl = lambda c: mix(STAND, back(6), head(4), {**arm('Left', 26, 10 if c else 20, 0), **arm('Right', 26, 10 if c else 20, 0), 'LeftForeArm': (-88, -34 if c else 4, 0), 'RightForeArm': (-88, 34 if c else -4, 0)}); make('clap', cycle, [(cl(1), {}, 6), (cl(0), {}, 6)], start=cl(0))
gr = lambda s: mix(legs(30, 50, 12, 34, out=11) if s > 0 else legs(12, 34, 30, 50, out=11), {'Hips': (0, 16 * s, 9 * s)}, back(12, -24 * s, -12 * s), head(-4, 16 * s), {**arm('Left', 34 + 26 * s, 26, 96), **arm('Right', 34 - 26 * s, 26, 96)}); make('groove', cycle, [(gr(1), dict(at=(.07, 0)), 6), (gr(-1), dict(at=(-.07, 0)), 6)], start=STAND, warm=2)
sh = lambda s, z: mix(legs(18, 32, 18, 32, out=9), {'Hips': (0, 0, -16 * s)}, back(6, 0, 22 * s), head(-2, 0, -8 * s), {**arm('Left', 26 if z else -22, 16 - 26 * s, 22), **arm('Right', 26 if z else -22, 16 + 26 * s, 22)}); make('shuffle', cycle, [(sh(1, 1), dict(at=(.10, 0)), 6), (sh(-1, 1), dict(at=(-.10, 0)), 6), (sh(1, 0), dict(at=(.10, 0)), 6), (sh(-1, 0), dict(at=(-.10, 0)), 6)])
FL = {'LeftArm': (0, 0, -52), 'LeftForeArm': (0, 0, -104), 'RightArm': (0, 0, 52), 'RightForeArm': (0, 0, 104)}; make('flex', act, [(mix(STAND, back(-9, 10), head(4, 12), FL), {}, 7), (mix(STAND, back(-13, -8), head(6, -14), FL, {'LeftArm': (0, 0, -8), 'RightArm': (0, 0, 8)}), {}, 9), (mix(STAND, HANG), {}, 8)], start=mix(STAND, HANG))
make('bow', act, [(mix(legs(14, 4, -14, 26), {'Hips': (30, 0, 0)}, leg('Left', 30, 0), leg('Right', 26, 0), back(46), head(24), arm('Right', 40, -18, 74), arm('Left', -34, 44, 8)), {}, 10), (mix(STAND, HANG), {}, 11)], start=mix(STAND, HANG))
PU = lambda d: mix({'Hips': (84 if d else 74, 0, 0)}, legs(0, 2, 0, 2, -52, -52, out=3), back(-2), head(-26), arms(84 if not d else 18, 24 if not d else 48, 4 if not d else 98)); make('pushups', cycle, [(PU(1), dict(hips=.24), 6), (PU(0), dict(hips=.42), 6)], start=PU(0), so=dict(hips=.42))
RI = mix(legs(9, 14, -8, 14, out=9), back(5, -8), head(-3, 6), {**arm('Left', 40, 8, 74, -30), **arm('Right', 16, 14, 84, 20)}); make('lobby', hold, RI, [mix(back(-3, 6, 3), head(2, -16), {'Hips': (0, 0, 4)}), mix(back(2, -5, -2), head(-3, 18), {'Hips': (0, 0, -4)}), mix(back(-2, 2, 2), head(4, 2))], tok=14)
CR = mix(legs(4, 6, -6, 8, out=11), back(-6), head(4), {**arm('Left', 24, 4, 0), **arm('Right', 28, 4, 0), 'LeftForeArm': (-84, -66, 0), 'RightForeArm': (-72, 66, 0)}); make('crossed', hold, CR, [mix(head(-4, 14), {'Hips': (0, 0, 4)}), mix(head(3, -16), {'Hips': (0, 0, -4)})], tok=14)
VI = lambda s: mix(legs(6, 12, 2, 10, out=9), back(-12, 6 * s), head(-14), {'RightArm': (0, 0, 108), 'RightForeArm': (0, 0, 40), **arm('Left', 20, 16, 86)}); make('victory', cycle, [(VI(1), dict(lift=.02), 8), (mix(VI(-1), {'RightArm': (0, 0, -34), 'RightForeArm': (0, 0, 44)}), {}, 8)], start=STAND)
make('defeat', hold, mix(legs(12, 22, 4, 14, out=6), back(30), head(30), arms(12, 6, 10)), [mix(back(-6, 4), head(6, -12)), mix(back(4), head(-4, 10))], tok=14)
# ---------------------------------------------------------------- leaning, diving to the ground, swimming
for n, g in (('leanL', -1), ('leanR', 1)): LN = mix(READY, {'Hips': (0, 0, 7 * g)}, back(2, 0, 25 * g), head(0, 0, -15 * g), legs(8 if g < 0 else 0, 14 if g < 0 else 0, 8 if g > 0 else 0, 14 if g > 0 else 0, out=4)); make(n, act, [(LN, dict(at=(.05 * g, 0)), 8), (LN, dict(at=(.05 * g, 0)), 6)], start=READY)
DD = lambda q: mix(legs(-14 - 6 * q, 16 + 22 * q, -8 + 5 * q, 10 + 8 * q, 34, 34, out=6), back(-16), head(-30), GUN); make('dolphin', act, [(DD(0), dict(hips=1.15), 6), (DD(1), dict(hips=1.1), 6), (mix(PR(0), back(-4)), dict(hips=1.0), 6)], start=mix(legs(40, 60, -20, 30), back(26), head(-20), GUN))
SW = [(mix(legs(2, 6, 2, 6, 42, 42, out=4), back(-6), head(-38), arms(158, 6, 6)), 7), (mix(legs(6, 14, 6, 14, 36, 36, out=6), back(-8), head(-44), arms(96, 62, 22)), 6), (mix(legs(44, 96, 44, 96, 24, 24, out=22), back(-10), head(-50), arms(34, 16, 112)), 6), (mix(legs(24, 34, 24, 34, 10, 10, out=26), back(-6), head(-42), arms(120, 8, 50)), 6)]; make('swim', cycle, [(t, dict(hips=1.0), n) for t, n in SW], start=SW[0][0], so=dict(hips=1.0))
TR = lambda s: mix(legs(38 + 20 * s, 62 + 18 * s, 38 - 20 * s, 62 - 18 * s, 24, 24, out=12), back(8), head(-8), arms(42, 46 + 16 * s, 46)); make('tread', cycle, [(TR(1), dict(hips=1.0), 7), (TR(-1), dict(hips=1.0), 7)], start=TR(1), so=dict(hips=1.0))
# ---------------------------------------------------------------- clips made with NVIDIA Kimodo, from the image-to-3dlab project
if KIMODO:
    import kimodo
    def taken(name, file, a, z, loop=0, **meta):
        m = kimodo.load(f'{KIMODO}/{file}.npz', k)[0][a:z]; o = m[0][1][0] * [1, 0, 1]; m = [(D, P - o) for D, P in m]
        lift = lambda P: max(0, .05 - P[:, 1].min()); m = [(D, P + [0, lift(P), 0]) for D, P in m]; clips[name] = dict(m=smooth(close(m)) if loop else m, loop=loop, dist=0, **meta)
    for a in (('deathBack', 'death', 5, 62), ('deathKnees', 'death_2', 5, 74), ('deathSpin', 'death_2_b', 5, 78), ('deathFall', 'death_b', 5, 62), ('roll', 'roll', 14, 70), ('punch', 'punch_combo_b', 26, 52), ('cheer', 'cheer', 0, 88, 1), ('dance', 'dance', 12, 140, 1), ('robot', 'robot_dance', 0, 176, 1), ('sit', 'sit_b', 4, 90)): make(a[0], lambda n, *b: taken(n, *b), *a[1:])
# ---------------------------------------------------------------- out
USE = 'Hips Spine1 Spine2 Chest Neck2 Head LeftShoulder LeftArm LeftForeArm LeftHand RightShoulder RightArm RightForeArm RightHand LeftLeg LeftShin LeftFoot LeftToeBase RightLeg RightShin RightFoot RightToeBase'.split(); UI = [k.i[n] for n in USE]
def quat(R):
    q = np.empty(4); t = np.trace(R)
    if t > 0: s = np.sqrt(t + 1) * 2; q[:] = (R[2, 1] - R[1, 2]) / s, (R[0, 2] - R[2, 0]) / s, (R[1, 0] - R[0, 1]) / s, s / 4
    else: i = int(np.argmax(np.diag(R))); j, l = (i + 1) % 3, (i + 2) % 3; s = np.sqrt(max(1e-9, 1 + R[i, i] - R[j, j] - R[l, l])) * 2; q[i] = s / 4; q[j] = (R[j, i] + R[i, j]) / s; q[l] = (R[l, i] + R[i, l]) / s; q[3] = (R[l, j] - R[j, l]) / s
    return q / np.linalg.norm(q)
buf = []; info = {}; off = 0
if ONLY: # keep what is there, less what is being made again
    was = json.load(open(OUT + '/motion.json')); raw = np.fromfile(OUT + '/motion.bin', '<i2'); assert was['joints'] == USE
    for n, c in was['clips'].items():
        if n not in clips: a = raw[c['at']:c['at'] + c['frames'] * (len(USE) * 4 + 9)]; c['at'] = off; buf.append(a.tobytes()); info[n] = c; off += a.size
for n, c in clips.items():
    m = c.pop('m'); F = len(m); H = np.array([P[0] for D, P in m]); dr = np.radians(c.pop('dir', 0)); v = np.array([np.sin(dr), 0, np.cos(dr)]) * c['dist'] / F; rows = []
    x0 = np.zeros(3) if c['dist'] == 0 else np.array([(H[f] - v * f)[[0, 2]] for f in range(F)]).mean(0)[[0, 1, 1]] * [1, 0, 1]
    for f, (D, P) in enumerate(m): o = v * f + x0; r = P - o; rows.append(np.r_[np.concatenate([quat(D[j]) for j in UI]) * 32000, (r[0] - k.pos[0]) * 8000, (r[k.i['RightHand']]) * 8000, (r[k.i['LeftHand']]) * 8000])
    a = np.clip(np.round(np.array(rows)), -32767, 32767).astype('<i2'); buf.append(a.tobytes()); info[n] = dict(at=off, frames=F, **c); off += a.size; clips[n]['view'] = [P for D, P in m]
open(OUT + '/motion.bin', 'wb').write(b''.join(buf)); json.dump(dict(joints=USE, clips=info), open(OUT + '/motion.json', 'w'), separators=(',', ':')); print('bytes', off * 2)
if PREVIEW:
    CW, RH, NN = 150, 190, 8; names = list(clips); cols = 2; rowsn = (len(names) + cols - 1) // cols; I = np.full((RH * rowsn, CW * NN * cols, 3), 26, np.uint8)
    def line(x0, y0, x1, y1, c):
        q = int(max(abs(x1 - x0), abs(y1 - y0), 1)); xs = np.linspace(x0, x1, q + 1).round().astype(int); ys = np.linspace(y0, y1, q + 1).round().astype(int); ok = (xs >= 0) & (ys >= 0) & (xs < I.shape[1] - 1) & (ys < I.shape[0] - 1); I[ys[ok], xs[ok]] = c; I[ys[ok] + 1, xs[ok]] = c
    for a, n in enumerate(names):
        V = clips[n]['view']; X0, Y0 = (a % cols) * CW * NN, (a // cols + 1) * RH - 14; line(X0, Y0, X0 + CW * NN - 8, Y0, (70, 70, 70))
        for i in range(NN):
            P = V[int(i * (len(V) - (0 if info[n]['loop'] else 1)) / (NN if info[n]['loop'] else NN - 1))]; ox = X0 + CW * i + CW // 2; c, s = np.cos(.6), np.sin(.6); zc = P[0]
            pr = lambda p: (ox + ((p[2] - zc[2]) * c - (p[0] - zc[0]) * s) * 84, Y0 - p[1] * 84)
            for j in range(1, 30):
                if k.n[j] in ('Jaw', 'LeftEye', 'RightEye'): continue
                line(*pr(P[k.p[j]]), *pr(P[j]), (90, 200, 255) if 'Left' in k.n[j] else (255, 150, 70) if 'Right' in k.n[j] else (230, 230, 230))
    raw = b''.join(b'\0' + r.tobytes() for r in I); ch = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d)); open(PREVIEW, 'wb').write(b'\x89PNG\r\n\x1a\n' + ch(b'IHDR', struct.pack('>IIBBBBB', I.shape[1], I.shape[0], 8, 2, 0, 0, 0)) + ch(b'IDAT', zlib.compress(raw, 6)) + ch(b'IEND', b'')); print('rows', [names[i:i + cols] for i in range(0, len(names), cols)])

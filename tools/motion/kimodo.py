"""Reads a clip made with NVIDIA Kimodo (77-joint SOMA skeleton) onto the 30 joints used here.
Kimodo counts its turns from a T-pose; ours are counted from standing, arms down."""
import numpy as np
HAND = lambda s: [f'{s}Hand'] + [f'{s}Hand{f}{e}' for f, n in (('Thumb', 3), ('Index', 4), ('Middle', 4), ('Ring', 4), ('Pinky', 4)) for e in [*range(1, n + 1), 'End']]
ARM = lambda s: [f'{s}Shoulder', f'{s}Arm', f'{s}ForeArm'] + HAND(s)
LEG = lambda s: [f'{s}{b}' for b in ('Leg', 'Shin', 'Foot', 'ToeBase', 'ToeEnd')]
NAMES = 'Hips Spine1 Spine2 Chest Neck1 Neck2 Head HeadEnd Jaw LeftEye RightEye'.split() + ARM('Left') + ARM('Right') + LEG('Left') + LEG('Right')
NEXT = {'Neck1': 'Neck2', 'Neck2': 'Head', **{s + a: s + b for s in ('Left', 'Right') for a, b in (('Shoulder', 'Arm'), ('Arm', 'ForeArm'), ('ForeArm', 'Hand'), ('Hand', 'HandMiddleEnd'), ('Leg', 'Shin'), ('Shin', 'Foot'), ('Foot', 'ToeBase'))}}
assert len(NAMES) == 77


def turns(q):
    q = q.astype(float); q = q / np.linalg.norm(q, axis=-1, keepdims=True); w, x, y, z = (q[..., i] for i in range(4))
    return np.stack([1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y), 2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x), 2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)], -1).reshape(*q.shape[:-1], 3, 3)


def arc(a, b):
    """The smallest turn that takes direction a to direction b."""
    a = a / np.linalg.norm(a); b = b / np.linalg.norm(b); v = np.cross(a, b); K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3) + K + K @ K / (1 + a @ b)


def load(path, k):
    """[(turns away from standing (30,3,3), joint positions)], 30 a second, starting over the origin and facing ahead; and the largest error in metres."""
    z = np.load(path, allow_pickle=False); at = [NAMES.index(n) for n in k.n]; G = turns(z['quats'])[:, at]; H = z['hips'].astype(float); J = z['joints0'].astype(float)[at]
    fix = [np.eye(3)] * 30
    for a, b in NEXT.items():
        i, c = k.i[a], k.i[b]; fix[i] = arc(k.pos[c] - k.pos[i], G[0, i].T @ (J[c] - J[i]))
    H = (H - [H[0][0], 0, H[0][2]]) * [1, k.pos[0][1] / 1.0, 1]; out = []
    for f in range(len(G)): D = np.stack([G[f, j] @ fix[j] for j in range(30)]); out.append((D, k.world(D, H[f])))
    low = min(P[:, 1].min() for D, P in out[:1]); body = [i for i, n in enumerate(k.n) if n not in ('Jaw', 'LeftEye', 'RightEye') and 'End' not in n]
    return out, np.abs((out[0][1] - out[0][1][0]) - (J - J[0]))[body].max(), low

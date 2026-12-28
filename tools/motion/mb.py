"""MotionBricks, used offline: key poses in, 30 Hz motion out.
Runs NVIDIA's SOMA in-betweening network (ONNX) on the processor. A pose is a set of joint turns,
in degrees about the character's own axes, added to the skeleton's standing pose:
  x  tips the top of a bone forward (a leg swings BACK with +x),  y  turns it to its left,  z  leans it to its right."""
import json, numpy as np, onnxruntime as ort
W = lambda v: np.asarray(v, float)
def rx(a): c, s = np.cos(a), np.sin(a); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
def ry(a): c, s = np.cos(a), np.sin(a); return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
def rz(a): c, s = np.cos(a), np.sin(a); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
def eul(e): x, y, z = np.radians(W(e)); return ry(y) @ rx(x) @ rz(-z)
class Soma:
    def __init__(s, path):
        k = json.load(open(path)); s.n = k['names']; s.p = k['parent']; s.pos = W(k['pos']); s.rot = W(k['rot']); s.i = {n: i for i, n in enumerate(s.n)}; s.foot = [s.i[n] for n in ('LeftFoot', 'LeftToeBase', 'RightFoot', 'RightToeBase')]
    def world(s, D, root):
        """Turns of every joint away from the standing pose (30,3,3) + hips position -> joint positions."""
        P = np.zeros((30, 3)); P[0] = root
        for j in range(1, 30): P[j] = P[s.p[j]] + D[s.p[j]] @ (s.pos[j] - s.pos[s.p[j]])
        return P
    def pose(s, turns, at=(0, 0), yaw=0, lift=0, hips=None):
        """dict joint -> (x,y,z). The hips are lowered until the feet stand on the ground, unless `hips` gives a height."""
        D = np.zeros((30, 3, 3))
        for j in range(30): e = turns.get(s.n[j]); L = np.eye(3) if e is None else eul(e); D[j] = (ry(np.radians(yaw)) if j == 0 else D[s.p[j]]) @ L
        P = s.world(D, (0, 0, 0)); y = hips if hips is not None else max(s.pos[f][1] - P[f][1] for f in s.foot) + lift
        return D, s.world(D, (at[0], y, at[1]))
class Bricks:
    def __init__(b, model, soma):
        o = ort.SessionOptions(); o.intra_op_num_threads = 4; b.s = ort.InferenceSession(model, o, providers=['CPUExecutionProvider']); b.k = soma; b.t = {i.name: i.type for i in b.s.get_inputs()}
    def heading(b, P): r, l = P[b.k.i['RightLeg']], P[b.k.i['LeftLeg']]; a = r - l; f = np.cross((0, 1, 0), (a[0], 0, a[2])); return np.arctan2(f[0], f[2])
    def between(b, ctx, tgt, tokens):
        """ctx: four (D, P) poses 1/30 s apart. tgt: one to four. tokens: allowed lengths, 6..16, each 4 frames. Returns [(D, P)], contacts; frame 0 repeats the last context pose."""
        k = b.k; n = len(tgt); F = list(ctx) + list(tgt) + [tgt[-1]] * (4 - n); a = b.heading(ctx[3][1]) - np.pi / 2; A = ry(a); o = np.array([ctx[3][1][0][0], 0, ctx[3][1][0][2]])
        G = np.zeros((1, 8, 5)); L = np.zeros((1, 8, 4)); X = np.zeros((1, 8, 267)); Q = [(A.T @ (P - o).T).T for D, P in F]; H = [b.heading(q) for q in Q]
        for f in range(8):
            g = f if f == 3 else min(f + 1, 7); q = Q[f]; dh = (H[g] - H[f] + np.pi) % (2 * np.pi) - np.pi
            G[0, f] = [*q[0], np.cos(H[f]), np.sin(H[f])]; L[0, f] = [dh * 30, (Q[g][0][0] - q[0][0]) * 30, (Q[g][0][2] - q[0][2]) * 30, q[0][1]]
            c = q[1:] - [q[0][0], 0, q[0][2]]; R = [A.T @ F[f][0][j] @ k.rot[j] for j in range(30)]; X[0, f] = np.r_[c.ravel(), np.concatenate([np.r_[r[:, 0], r[:, 1]] for r in R])]
        has = np.array([[1] * (4 + n) + [0] * (4 - n)], np.int32); hl = has.copy(); hl[0, 3] = 0; hl[0, 3 + n] = 0; allow = np.array([[1 if t in tokens else 0 for t in range(6, 17)]], np.int32)
        ty = {'tensor(float)': np.float32, 'tensor(float16)': np.float16, 'tensor(int32)': np.int32}
        I = dict(global_root_values=G, has_global_root_values=has, local_root_values=L, has_local_root_values=hl, local_poses=X, has_local_poses=has, allowed_pred_num_tokens=allow)
        M, T = b.s.run(['pred_global_motions', 'pred_num_tokens'], {n: v.astype(ty[b.t[n]]) for n, v in I.items()}); M = M[0].astype(float); m = int(T[0]) * 4 - 6; out = []; con = []
        for f in range(3, 3 + m):
            D = np.zeros((30, 3, 3))
            for j in range(30): x, y = M[f, 92 + j * 6:95 + j * 6], M[f, 95 + j * 6:98 + j * 6]; x = x / np.linalg.norm(x); z = np.cross(x, y); z /= np.linalg.norm(z); D[j] = A @ np.stack([x, np.cross(z, x), z], 1) @ k.rot[j].T
            out.append((D, k.world(D, A @ M[f, :3] + o))); con.append(np.clip(M[f, 362:366], 0, 1))
        return b.pin(out, ctx[3], tgt[0]), np.array(con)
    def pin(b, out, first, last):
        """Slide the small remaining error at both ends out over the whole stretch."""
        m = len(out); k = b.k; r = []
        for f, (D, P) in enumerate(out):
            w = f / (m - 1); E = np.zeros_like(D)
            for j in range(30): E[j] = ortho(D[j] @ mixr(out[0][0][j].T @ first[0][j], 1 - w) @ mixr(out[-1][0][j].T @ last[0][j], w))
            r.append((E, k.world(E, P[0] + (first[1][0] - out[0][1][0]) * (1 - w) + (last[1][0] - out[-1][1][0]) * w)))
        return r
def ortho(m): u, _, v = np.linalg.svd(m); return u @ v
def rotvec(R):
    c = np.clip((np.trace(R) - 1) / 2, -1, 1); a = np.arccos(c); v = np.array([R[2, 1] - R[1, 2], R[0, 2] - R[2, 0], R[1, 0] - R[0, 1]]); n = np.linalg.norm(v); return v / n * a if n > 1e-9 else np.zeros(3)
def fromvec(v):
    a = np.linalg.norm(v)
    if a < 1e-9: return np.eye(3)
    x, y, z = v / a; K = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]]); return np.eye(3) + np.sin(a) * K + (1 - np.cos(a)) * K @ K
mixr = lambda R, w: fromvec(rotvec(ortho(R)) * w)

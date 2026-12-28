"""Compact model file read by src/core/models.js: JSON header, then raw arrays.
Positions are 16-bit inside each part's box; normals, tints and weights are 8-bit."""
import json, numpy as np

def write(path, parts, meta):
    blob = bytearray(); out = []
    def put(a, t):
        while len(blob) % 4: blob.append(0)
        o = len(blob); blob.extend(np.ascontiguousarray(a, dtype=t).tobytes()); return o
    for p in parts:
        P = p['pos']; lo, hi = P.min(0), P.max(0); size = np.maximum(hi - lo, 1e-6)
        e = dict(name=p['name'], mat=p.get('mat', 0), nv=len(P), lo=lo.round(6).tolist(), size=size.round(6).tolist(), **p.get('extra', {}))
        e['pos'] = put(np.round((P - lo) / size * 65535), '<u2')
        e['nrm'] = put(np.round(np.clip(p['nrm'], -1, 1) * 127), 'i1')
        if p.get('uv') is not None: e['uv'] = put(np.round(np.clip(p['uv'], 0, 1) * 65535), '<u2')
        if p.get('col') is not None: e['col'] = put(np.round(np.clip(p['col'], 0, 1) * 255), 'u1')
        if p.get('ji') is not None: e['ji'] = put(p['ji'], 'u1'); e['jw'] = put(p['jw'], 'u1')
        e['lods'] = [[put(ix.ravel(), '<u2'), int(ix.size)] for ix in p['lods']]
        assert len(P) < 65536
        out.append(e)
    h = json.dumps(dict(meta, parts=out), separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4)
    open(path, 'wb').write(b'OWM1' + np.uint32(len(h)).tobytes() + h + bytes(blob))
    return len(h) + len(blob) + 8


def read(path):
    """The parts of a pack as `write` takes them, and its header without them."""
    raw = open(path, 'rb').read(); n = int(np.frombuffer(raw, '<u4', 1, 4)[0]); h = json.loads(raw[8:8 + n]); at = 8 + n; out = []
    get = lambda o, t, c: np.frombuffer(raw, t, c, at + o)
    for e in h.pop('parts'):
        k = e['nv']; p = dict(name=e['name'], mat=e['mat'], pos=np.array(e['lo']) + get(e['pos'], '<u2', k * 3).reshape(-1, 3) / 65535 * np.array(e['size']), nrm=get(e['nrm'], 'i1', k * 3).reshape(-1, 3) / 127)
        p['uv'] = get(e['uv'], '<u2', k * 2).reshape(-1, 2) / 65535 if 'uv' in e else None; p['col'] = get(e['col'], 'u1', k * 4).reshape(-1, 4) / 255 if 'col' in e else None
        if 'ji' in e: p['ji'] = get(e['ji'], 'u1', k * 4).reshape(-1, 4); p['jw'] = get(e['jw'], 'u1', k * 4).reshape(-1, 4)
        p['lods'] = [get(o, '<u2', c).reshape(-1, 3) for o, c in e['lods']]
        p['extra'] = {a: b for a, b in e.items() if a not in ('name', 'mat', 'nv', 'lo', 'size', 'pos', 'nrm', 'uv', 'col', 'ji', 'jw', 'lods')}; out.append(p)
    return out, h

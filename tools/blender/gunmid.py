"""Adds a middle level of detail to public/models/guns.owm for the guns that characters carry: parts named `<part>~`
with points of their own, so nothing has to snap to the full gun's. Run after guns.py:
  bash bl.sh -P tools/blender/gunmid.py -- public/models/guns.owm"""
import sys, os, numpy as np, bpy
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import pack
F = os.path.abspath(sys.argv[-1]); parts, meta = pack.read(F); meta = {k: v for k, v in meta.items() if k != 'parts'}; parts = [p for p in parts if not p['name'].endswith('~')]
BIG = dict(m4_body=4600, aks_body=4600, ak12_body=4600, m4_mag=300, aks_mag=300, ak12_mag=300)
for p in list(parts):
    if p['name'] not in BIG: continue
    T = p['lods'][0].astype(int); key, first, inv = np.unique(np.round(p['pos'] * 2e4).astype(int), axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1)
    t = inv[T]; ok = (t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2]); T, t = T[ok], t[ok]
    me = bpy.data.meshes.new('g'); me.from_pydata(p['pos'][first].tolist(), [], t.tolist()); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); assert len(me.polygons) == len(T)
    ob = bpy.data.objects.new('g', me); bpy.context.scene.collection.objects.link(ob); c = T.ravel()
    me.uv_layers.new(name='uv').data.foreach_set('uv', p['uv'][c].ravel()); me.color_attributes.new('col', 'FLOAT_COLOR', 'CORNER').data.foreach_set('color', p['col'][c].ravel()); me.normals_split_custom_set((p['nrm'][c] / np.linalg.norm(p['nrm'][c], axis=1, keepdims=True).clip(1e-6)).tolist())
    m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = BIG[p['name']] / len(T); m.use_collapse_triangulate = True
    e = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); n = len(e.loops); vi = np.empty(n, int); e.loops.foreach_get('vertex_index', vi); V = np.empty(len(e.vertices) * 3); e.vertices.foreach_get('co', V); V = V.reshape(-1, 3)
    uv = np.empty(n * 2); e.uv_layers[0].data.foreach_get('uv', uv); col = np.empty(n * 4); e.color_attributes['col'].data.foreach_get('color', col); nr = np.empty(n * 3); e.corner_normals.foreach_get('vector', nr); assert all(q.loop_total == 3 for q in e.polygons)
    A = np.c_[V[vi], uv.reshape(-1, 2), nr.reshape(-1, 3), col.reshape(-1, 4)]; _, f, i = np.unique(np.round(A * 2e4).astype(int), axis=0, return_index=True, return_inverse=True); A = A[f]; L = i.reshape(-1, 3)
    parts.append(dict(name=p['name'] + '~', mat=p['mat'], pos=A[:, :3], uv=A[:, 3:5], nrm=A[:, 5:8], col=A[:, 8:12], lods=[L, L], extra=dict(p['extra'], group=p['extra']['group'] + '~'))); print(p['name'], len(T), '->', len(L), 'tris', len(A), 'points')
print(pack.write(F, parts, meta) // 1024, 'kB')

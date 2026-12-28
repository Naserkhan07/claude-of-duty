"""Coarser index lists over the same vertices, so near and far models share one buffer."""
import numpy as np, bpy
from mathutils import kdtree

def islands(F, n):
    """A number for every point, the same for all points that hang together."""
    lab = np.arange(n)
    while True:
        m = np.minimum.reduce([lab[F[:, i]] for i in range(3)]); new = lab.copy()
        for i in range(3): np.minimum.at(new, F[:, i], m)
        new = new[new]
        if (new == lab).all(): return lab
        lab = new

def small(P, uv, F, target):
    """A coarser index list over the same vertices, for bodies far away."""
    if len(F) <= target: return F
    me = bpy.data.meshes.new('m'); me.from_pydata(P.tolist(), [], F.tolist()); ob = bpy.data.objects.new('m', me); bpy.context.scene.collection.objects.link(ob)
    import bmesh
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.to_mesh(me); bm.free()
    m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = target / max(1, len(me.polygons)); m.use_collapse_triangulate = True; e = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); V = np.empty(len(e.vertices) * 3); e.vertices.foreach_get('co', V); V = V.reshape(-1, 3); T = np.array([list(p.vertices) for p in e.polygons if len(p.vertices) == 3])
    # each corner snaps to a real vertex, all three taken from one piece of the texture where that is possible
    lab = islands(F, len(P))
    kd = kdtree.KDTree(len(P)); [kd.insert(p, i) for i, p in enumerate(P)]; kd.balance(); out = []
    near = [kd.find_n(v, 10) for v in V]
    for t in T:
        c = [{lab[i]: (i, d) for _, i, d in reversed(near[v])} for v in t]; same = set(c[0]) & set(c[1]) & set(c[2])
        if not same: continue
        b = min(same, key=lambda l: sum(q[l][1] for q in c)); f = [q[b][0] for q in c]
        if len(set(f)) == 3: out.append(f)
    bpy.data.objects.remove(ob); return np.array(out, int)

"""Shared by attach.py and sidearms.py: gun surfaces, worn edges, screws, rails."""
from hard import *
import hard
pi = math.pi
surf('coat', '#17181a', .46, .35); surf('poly', '#161717', .74); surf('worn', '#4a4d50', .30, .85); surf('polyworn', '#2b2c2d', .52); surf('lens', '#1a0f24', .04, .6); surf('ruby', '#5c0d10', .05, .3); surf('mark', '#b9bab6', .7); surf('brass', '#8d6f35', .35, 1)

def edge(o, w=.0009, seg=1, mat='worn', angle=35):
    """Bevel whose new faces are the metal showing through."""
    bevel(o, w, seg, angle); o.modifiers[-1].material = S[mat][0]; return o
def E(*a, **k): return edge(box(*a, **k))
def screw(x, y, z, r=.0028, axis='X', s=1):
    t = lathe([(-.0004, 0), (-.0004, r), (s * .0012, r), (s * .0012, 0)], 'worn', 12, axis, (x, y, z)); return [t]
def rail(z0, z1, y, w=.0212, mat='coat'):
    n = int(abs(z1 - z0) / .01); return [edge(prism([(-z0, y), (-z1, y), (-z1, y - .003), (-z0, y - .003)], w * .74, mat), .0004)] + [edge(box(w, .0032, .0052, 0, y + .0014, min(z0, z1) + .005 + i * .01, mat), .0006) for i in range(n)]
surf('etch', '#7d8184', .5)
def label(text, size, x, y, z, s=1, mat='etch'):
    """Markings on a flat side (s: +1 right, -1 left), centred, a hair proud of the metal."""
    c = bpy.data.curves.new('t', 'FONT'); c.body = text; c.size = size; c.resolution_u = 1; c.align_x = c.align_y = 'CENTER'; c.space_character = 1.12; o = bpy.data.objects.new('t', c); bpy.context.scene.collection.objects.link(o); bpy.context.view_layer.update()
    bm = bmesh.new(); bm.from_mesh(o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()); bpy.data.objects.remove(o); up = Vector((s, 0, 0)); right = Vector((0, 0, -s)); M = Matrix((right, Vector((0, 1, 0)), up)).transposed().to_4x4(); bm.transform(Matrix.Translation((x + s * .00025, y, z)) @ M)
    q = link(bm, mat); me = q.data
    if me.polygons and sum(p.normal.x * p.area for p in me.polygons) * s < 0: me.flip_normals()
    return q
def front(pts, z0, z1, mat, y=0):
    """Outline seen from the front [(x, y)], extruded from z0 to z1."""
    bm = bmesh.new(); a = [bm.verts.new((x, y + u, z0)) for x, u in pts]; c = [bm.verts.new((x, y + u, z1)) for x, u in pts]; bm.faces.new(a); bm.faces.new(c[::-1])
    for i in range(len(pts)): j = (i + 1) % len(pts); bm.faces.new((a[i], c[i], c[j], a[j]))
    return link(bm, mat)

"""Renders a packed .owm file: blender -b -P preview.py -- <models dir> <out prefix> <filter regex> [lod]"""
import sys, os, json, math, re, numpy as np, bpy
from mathutils import Vector
D, O, F, LOD, *R = sys.argv[sys.argv.index('--') + 1:] + ['0'] ; LOD = int(LOD); D, O = os.path.abspath(D), os.path.abspath(O)
b = open(D + '/soldiers.owm', 'rb').read(); L = int(np.frombuffer(b[4:8], '<u4')[0]); H = json.loads(b[8:8 + L]); B = b[8 + L:]
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; mats = []
for s in range(2):
    m = bpy.data.materials.new('m'); m.use_nodes = True; nt = m.node_tree; bs = nt.nodes['Principled BSDF']
    i = nt.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(f'{D}/soldier{s}_base.webp'); nt.links.new(i.outputs[0], bs.inputs['Base Color'])
    q = nt.nodes.new('ShaderNodeTexImage'); q.image = bpy.data.images.load(f'{D}/soldier{s}_normal.webp'); q.image.colorspace_settings.name = 'Non-Color'; n = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(q.outputs[0], n.inputs[1]); nt.links.new(n.outputs[0], bs.inputs['Normal']); bs.inputs['Roughness'].default_value = .8; mats.append(m)
for p in H['parts']:
    if not re.search(F, p['name'] + '|' + p.get('body', '')): continue
    P = np.frombuffer(B, '<u2', p['nv'] * 3, p['pos']).reshape(-1, 3) / 65535 * p['size'] + p['lo']; U = np.frombuffer(B, '<u2', p['nv'] * 2, p['uv']).reshape(-1, 2) / 65535; o, c = p['lods'][LOD]; I = np.frombuffer(B, '<u2', c, o)
    me = bpy.data.meshes.new(p['name']); me.from_pydata(np.c_[P[:, 0], -P[:, 2], P[:, 1]].tolist(), [], I.reshape(-1, 3).tolist()); u = me.uv_layers.new(); u.data.foreach_set('uv', np.c_[U[I][:, 0], 1 - U[I][:, 1]].ravel()); me.materials.append(mats[p['mat']])
    N = np.frombuffer(B, 'i1', p['nv'] * 3, p['nrm']).reshape(-1, 3) / 127; me.shade_smooth(); me.normals_split_custom_set_from_vertices(np.c_[N[:, 0], -N[:, 2], N[:, 1]].tolist()); sc.collection.objects.link(bpy.data.objects.new(p['name'], me))
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 60
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.4, .45, .5, 1)
s = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); s.data.energy = 3.5; s.rotation_euler = (.8, .2, .6); sc.collection.objects.link(s)
sc.render.engine = 'BLENDER_EEVEE'; sc.eevee.taa_render_samples = 8; sc.render.resolution_x = 420; sc.render.resolution_y = 640; h = 1.85
for v, (ang, d, z) in {'f': (0, 2.0, .5), 'q': (-50, 1.0, .74), 'r': (90, 2.0, .5), 'b': (150, 2.0, .5)}.items():
    r = math.radians(ang); t = Vector((0, 0, z * h)); cam.location = t + Vector((math.sin(r) * d * h, -math.cos(r) * d * h, .05 * h)); cam.rotation_euler = (t - cam.location).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = f'{O}-{v}.png'; bpy.ops.render.render(write_still=True)

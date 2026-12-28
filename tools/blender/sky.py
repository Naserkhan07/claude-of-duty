"""The sky as an HDRI: cumulus and cirrus built as a volume, lit by a physical sky, path traced.
  blender -b --factory-startup -P tools/blender/sky.py -- <out.exr> <sun elevation deg> <coverage 0-1> [width] [samples] [seed]
The sun stands at azimuth +X in the picture; its disc is left out (the game draws its own).
Units: 1 Blender unit = 1 km."""
import bpy, sys, os, math, time
import numpy as np, openvdb
a = sys.argv[sys.argv.index('--') + 1:]; OUT = os.path.abspath(a[0]).replace('\\', '/'); ELEV = math.radians(float(a[1])); COVER = float(a[2]); W = int(a[3]) if len(a) > 3 else 1024; SPP = int(a[4]) if len(a) > 4 else 24; SEED = int(a[5]) if len(a) > 5 else 3
t0 = time.time(); say = lambda *k: print(f'{time.time() - t0:.0f}s', *k, flush=True); rng = np.random.default_rng(SEED)

# ---- cloud density -------------------------------------------------------------------
NX, NZ, H = 720, 64, .034                       # voxels across, up; km per voxel
def noise(cells, cz, shape=(NX, NX, NZ)):
    """Smooth value noise, periodic sideways."""
    g = rng.random((cells, cells, cz + 1)).astype(np.float32); out = g
    for ax, (n, per) in enumerate(zip(shape, (True, True, False))):
        c = out.shape[ax]; x = np.arange(n, dtype=np.float32) / n * (c if per else c - 1); i = x.astype(int); f = x - i; f = f * f * (3 - 2 * f); j = (i + 1) % c if per else np.minimum(i + 1, c - 1); s = [1, 1, 1]; s[ax] = n; f = f.reshape(s)
        out = np.take(out, i, ax) * (1 - f) + np.take(out, j, ax) * f
    return out
def worley(cells, cz, k=1):
    """Puffs: 1 at scattered centres, falling to 0 between them."""
    P = (np.stack(np.meshgrid(np.arange(cells), np.arange(cells), np.arange(cz), indexing='ij'), -1).reshape(-1, 3) + rng.random((cells * cells * cz, 3))).astype(np.float32); M = NX // k; step = np.array([cells / M, cells / M, cz / NZ], np.float32)
    best = np.full((M, M, NZ), 9, np.float32); r = np.ceil(1.15 / step).astype(int)
    off = [np.arange(-k, k + 1) for k in r]
    for p in P:
        c = (p / step).astype(int); ix = [(c[k] + off[k]) % M if k < 2 else np.clip(c[k] + off[k], 0, NZ - 1) for k in range(3)]
        d = sum(((c[k] + off[k]) * step[k] - p[k]).reshape([-1 if m == k else 1 for m in range(3)]) ** 2 for k in range(3)).astype(np.float32); g = np.ix_(*ix); best[g] = np.minimum(best[g], d)
    return np.clip(1 - np.sqrt(best), 0, 1)
flat = lambda c: noise(c, 1, (NX, NX, 1))
where = flat(7) * .38 + flat(15) * .34 + flat(34) * .28; cut = np.quantile(where, 1 - COVER); ax = (np.arange(NX) + .5) * H - NX * H / 2; far = np.hypot(ax[:, None], ax[None])[..., None].astype(np.float32); mass = np.clip((where - cut) / .20, 0, 1) * np.clip((far - 3.4) / 1.6, 0, 1)  # clear overhead; say('where')
z = np.linspace(0, 1, NZ, dtype=np.float32)[None, None]
top = .10 + .90 * mass ** 1.1 * (.35 + .65 * flat(13)); shape = np.clip(z / .05, 0, 1) * np.clip((top - z) / .16, 0, 1) * np.clip(mass * 2.4, 0, 1)
tile = lambda w, k: np.tile(w[:NX // k, :NX // k], (k, k, 1)); crisp = worley(160 // 4, 14, 4); puff = worley(34, 3) * .42 + worley(84, 8) * .36 + tile(crisp, 4) * .22; say('puffs')
fine = noise(100, 9) * .42 + noise(210, 19) * .34 + noise(359, 32) * .24; say('fine')
d = shape * (.22 + 1.15 * puff) - .30 - (1 - fine) * .62 * (1 - .25 * z); dens = np.clip(d * 7.0, 0, 1); del puff, fine, d; say('density', float((dens > 0).mean()))
grid = openvdb.FloatGrid(); grid.copyFromArray(dens); grid.prune(); grid.transform = openvdb.createLinearTransform(H); grid.name = 'density'; grid.gridClass = openvdb.GridClass.FOG_VOLUME
vdb = OUT.replace('.exr', '.vdb'); openvdb.write(vdb, grids=[grid]); del dens; say('vdb')

# ---- scene ----------------------------------------------------------------------------
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
sc = bpy.context.scene; bpy.ops.object.volume_import(filepath=vdb); v = bpy.context.object; v.location = (-NX * H / 2, -NX * H / 2, 1.35)
m = bpy.data.materials.new('cloud'); m.use_nodes = True; n = m.node_tree; n.nodes.clear(); o = n.nodes.new('ShaderNodeOutputMaterial'); p = n.nodes.new('ShaderNodeVolumePrincipled'); p.inputs['Density'].default_value = 20; p.inputs['Color'].default_value = (.985, .985, .985, 1); p.inputs['Anisotropy'].default_value = .55; n.links.new(p.outputs[0], o.inputs['Volume']); v.data.materials.append(m)
# earth: throws light back up at the cloud bases, and is the lower half of the picture
bpy.ops.mesh.primitive_circle_add(vertices=64, radius=90, fill_type='NGON'); e = bpy.context.object; m = bpy.data.materials.new('earth'); m.use_nodes = True; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.20, .185, .135, 1); m.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 1; m.node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value = 0; e.data.materials.append(m)
# cirrus: a thin torn sheet far above, brushed along the wind
bpy.ops.mesh.primitive_plane_add(size=130, location=(0, 0, 8.2)); e = bpy.context.object; m = bpy.data.materials.new('cirrus'); m.use_nodes = True; n = m.node_tree; n.nodes.clear(); N = lambda t, **k: (lambda q: ([setattr(q, a, b) for a, b in k.items()], q)[1])(n.nodes.new(t)); L = n.links.new
co = N('ShaderNodeTexCoord'); mp = N('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (.055, .30, 1); mp.inputs['Rotation'].default_value = (0, 0, .6); L(co.outputs['Object'], mp.inputs[0]); nz = N('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 1.4; nz.inputs['Detail'].default_value = 9; nz.inputs['Roughness'].default_value = .62; nz.inputs['Distortion'].default_value = .9; L(mp.outputs[0], nz.inputs['Vector'])
bz = N('ShaderNodeTexNoise'); bz.inputs['Scale'].default_value = .045; bz.inputs['Detail'].default_value = 2; L(co.outputs['Object'], bz.inputs['Vector']); r1 = N('ShaderNodeMapRange'); r1.inputs[1].default_value = .47; r1.inputs[2].default_value = .80; L(nz.outputs[0], r1.inputs[0]); r2 = N('ShaderNodeMapRange'); r2.inputs[1].default_value = .46; r2.inputs[2].default_value = .66; L(bz.outputs[0], r2.inputs[0]); mu = N('ShaderNodeMath', operation='MULTIPLY'); L(r1.outputs[0], mu.inputs[0]); L(r2.outputs[0], mu.inputs[1]); m2 = N('ShaderNodeMath', operation='MULTIPLY'); m2.inputs[1].default_value = .55; L(mu.outputs[0], m2.inputs[0])
tr = N('ShaderNodeBsdfTranslucent'); tr.inputs[0].default_value = (1, 1, 1, 1); cl = N('ShaderNodeBsdfTransparent'); mx = N('ShaderNodeMixShader'); L(m2.outputs[0], mx.inputs[0]); L(cl.outputs[0], mx.inputs[1]); L(tr.outputs[0], mx.inputs[2]); L(mx.outputs[0], N('ShaderNodeOutputMaterial').inputs[0]); e.data.materials.append(m)
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sc.collection.objects.link(sun); d = (math.cos(ELEV), 0, math.sin(ELEV)); import mathutils; sun.rotation_euler = mathutils.Vector(d).to_track_quat('Z', 'Y').to_euler(); sun.data.angle = .02
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; n = w.node_tree; sky = n.nodes.new('ShaderNodeTexSky'); types = [e.identifier for e in sky.bl_rna.properties['sky_type'].enum_items]; print('SKY', types)
sky.sky_type = 'MULTIPLE_SCATTERING' if 'MULTIPLE_SCATTERING' in types else types[0]; sky.sun_disc = False; sky.sun_elevation = ELEV; sky.sun_rotation = math.pi / 2; sky.altitude = 200
for k, x in (('air_density', 1.0), ('aerosol_density', .9), ('dust_density', .9), ('ozone_density', 1.2)):
    if hasattr(sky, k): setattr(sky, k, x)
bg = n.nodes['Background']; n.links.new(sky.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = .1
air = min(1, .35 + 1.2 * math.sin(ELEV)); sun.data.energy = 11.0 * air ** 1.2; sun.data.color = (1, .62 + .34 * air, .36 + .54 * air)
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; cam.location = (0, 0, .06); cam.rotation_euler = (math.pi / 2, 0, -math.pi / 2); cam.data.type = 'PANO'
cam.data.clip_end = 200; cam.data.clip_start = .001
(cam.data if hasattr(cam.data, 'panorama_type') else cam.data.cycles).panorama_type = 'EQUIRECTANGULAR'
sc.render.engine = 'CYCLES'; c = sc.cycles; c.samples = SPP; c.use_denoising = True; c.max_bounces = 16; c.transparent_max_bounces = 16; c.volume_bounces = 14; c.use_adaptive_sampling = False
if hasattr(c, 'volume_step_rate'): c.volume_step_rate = 2.0
if hasattr(c, 'volume_biased'): c.volume_biased = True
sc.render.threads_mode = 'FIXED'; sc.render.threads = 4
sc.render.resolution_x = W; sc.render.resolution_y = W // 2; sc.render.resolution_percentage = 100; i = sc.render.image_settings
i.file_format = 'OPEN_EXR'; i.color_depth = '16'; i.exr_codec = 'DWAA'; i.color_mode = 'RGB'
sc.render.use_border = True; sc.render.use_crop_to_border = True; sc.render.border_min_x = 0; sc.render.border_max_x = 1; sc.render.border_min_y = .48; sc.render.border_max_y = 1  # the ground is the game's own
sc.render.filepath = OUT; bpy.ops.render.render(write_still=True); say('rendered')
i.file_format = 'PNG'; i.color_depth = '8'; r = bpy.data.images.load(OUT); px = np.empty(len(r.pixels), np.float32); r.pixels.foreach_get(px); px = px.reshape(r.size[1], r.size[0], -1)[..., :3]; print('LUM zenith', px[-20:].mean((0, 1)).round(3), 'horizon', px[r.size[1] // 13].mean(0).round(3), 'max', px.max((0, 1)).round(2))
q = np.clip(px * 1.1 / (1 + px * .35), 0, 1) ** (1 / 2.2); im = bpy.data.images.new('p', r.size[0], r.size[1]); im.pixels.foreach_set(np.dstack([q, np.ones(q.shape[:2])]).astype(np.float32).ravel()); im.filepath_raw = OUT.replace('.exr', '.png'); im.file_format = 'PNG'; im.save(); os.remove(vdb); say('done')

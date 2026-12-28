"""Takes the magazine's stray pieces off the AK-12's body in guns.owm: the source model
was split wrongly, and half the magazine stayed behind when it was pulled out. The
magazine itself is modelled in attach.py (`akmag`). Safe to run twice.
  blender -b --factory-startup -P tools/blender/gunclean.py -- public/models/guns.owm"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pack
path = os.path.abspath(sys.argv[sys.argv.index('--') + 1]); parts, meta = pack.read(path)
for p in parts:
    if not p['name'].startswith('ak12_body'): continue
    for i, ix in enumerate(p['lods']):
        c = p['pos'][ix].mean(1); stray = (c[:, 1] < .030) & (c[:, 2] < -.060) & (c[:, 2] > -.200); p['lods'][i] = ix[~stray]; print(p['name'], 'lod', i, 'removed', int(stray.sum()), 'of', len(ix))
for p in parts:  # lods that were one and the same list stay one
    p['lods'] = [l.copy() for l in p['lods']]
print(pack.write(path, parts, meta) // 1024, 'kB')

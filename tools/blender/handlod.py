"""Adds a light version of the glove to hands.owm, for the hands of whole bodies. Run after hands.py.
  blender -b --factory-startup -P tools/blender/handlod.py -- public/models/hands.owm"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pack
from lod import small
path = os.path.abspath(sys.argv[sys.argv.index('--') + 1]); parts, meta = pack.read(path)
p = parts[0]; p['lods'] = [p['lods'][0], small(p['pos'].astype(float), p['uv'], p['lods'][0], 2000)]
print('hand', [len(l) for l in p['lods']], pack.write(path, parts, meta) // 1024, 'kB')

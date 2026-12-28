"""Writes operators.ipynb from a cast and lab.py:  python tools/kaggle/notebook.py [uniques.py|people.py|poses.py] [how many] [preview|full]"""
import json, os, sys
CAST = sys.argv[1] if len(sys.argv) > 1 else 'uniques.py'  # or people.py, the soldiers, or poses.py, one soldier in many poses
MANY = int(sys.argv[2]) if len(sys.argv) > 2 else 20; PREVIEW = (sys.argv[3] if len(sys.argv) > 3 else 'preview') == 'preview'
H = os.path.dirname(os.path.abspath(__file__)); rd = lambda f: open(os.path.join(H, f), encoding='utf8').read()
code = lambda s: dict(cell_type='code', execution_count=None, metadata={}, outputs=[], source=s.splitlines(True)); text = lambda s: dict(cell_type='markdown', metadata={}, source=s.splitlines(True))
cells = [text("# Operators for the game\nSettings > Accelerator > **GPU T4 x2**, internet **on**, then **Save Version > Save & Run All**: it runs in the background and keeps the results under Output. (A live session is stopped after 40 minutes without edits.) Set `HOW_MANY` higher once the first ones look right."),
         code(f"HOW_MANY = {MANY}     # how many from the top of the list\nHOURS = 8.0       # stop starting new ones after this long\nPREVIEW = {PREVIEW}    # only draw the front pictures; False makes the 3D bodies"), code('%%writefile people.py\n' + rd('people.py' if CAST == 'poses.py' else CAST)), code('%%writefile lab.py\n' + rd('lab.py')),
         *([code('%%writefile cast.py\n' + rd(CAST))] if CAST == 'poses.py' else []),
         code("import importlib, lab, " + ('cast as people' if CAST == 'poses.py' else 'people') + "\nimportlib.reload(people); importlib.reload(lab)\nnames = list(people.PEOPLE)[:HOW_MANY]\ngood, bad = lab.make(people.PEOPLE, people.LOOK, names, hours=HOURS, preview=PREVIEW, pose=getattr(people, 'POSE', None))"),
         code("from IPython.display import Image, FileLink, display\np = lab.sheet(names)\nif p: display(Image(str(p)))\nif not PREVIEW: display(FileLink('characters.zip'))")]
json.dump(dict(cells=cells, metadata=dict(kernelspec=dict(name='python3', display_name='Python 3', language='python'), language_info=dict(name='python'), kaggle=dict(accelerator='nvidiaTeslaT4', isInternetEnabled=True, isGpuEnabled=True, language='python', sourceType='notebook')), nbformat=4, nbformat_minor=4), open(os.path.join(H, 'operators.ipynb'), 'w', encoding='utf8'), indent=1)

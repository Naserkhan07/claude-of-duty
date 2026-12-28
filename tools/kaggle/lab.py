"""Runs on Kaggle (GPU T4 x2, internet on): description -> pictures -> 3D model -> game-size model -> skeleton.
Everything big stays in /kaggle/temp; finished characters go to /kaggle/working/characters. Safe to run again: it skips what is done."""
import json, os, queue, shutil, subprocess, sys, threading, time, traceback, zipfile
from pathlib import Path
T0 = time.time(); TMP = Path(os.environ.get('LAB_TMP', '/kaggle/temp')); OUT = Path(os.environ.get('LAB_OUT', '/kaggle/working/characters')); LAB = TMP / 'image-to-3dlab'; PY = LAB / '.venv/bin/python'
OUT.mkdir(parents=True, exist_ok=True); TMP.mkdir(parents=True, exist_ok=True)
ENV = {**os.environ, 'HF_HOME': str(TMP / 'hf'), 'U2NET_HOME': str(TMP / 'u2net'), 'UV_CACHE_DIR': str(TMP / 'uv'), 'I3D_NO_NOTICES': '1', 'HF_HUB_DISABLE_TELEMETRY': '1', 'PYTHONUNBUFFERED': '1', 'PYTORCH_CUDA_ALLOC_CONF': 'expandable_segments:True'}
for k in ('VIRTUAL_ENV', 'PYTHONPATH', 'PYTHONHOME', 'MPLBACKEND'): ENV.pop(k, None)
say_lock = threading.Lock()
def say(*a):
    with say_lock: print(f'[{(time.time() - T0) / 60:6.1f} min]', *a, flush=True)

def run(cmd, log, gpu=None, cwd=None, limit=5400):
    env = dict(ENV)
    if gpu is not None: env.update(CUDA_VISIBLE_DEVICES=str(gpu), GGML_VK_VISIBLE_DEVICES=str(gpu))
    log = Path(log); log.parent.mkdir(parents=True, exist_ok=True)
    with open(log, 'a') as f:
        f.write('\n$ ' + ' '.join(map(str, cmd)) + '\n'); f.flush(); r = subprocess.run(list(map(str, cmd)), cwd=cwd or LAB, env=env, stdout=f, stderr=subprocess.STDOUT, timeout=limit)
    if r.returncode: raise RuntimeError(f"{Path(str(cmd[1])).name if len(cmd) > 1 else cmd[0]} stopped with {r.returncode}:\n" + '\n'.join(log.read_text(errors='replace').splitlines()[-25:]))

def setup(only_pictures=False):
    L = OUT / 'logs'; L.mkdir(exist_ok=True)
    gpus = subprocess.run(['nvidia-smi', '--query-gpu=name,memory.total,driver_version', '--format=csv,noheader'], capture_output=True, text=True).stdout.strip().splitlines()
    if not gpus: raise SystemExit('No GPU here. In the menu: Settings > Accelerator > GPU T4 x2, then run again.')
    say('GPUs:', ' | '.join(gpus), '| free disk', shutil.disk_usage(TMP).free // 10**9, 'GB')
    if shutil.which('uv', path=ENV['PATH']) is None: run([sys.executable, '-m', 'pip', 'install', '-q', 'uv'], L / 'setup.txt', cwd=TMP)
    if not (LAB / 'pyproject.toml').is_file(): run(['git', 'clone', '-q', '--depth', '1', 'https://github.com/Bingeljell/image-to-3dlab.git', LAB], L / 'setup.txt', cwd=TMP)
    if os.geteuid() == 0: subprocess.run('apt-get -qq update; apt-get -qq install -y libegl1 libgl1 libvulkan1 libxi6 libxkbcommon0 libsm6 libxrender1 libxxf86vm1 libxfixes3', shell=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    steps = [('Python packages', ['uv', 'sync', '--no-dev'])] + [(n, [PY, f'scripts/{s}.py', *a, '--yes']) for n, s, a in (('background remover, 0.2 GB', 'bootstrap_matte', ()), ('3D engine Pixal3D, 8.4 GB', 'bootstrap_pixal3d', ()),
             ('front and back shape, 5.9 GB', 'bootstrap_pixal3d', ('--multiview',)), ('Blender', 'bootstrap_blender', ()), ('auto-rig SkinTokens, 3.6 GB', 'bootstrap_autorig', ()))]
    steps.insert(1, ('picture maker', ['bash', '-c', f'uv venv -q --python 3.12 {TMP}/draw && uv pip install -q --python {DRAWPY} torch "diffusers>=0.37" "transformers>=4.56,<5" accelerate safetensors pillow']))
    if only_pictures: steps = steps[:3]
    for name, cmd in steps:
        mark = TMP / ('done-' + name.split(',')[0].replace(' ', '-'))
        if mark.exists(): continue
        t = time.time(); say('installing', name)
        try: run(cmd, L / 'setup.txt'); mark.touch(); say('  ready in', round((time.time() - t) / 60, 1), 'min')
        except Exception as e:
            if 'auto-rig' in name: say('  auto-rig did not install; the game can fit its own skeleton. ', str(e)[-600:])
            else: raise
    return len(gpus)

# Pictures: FLUX.2 klein 4B (Apache-2.0) through PyTorch, because Kaggle's machines have no Vulkan for the lab's own program.
# The text half runs once for everybody and is put away, so each card only has to hold the drawing half.
DRAWPY = TMP / 'draw/bin/python'
WORDS = r'''
import sys, json, torch; from diffusers import Flux2KleinPipeline
j = json.load(open(sys.argv[1])); P = Flux2KleinPipeline.from_pretrained('black-forest-labs/FLUX.2-klein-4B', transformer=None, vae=None, torch_dtype=torch.float16).to('cuda')
with torch.no_grad(): torch.save({k: P.encode_prompt(v, device='cuda')[0].cpu() for k, v in j.items()}, sys.argv[2])
'''
TORCH = r'''
import sys, json, torch; from PIL import Image; from diffusers import Flux2KleinPipeline
import torch.nn.functional as F; sdpa = F.scaled_dot_product_attention  # a T4 has the memory-saving attention only for float16
def attend(query, key, value, *a, **w):
    if query.dtype != torch.bfloat16: return sdpa(query, key, value, *a, **w)
    return sdpa(query.half(), key.half(), value.half(), *a, **w).to(query.dtype)
F.scaled_dot_product_attention = attend
E = torch.load(sys.argv[1]); P = Flux2KleinPipeline.from_pretrained('black-forest-labs/FLUX.2-klein-4B', text_encoder=None, tokenizer=None, torch_dtype=torch.bfloat16, low_cpu_mem_usage=True).to('cuda'); P.set_progress_bar_config(disable=True)
V = P.vae.to(torch.float32); V.enable_tiling(); dec, enc = V.decode, V.encode  # a T4 has no fast bfloat16 convolutions, and the slow ones need 7 GB more
V.decode = lambda z, *a, **k: dec(z.float(), *a, **k); V.encode = lambda x, *a, **k: enc(x.float(), *a, **k); print('READY', flush=True)
for line in sys.stdin:
    j = json.loads(line); a = dict(prompt_embeds=E[j['words']].to('cuda', torch.bfloat16), height=1024, width=1024, guidance_scale=1.0, num_inference_steps=4, generator=torch.Generator('cpu').manual_seed(j['seed']))
    if j.get('ref'): a['image'] = [Image.open(j['ref']).convert('RGB')]
    try:
        with torch.no_grad(): P(**a).images[0].save(j['out'])
        print('OK', flush=True); torch.cuda.empty_cache()
    except Exception as e: print('BAD', repr(e)[:700], flush=True); torch.cuda.empty_cache()
'''
REF = "import sys; sys.path[:0] = ['.']; from PIL import Image; from image_to_3dlab import back_view, matte; back_view.reference_on_grey(matte.cut_out(Image.open(sys.argv[1]).convert('RGB'))[0]).save(sys.argv[2])"
def words(prompts):
    j, e = TMP / 'words.json', TMP / 'words.pt'; prompts['back'] = subprocess.run([str(PY), '-c', "import sys; sys.path[:0] = ['.']; from image_to_3dlab import back_view; print(back_view.BACK_PROMPT)"], cwd=LAB, env=ENV, capture_output=True, text=True).stdout.strip()
    assert prompts['back'], 'no back prompt'
    if e.is_file() and j.is_file() and json.loads(j.read_text()) == prompts: return
    say('reading the descriptions (first time fetches 8 GB)'); j.write_text(json.dumps(prompts)); run([DRAWPY, '-c', WORDS, j, e], OUT / 'logs/draw.txt', 0, cwd=TMP)
class Artist:
    '''One per GPU while pictures are drawn.'''
    def __init__(s, gpu): s.gpu, s.p, s.log = gpu, None, OUT / f'logs/draw{gpu}.txt'
    def hear(s, want):
        for line in s.p.stdout:
            if line.startswith(want): return
            if line.startswith('BAD'): raise RuntimeError(line)
        raise RuntimeError('the picture program stopped:\n' + s.log.read_text(errors='replace')[-1500:])
    def draw(s, words, out, seed, ref=None):
        if ref: r = Path(out).with_suffix('.ref.png'); run([PY, '-c', REF, ref, r], s.log, s.gpu); ref = str(r)
        if s.p is None or s.p.poll() is not None: s.p = subprocess.Popen([str(DRAWPY), '-c', TORCH, str(TMP / 'words.pt')], cwd=TMP, env={**ENV, 'CUDA_VISIBLE_DEVICES': str(s.gpu)}, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=open(s.log, 'a'), text=True); s.hear('READY')
        s.p.stdin.write(json.dumps(dict(words=words, out=str(out), seed=seed, ref=ref)) + '\n'); s.p.stdin.flush(); t = time.time(); s.hear('OK'); say('  picture', Path(out).parent.name, Path(out).stem, round(time.time() - t), 's')
    def close(s):
        if s.p: s.p.stdin.close(); s.p.wait(60); s.p = None

def on_gpus(n, jobs, work, hours):
    q = queue.Queue(); [q.put(j) for j in jobs]; bad = {}
    def loop(gpu):
        w = work(gpu)
        while True:
            try: j = q.get_nowait()
            except queue.Empty: break
            if (time.time() - T0) / 3600 > hours: say('time is up; run the notebook again to carry on'); break
            t = time.time()
            try: w(j); say(j, 'done in', round((time.time() - t) / 60, 1), 'min')
            except Exception as e: bad[j] = str(e)[-2500:]; say(j, 'FAILED:', str(e)[-900:])
        getattr(w, 'close', lambda: None)()
    ts = [threading.Thread(target=loop, args=(g,)) for g in range(n)]; [t.start() for t in ts]; [t.join() for t in ts]; return bad

def make(people, look, names, hours=8.0, faces=36000, seed=7, preview=False, pose=None):
    '''preview: just the front pictures, to judge the designs before the hours of 3D work.
    pose: the words for entries like ('@rook', 'crouching'): that operator again, drawn from their own picture, no skeleton.'''
    n = setup(preview); say('making', len(names), 'characters on', n, 'GPUs'); D = lambda k: OUT / k
    class Pictures:
        def __init__(s, gpu): s.a = Artist(gpu); s.close = s.a.close
        def __call__(s, k):
            d = D(k); d.mkdir(exist_ok=True)
            who = people[k][0]
            if who[0] == '@' and not (d / 'base.png').is_file(): s.a.draw(who[1:], d / 'base.png', seed)
            if not (d / 'front.png').is_file(): s.a.draw(k, d / 'front.png', seed, d / 'base.png' if who[0] == '@' else None)
            if not preview and not (d / 'back.png').is_file(): s.a.draw('back', d / 'back.png', 3, d / 'front.png')
    def build(gpu):
        def one(k):
            d, t = D(k), TMP / 'work' / k; t.mkdir(parents=True, exist_ok=True); raw, game = t / f'{k}.glb', d / f'{k}.glb'
            if not raw.is_file(): run([PY, 'scripts/pixal3d_generate.py', d / 'front.png', raw, '--back', d / 'back.png', '--seed', seed], d / 'log.txt', gpu)
            if not game.is_file():
                a = [PY, 'scripts/retopo_repaint.py', raw, d / 'front.png', t / 'game.glb', '--faces', faces, '--skip-paint', '--texture-size', 2048, '--height-m', 1.84]
                v, post = raw.with_suffix('.svviews'), raw.with_suffix('.post.bin'); a += ['--views', v] if v.is_dir() else []; a += ['--native-dump', post] if post.is_file() else []; run(a, d / 'log.txt', gpu); shutil.copy(t / 'game.glb', game)
            rig = LAB / 'vendor/SkinTokens'
            if (TMP / 'done-auto-rig-SkinTokens').exists() and people[k][0][0] != '@' and not (d / f'{k}_rigged.glb').is_file():
                try: run([rig / '.venv/bin/python', 'demo.py', '--input', game, '--output', t / 'rig.glb', '--use_transfer'], d / 'log.txt', gpu, cwd=rig, limit=1500); shutil.copy(t / 'rig.glb', d / f'{k}_rigged.glb')
                except Exception as e: say(k, 'has no skeleton yet (the model itself is fine):', str(e)[-500:])
            shutil.rmtree(t, ignore_errors=True)
        return one
    todo = [k for k in names if not (D(k) / ('front.png' if preview else 'back.png')).is_file()]
    if todo: words({k: (pose if w[0] == '@' else look).format(who=w, wear=c) for k, (w, c) in people.items()})
    bad = on_gpus(n, todo, Pictures, hours); sheet(names)
    if preview: return [k for k in names if (D(k) / 'front.png').is_file()], bad
    bad.update(on_gpus(n, [k for k in names if (D(k) / 'back.png').is_file() and not (D(k) / f'{k}.glb').is_file()], build, hours))
    z = OUT.parent / 'characters.zip'
    with zipfile.ZipFile(z, 'w', zipfile.ZIP_STORED) as f:
        for p in sorted(OUT.rglob('*')):
            if p.is_file() and not p.name.endswith('.ref.png'): f.write(p, p.relative_to(OUT))
    good = [k for k in names if (D(k) / f'{k}.glb').is_file()]; (OUT / 'report.json').write_text(json.dumps(dict(finished=good, failed=bad, minutes=round((time.time() - T0) / 60)), indent=1))
    say('FINISHED:', len(good), 'of', len(names), '->', z, z.stat().st_size // 10**6, 'MB'); return good, bad

def sheet(names, file='pictures.jpg', across=5, w=420):
    """Everybody drawn so far on one page: fronts first, then backs."""
    from PIL import Image
    got = [OUT / k / f'{s}.png' for s in ('front', 'back') for k in names if (OUT / k / f'{s}.png').is_file()]
    if not got: return None
    im = Image.new('RGB', (w * min(across, len(got)), w * -(-len(got) // across)))
    for i, p in enumerate(got): im.paste(Image.open(p).convert('RGB').resize((w, w)), (i % across * w, i // across * w))
    im.save(OUT / file, quality=88); return OUT / file

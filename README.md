# Claude of Duty

Get updates [here](https://shumer.dev/newsletter).

A first-person shooter built in the browser with Three.js r180 and WebGL2: battle
royale on a large map, eight smaller modes on four arena maps, squads, vehicles,
loadouts and a lobby. The only runtime dependency is `three`.

```bash
npm install
npm run dev          # http://127.0.0.1:5173

npm run build        # to play with friends:
npm start            # prints the addresses others on your network can open
```

3D models, surfaces and the sky are built in Blender by the scripts in
`tools/blender` and live in `public/models`. Soldiers and their rifles are adapted
from CC BY models, and character animation was generated offline with NVIDIA
MotionBricks and Kimodo: see [`public/models/CREDITS.md`](public/models/CREDITS.md). Sound is
still synthesised in code.

## Builds

- Windows: `node tools/package/windows.mjs` makes `release/ClaudeOfDuty-Windows`.
  `ClaudeOfDuty.exe` opens the game in its own window using Edge or Chrome.
- Android: `node tools/package/android/build.mjs <build-tools> <platform>` makes
  `release/ClaudeOfDuty.apk` from two folders of Google's Android SDK.

Phones get on-screen controls. Add `?touch=1` to try them on a computer with a
touch screen, `?q=low|medium|high|ultra` to pick the picture quality.

## Controls

| | |
|---|---|
| Move, sprint, jump | WASD, Shift, Space |
| Dive | sprint, then Z |
| Swim up, down | Space, C |
| Crouch or slide, prone, lean | Ctrl or C, Z, Q and E |
| Fire, aim, reload, swap | left mouse, right mouse, R, 1 / 2 / Tab |
| Knife, grenade, tactical | V, G, H |
| Loot, get in a vehicle, buy station | F |
| Armour plate, sensor sweep, medkit, energy drink (battle royale) | 4, 5, 6, 7 |
| Map with landing spot, inventory (battle royale) | M, N |
| Look around without turning, in third person | left Alt |
| Third person, emotes | P, J then 1 to = |
| Fire mode, inspect, torch, ping | B, I, T, X |
| Lobby | Esc, or M outside battle royale |

## Modes

Battle Royale, Resurgence, Team Deathmatch, Domination, Hardpoint, Kill Confirmed,
Free-for-All, Gun Game and Outbreak. Battle royale has a plane drop, parachutes,
loot by rarity, helmets and backpacks in three levels, contracts, cash, buy stations, a shrinking gas circle and a
one-on-one fight for a second chance. Up to 12 soldiers fight for real at any
moment; the rest of the forty are simulated until you get near them.

## What's in it

| directory | what it does |
|---|---|
| `render` | HDR pipeline, depth/normal/velocity prepass, TAA, bloom, metering, colour grade, planar reflections (`mirror.js`), automatic resolution (`governor.js`). There are no real-time shadows: shading is baked into the models |
| `world` | the five maps, built from Blender wall bays, props and landmarks (`city.js`), with hidden-object culling, distance versions and instancing |
| `materials` | the shared world surface material, foliage with wind, vehicle paint, plus the older texture forge that parts of the guns still use |
| `physics` | from scratch: BVH raycasts, capsule controller, rigid bodies, ragdolls, bullet penetration. Rust compiled to WebAssembly |
| `player`, `avatar` | movement, camera feel, third person, stances and emotes |
| `weapons` | first-person guns and hands, aiming, recoil, reloads, ballistics |
| `ai` | 50 operators, navigation, perception, cover, squads, recorded motion |
| `vehicles` | quad, buggy, field car, sedan, armoured 4x4, truck, helicopter, boat |
| `game` | modes, battle royale, loot, contracts, squad, loadouts and perks, progress |
| `ui` | HUD, minimap, lobby (`frontend.js`, `stage.js`), end screens |
| `net` | online Team Deathmatch, Free-for-All and Gun Game; `server/` keeps the score and checks every hit |
| `fx`, `sky`, `audio` | particles and explosions, sky and haze, synthesised sound |

`ARCHITECTURE.md` is the contract between these systems.

## Tooling

The interesting part of this repo is arguably the harness, not the game.

| tool | purpose |
|---|---|
| `tools/capture.mjs` | Screenshot one named shot via GPU-backed headless Chromium |
| `tools/shotset.mjs` | All 11 shots in one session — fast review set |
| `tools/baseline.mjs` | **Reproducible** capture: each shot in an isolated page, fixed frame budget. Bit-identical across runs |
| `tools/imagediff.mjs` | Per-pixel gate. Exits non-zero if any pixel moved |
| `tools/profile.mjs` | Gameplay profiler at real device pixel ratio. Frame-time *distribution* and hitch attribution via per-frame WebGL program counts |
| `tools/playtest.mjs` | Scripted movement/fire smoke test |
| `tools/occlusion-check.mjs` | Draws every map with and without hidden-object culling and counts wrong pixels |
| `tools/bake-ground.mjs` | Saves the ground paint of each map. Run it after changing roads, lakes or hills |
| `tools/blender/*.py` | Build every model, surface and picture in `public/models` |
| `tools/motion/*.py` | Turn key poses into the recorded animations (needs the MotionBricks model, not included) |
| `tools/kaggle/*.py` | Make operator bodies on a free Kaggle GPU: `notebook.py` writes the notebook to load there, `tools/blender/people.py` fits the results to the game's skeleton |

Two findings worth recording, because both invalidated earlier measurements:

**Median frame time hides the actual problem.** A static-camera benchmark reported
94 fps while the game was unplayable. Real gameplay at Retina DPR (internal 3.34 MP,
not 2.07) ran 12–17 fps with **728–1236 ms stalls** caused by 34+ WebGL programs
compiling lazily mid-frame. `profile.mjs` reports p50/p95/p99 and attributes each
hitch, which is what surfaced it.

**Captures were not reproducible.** `shotset.mjs` reuses one page across all 11
shots, so particle age, decal buffers and exposure state leak forward — two identical
runs differed on 10 of 11 shots. `baseline.mjs` isolates each shot in a fresh page,
which is bit-identical and is what makes `imagediff.mjs` a usable gate.

## Performance

Intel UHD 620 laptop graphics, plugged in, 1280x720, turning on the spot with
soldiers around: battle royale 43 fps on medium and 52 on low, Karkh Market 36 and
52. On battery the same laptop is much slower. The big map opens in about 18 s
with nothing cached, mostly the graphics driver compiling shaders.

The figures below are from the original version, before the maps, soldiers and
modes were rebuilt. Measured on an Apple silicon laptop at 1512×982, DPR 2 (3.34 MP internal), `ultra` preset,
3 runs, gameplay in motion with AI and firing active:

| | before optimization | after |
|---|---|---|
| fps p50 | 12–17 | **28–30** |
| fps p99 | 4–9 | **14–17** |
| worst frame | 728–1236 ms | **66–82 ms** |
| shader compiles during play | 34–35 | **0** |
| boot | ~9–12 s | **3.7–4.6 s** |

The optimization pass was constrained to produce **zero visual change**, enforced by
`imagediff.mjs` rather than by assertion — the shipped build is bit-identical to its
pre-optimization reference across all 11 shots.

Shader pre-warm (`src/core/prewarm.js`) is what removed the stalls. Making it
*provably* pixel-neutral required first fixing subsystems that animated off
`performance.now()` instead of the engine clock, since any change to boot duration
otherwise shifted output.

## Honest assessment

It does not look like a modern Call of Duty, which has far larger models and
textures and hardware ray tracing. What to know:

- Online rooms share players' positions, looks, chat and pings only. Players cannot
  hurt each other yet, and vehicles, loot, gas and bots run separately for each one.
- Without real-time shadows, moving things sit less firmly on the ground.
- Pistol, shotgun and sniper rifle are still the older code-built models.
- Emotes play in matches, not in the lobby.
- `src/world/{ground,buildings,interiors,props,dressing,kit}.js`, `src/ai/{soldier,parts,sculpt}.js`
  and `src/ui/neonLobby.js` are from the original version and are no longer used.

## Process note (original version)

Sequential single-owner passes beat parallel fan-out decisively. Three rounds of six
agents each owning one directory moved the score +0.46 and left frame-ruining defects
*higher* than they started (60 → 47 → 66), because tonemapping, sky and indirect light
are one coupled system and isolated agents kept breaking each other's assumptions.
One sequential pass with a single owner per coupled concern moved it +1.00 and cut
defects 66 → 26.

The most valuable single result came from an agent contradicting its own brief. Every
critic for three rounds reported the weapon as "untextured". It wasn't — it was
specular-dominated, with the diffuse term measured at L=26 against a shipped L=67.
Prior rounds had been crushing albedos to fight bright-part complaints, which killed
diffuse and made it worse. The fix was the opposite of what was asked for.

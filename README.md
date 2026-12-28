<p align="center">
  <img src="docs/readme/hero.webp" alt="Six operators standing in a market street, in front of the title Claude of Duty" width="100%">
</p>

<h3 align="center">A full battle royale shooter that runs in a browser tab.</h3>

<p align="center">
  50 operators, 9 modes, 5 maps, 8 vehicles and online rooms.<br>
  Built on Three.js and WebGL2, with Rust doing the heavy maths. No game engine and nothing for players to install.
</p>

<p align="center">
  <a href="#play-it"><b>Play it</b></a> &nbsp;&nbsp;
  <a href="#modes"><b>Modes</b></a> &nbsp;&nbsp;
  <a href="#maps"><b>Maps</b></a> &nbsp;&nbsp;
  <a href="#operators"><b>Operators</b></a> &nbsp;&nbsp;
  <a href="#controls"><b>Controls</b></a> &nbsp;&nbsp;
  <a href="#how-it-works"><b>How it works</b></a>
</p>

<p align="center">
  <img src="docs/readme/gameplay.webp" alt="Falling towards the city, a street firefight, then driving a buggy" width="100%">
</p>

## Play it

You need [Node.js](https://nodejs.org) 20.19 or newer, and a browser with WebGL2.

```bash
git clone https://github.com/Naserkhan07/claude-of-duty.git
cd claude-of-duty
npm install
npm run dev
```

Open **http://127.0.0.1:5173** and press Play.

### With friends

```bash
npm run build
npm start
```

This prints the addresses that other people on your network can open. Pick **Online** in the lobby, host a room and share its name.
Online rooms play Team Deathmatch, Free-for-All and Gun Game. The server keeps the score and checks every hit.

## Modes

<table>
  <tr>
    <td valign="top" width="33%"><img src="public/ui/mode/br.webp" alt=""><br><b>Battle Royale</b><br>Forty drop in. Loot, take contracts, outlive the gas.</td>
    <td valign="top" width="33%"><img src="public/ui/mode/resurgence.webp" alt=""><br><b>Resurgence</b><br>Your squad keeps coming back until the circle is small.</td>
    <td valign="top" width="33%"><img src="public/ui/mode/tdm.webp" alt=""><br><b>Team Deathmatch</b><br>Two sides. First to 50 kills.</td>
  </tr>
  <tr>
    <td valign="top"><img src="public/ui/mode/domination.webp" alt=""><br><b>Domination</b><br>Hold A, B and C for points.</td>
    <td valign="top"><img src="public/ui/mode/hardpoint.webp" alt=""><br><b>Hardpoint</b><br>One hill that keeps moving.</td>
    <td valign="top"><img src="public/ui/mode/killconfirmed.webp" alt=""><br><b>Kill Confirmed</b><br>A kill only counts once you pick up the tag.</td>
  </tr>
  <tr>
    <td valign="top"><img src="public/ui/mode/ffa.webp" alt=""><br><b>Free-for-All</b><br>No friends. First to 20.</td>
    <td valign="top"><img src="public/ui/mode/gungame.webp" alt=""><br><b>Gun Game</b><br>Every kill changes your weapon.</td>
    <td valign="top"><img src="public/ui/mode/outbreak.webp" alt=""><br><b>Outbreak</b><br>Ten waves, each worse than the last.</td>
  </tr>
</table>

**A battle royale match, start to finish:** jump from the plane, steer your fall and open the parachute. Find guns, armour plates,
helmets and backpacks, sorted by rarity. Take a contract for cash (open caches, hunt a target, hold an uplink or crack three safes) and spend it at a
buy station. Stay inside the circle. If you go down, win a one-on-one fight to come back.

## Maps

<p align="center"><img src="public/ui/map/warzone.webp" alt="Dusthaven from above" width="100%"></p>

**Dusthaven** is the battle royale map: a whole city district, from the harbour to the hills, with a snowfield, an airfield, a stadium and a power station.

<table>
  <tr>
    <td valign="top" width="50%"><img src="public/ui/map/market.webp" alt=""><br><b>Karkh Market</b><br>Streets, stalls and rooftops</td>
    <td valign="top" width="50%"><img src="public/ui/map/shipment.webp" alt=""><br><b>Cargo Dock</b><br>A container yard with nowhere to hide</td>
  </tr>
  <tr>
    <td valign="top"><img src="public/ui/map/rust.webp" alt=""><br><b>Oil Refinery</b><br>A desert refinery around one tall tower</td>
    <td valign="top"><img src="public/ui/map/shoothouse.webp" alt=""><br><b>Killhouse</b><br>A plywood training house, three lanes</td>
  </tr>
</table>

## Operators

Fifty original characters, all unlocked from the start.

<p align="center"><img src="docs/readme/operators.webp" alt="All fifty operators with their names" width="100%"></p>

## Guns and gear

<table>
  <tr>
    <td valign="top" width="25%"><img src="public/ui/skin/default.webp" alt=""><br>Factory finish</td>
    <td valign="top" width="25%"><img src="public/ui/skin/gold_ops.webp" alt=""><br>Brushed gold</td>
    <td valign="top" width="25%"><img src="public/ui/skin/black_ice.webp" alt=""><br>Black ice</td>
    <td valign="top" width="25%"><img src="public/ui/skin/emerald_viper.webp" alt=""><br>Emerald viper</td>
  </tr>
</table>

- **Eight guns:** M4A1, M4-SD, AK-12, AKS-74U, RPK-12, M870 TAC, AX-MC .338 and the P-19 sidearm.
- **Five attachment slots:** optic, muzzle, underbarrel, laser and magazine. Guns level up from kills, and each level opens a new part.
- **Seven perks, three lethals, three tacticals,** saved in your own loadouts.
- **21 weapon finishes and 12 outfits,** earned by playing. Nothing in the store costs real money.

## Vehicles

<p align="center"><img src="docs/readme/vehicles.webp" alt="Truck, armoured 4x4, sedan, field car, quad, buggy and helicopter parked at the airfield" width="100%"></p>

Quad, dune buggy, field car, sedan, armoured 4x4, cargo truck, light helicopter and patrol boat. Get in with <kbd>F</kbd>.

## The lobby

<table>
  <tr>
    <td valign="top" width="50%"><img src="docs/readme/lobby.webp" alt="The Play page, with your squad in front of a truck"></td>
    <td valign="top" width="50%"><img src="docs/readme/operators-page.webp" alt="The Operators page, with Rook and the list of outfits"></td>
  </tr>
</table>

Your squad stands in the scene behind the menus. There are pages for loadouts, operators, the store, a 50-tier battle pass, daily challenges, your barracks and online rooms.

## Controls

| Move | | Fight | |
|---|---|---|---|
| Walk | <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> | Fire / aim | Left / right mouse |
| Sprint | <kbd>Shift</kbd> | Reload | <kbd>R</kbd> |
| Jump, climb | <kbd>Space</kbd> | Swap weapon | <kbd>1</kbd> <kbd>2</kbd> |
| Crouch, slide | <kbd>C</kbd> | Knife | <kbd>V</kbd> |
| Prone | <kbd>Z</kbd> | Grenade / tactical | <kbd>G</kbd> / <kbd>H</kbd> |
| Dive | Sprint, then <kbd>Z</kbd> | Lean | <kbd>Q</kbd> <kbd>E</kbd> |
| Pick up, open, drive | <kbd>F</kbd> | Mark a spot | <kbd>X</kbd> |

<details>
<summary><b>All the other keys</b></summary>

| Action | Key |
|---|---|
| Third person | <kbd>P</kbd> |
| Look around without turning, in third person | Left <kbd>Alt</kbd> |
| Emotes | <kbd>J</kbd>, then <kbd>1</kbd> to <kbd>=</kbd> |
| Swim up / down | <kbd>Space</kbd> / <kbd>C</kbd> |
| Fire mode, inspect, torch | <kbd>B</kbd>, <kbd>I</kbd>, <kbd>T</kbd> |
| Battle royale: map, inventory | <kbd>M</kbd>, <kbd>N</kbd> |
| Battle royale: armour plate, sensor, medkit, energy drink | <kbd>4</kbd> <kbd>5</kbd> <kbd>6</kbd> <kbd>7</kbd> |
| Back to the lobby | <kbd>Esc</kbd> |

</details>

**On a phone** you get on-screen controls. Add `?touch=1` to the address to try them on a computer.

## Speed

The game is tuned on a laptop with built-in graphics (Intel UHD 620), at 1280x720 and plugged in:

| | Low | Medium |
|---|---|---|
| Battle royale | 52 fps | 43 fps |
| Karkh Market | 52 fps | 36 fps |

It lowers its own resolution when a scene gets heavy. To choose the quality yourself, use the settings page or add `?q=low`, `medium`, `high` or `ultra` to the address.

## How it works

The only library the game loads is `three`. Everything else is in this repo.

| Folder | What it does |
|---|---|
| [`src/render`](src/render) | HDR picture, anti-aliasing, bloom, colour grade, reflections, automatic resolution |
| [`src/world`](src/world) | The five maps, built from Blender parts, with hidden-object culling and instancing |
| [`src/physics`](src/physics), [`rust-core`](rust-core) | Collisions, ragdolls and bullet penetration, with Rust compiled to WebAssembly |
| [`src/ai`](src/ai) | Operators, squads, cover, sight and hearing, recorded motion |
| [`src/weapons`](src/weapons) | First-person arms and guns, recoil, reloads, attachments |
| [`src/player`](src/player), [`src/avatar`](src/avatar) | Movement, camera, third person, emotes |
| [`src/game`](src/game) | Modes, battle royale, loot, contracts, loadouts, progress |
| [`src/vehicles`](src/vehicles) | Everything you can drive, fly or sail |
| [`src/ui`](src/ui) | Lobby, HUD, maps, touch controls |
| [`src/net`](src/net), [`server`](server) | Online rooms |
| [`src/sky`](src/sky), [`src/fx`](src/fx), [`src/audio`](src/audio) | Sky and haze, explosions, sound made in code |
| [`tools/blender`](tools/blender) | Builds the models, surfaces and sky in `public/models` |

[`ARCHITECTURE.md`](ARCHITECTURE.md) explains how these parts talk to each other.

<details>
<summary><b>Tools for working on the game</b></summary>

| Tool | Purpose |
|---|---|
| `tools/capture.mjs` | Takes one named picture in headless Chromium |
| `tools/shotset.mjs` | Takes all 11 review pictures in one session |
| `tools/baseline.mjs` | Repeatable pictures: each in its own page with a fixed number of frames |
| `tools/imagediff.mjs` | Compares two pictures and fails if any pixel moved |
| `tools/profile.mjs` | Measures frame times in play and finds the cause of each hitch |
| `tools/playtest.mjs` | Moves and fires by script, as a quick smoke test |
| `tools/occlusion-check.mjs` | Draws every map with and without culling and counts wrong pixels |
| `tools/bake-ground.mjs` | Saves the ground paint of each map. Run it after changing roads, lakes or hills |
| `tools/bake-ui.mjs` | Retakes the menu pictures: operators, outfits, finishes, modes and maps |
| `tools/readme-pictures.mjs` | Retakes the pictures on this page |
| `tools/motion/*.py` | Turns key poses into recorded animation (needs the MotionBricks model, not included) |
| `tools/kaggle/*.py` | Makes operator bodies on a free Kaggle GPU |

**Packages:** `node tools/package/windows.mjs` makes a Windows folder that opens the game in its own window.
`node tools/package/android/build.mjs <build-tools> <platform>` makes an Android app from two folders of Google's Android SDK.

</details>

<details>
<summary><b>Notes from the original version</b></summary>

These were measured on the first version, on an Apple silicon laptop at 3.34 megapixels, before the maps, soldiers and modes were rebuilt.

| | Before tuning | After |
|---|---|---|
| Typical fps | 12 to 17 | **28 to 30** |
| Worst frame | 728 to 1236 ms | **66 to 82 ms** |
| Shaders compiled during play | 34 to 35 | **0** |

- **An average hides the real problem.** A still camera reported 94 fps while the game was unplayable, because shaders were compiling in the middle of play. `profile.mjs` was written to catch that, and `src/core/prewarm.js` fixed it.
- **Pictures have to be repeatable to be useful.** Two identical runs differed on 10 of 11 pictures until each one got its own fresh page.
- **One owner at a time beat many at once.** Tone mapping, sky and indirect light are one system. Agents working on them separately kept breaking each other's work.

</details>

## Good to know

- Battle royale is played with and against bots. It isn't one of the online modes yet.
- There are no real-time shadows. That is a choice, to keep the game fast on ordinary laptops.
- The first load of the big map takes about 18 seconds, mostly while the graphics driver compiles shaders.

## Credits

- Started from [Claude of Duty by Matt Shumer](https://github.com/mshumer/Claude-of-Duty), who also has a [newsletter](https://shumer.dev/newsletter).
- Several soldier and rifle models are adapted from CC BY works by Mateusz Woliński, sanyaork, Bzovius and others.
- Animation was made offline with NVIDIA MotionBricks and Kimodo.
- Parts of the battle royale screen come from [T6-Battle-Royale](https://github.com/SoyRA/T6-Battle-Royale) by SoyRA.

The full list, with licences, is in [`public/models/CREDITS.md`](public/models/CREDITS.md).

## Licence

The code is under the [MIT licence](LICENSE). Models, textures and animation keep the licences listed in the credits.

This is a fan-made project. It is not connected to or endorsed by Activision or Call of Duty.

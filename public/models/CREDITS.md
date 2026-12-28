# Soldier model credits

`soldiers.owm` and the `soldier*_*.webp` texture sheets are adapted from these
works, all licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/):

| Work | Artist | Source |
| --- | --- | --- |
| SWAT operator | Mateusz Woliński (jeandiz) | https://sketchfab.com/3d-models/swat-operator-9e82fabf26194896b5ad4a364d864eab |
| FSB Operator | Mateusz Woliński (jeandiz) | https://sketchfab.com/3d-models/fsb-operator-43a561e941704eefb1ab0614be4f0049 |
| antiradiation suit - ozk | sanyaork | https://sketchfab.com/3d-models/antiradiation-suit-ozk-2e815542505d48d8be91e9f7dbebfd0a |
| Russian Soldier | Bzovius | https://sketchfab.com/3d-models/russian-soldier-66df4b2856194d40a546afe2d1d77cfe |

The SWAT operator's own credits name ErhanMatur, Bzovius, SrGeneroso, shedmon,
Albin and Mayess for the clothing and gear it was assembled from.
Its rifle is an M4 by bobeer (CC BY). The FSB Operator model is used for its rifle,
an AKS-74u by N-GONE (CC BY). The third rifle is the one Bzovius made for the
Russian Soldier. These guns are in `guns.owm`, `gun0_*.webp` and `gun1_*.webp`.

**Changes made** (`tools/blender/soldiers.py`): posed into this game's rifle
carry and bound to its skeleton, simplified, split into parts, packed into two
texture sheets, cloth neutralised so it can be recoloured. The rifles were separated from the
figures, their parts split so they can move, and all unit patches removed.

# Animation credit

`motion.bin` and `motion.json` hold finished animations made offline with
NVIDIA MotionBricks (https://github.com/NVlabs/motionbricks) by `tools/motion`.
The model itself is not part of this game.
Licensed by NVIDIA Corporation under the NVIDIA Open Model Agreement.

Some clips in the same files were made with NVIDIA Kimodo through image-to-3dlab
(https://github.com/Bingeljell/image-to-3dlab, Apache-2.0; its NOTICE asks for this
credit and link). Kimodo is licensed by NVIDIA Corporation under the NVIDIA Open
Model License.

# Operator bodies

The bodies in `people/` are this game's own characters, made with `tools/kaggle`
from written descriptions, using image-to-3dlab (Apache-2.0,
https://github.com/Bingeljell/image-to-3dlab). It runs these models, none of which
is part of this game:

- FLUX.2 [klein] 4B by Black Forest Labs (Apache-2.0): the pictures
- Pixal3D (MIT) with DINOv3 by Meta (DINOv3 License): pictures to 3D. Built with DINOv3
- SkinTokens by VAST-AI (MIT): the first skeleton, refitted by `tools/blender/people.py`

# T6-Battle-Royale

The battle royale screen (pickup card, coloured dots on loot, zone panel, warning
outside the zone, armour and health bars), five of its icons (`src/ui/icons.js`)
and the order of what bots look for come from T6-Battle-Royale by SoyRA
(https://github.com/SoyRA/T6-Battle-Royale):

> MIT License
>
> Copyright (c) 2026 Soy R.A.
>
> Permission is hereby granted, free of charge, to any person obtaining a copy
> of this software and associated documentation files (the "Software"), to deal
> in the Software without restriction, including without limitation the rights
> to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
> copies of the Software, and to permit persons to whom the Software is
> furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all
> copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
> IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
> FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
> AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
> LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
> OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
> SOFTWARE.

# Everything else

Hats, masks, packs, armour, gloves, buildings, props, landmarks, vehicles, trees,
surfaces, decals, gear and the sky were made for this game in Blender with the
scripts in `tools/blender`.

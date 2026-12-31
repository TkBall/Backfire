# Backfire

![The same race in ten slices, from 1974 dots to a modern cockpit](img/share.jpg)

One circuit, ten eras of racing games, with rockets out of both ends.

**Play it:** https://tkball.github.io/Backfire/

Backfire is a browser racing game in the spirit of *Supercars 2* and *Super Off Road Racer*. You pick one of ten circuits and race it ten times. The road never changes. What changes is how the game draws it, from white dots in 1974 to a detailed in-car view today.

| 1974 | 1989 | 1997 | Today |
|---|---|---|---|
| ![White dots on black](img/era1.jpg) | ![Muddy overhead racing](img/era3.jpg) | ![Early textured 3D](img/era7.jpg) | ![The view from inside the car](img/era10.jpg) |

## What is in it

- **Ten circuits:** parkland, desert, harbour streets, mountains, fenland, autumn woods, salt flats, an island, a quarry and docks at dusk
- **Ten eras** of racing-game graphics, with sound and handling that age along with them
- **Four cars to choose from**, each with its own strengths and its own view from the driver's seat, in six colours
- **Seven rivals**, each with their own driving style, who upgrade their cars as you do
- **Weapons that fire forwards and backwards**, plus mines and nitro
- **A season** with points, prize money and a garage, or a single race on any circuit in any era

## Controls

| | Keyboard | Touch |
|---|---|---|
| Steer | Arrows or A and D | Left thumb: buttons up to 1997, a thumb stick from 2002 |
| Accelerate and brake | Up and Down, or W and S | Automatic throttle and a Brake button up to 1997, a lever from 2002: up to accelerate, down to brake |
| Fire forwards / backwards | Space / B | Red up / down buttons |
| Nitro | Shift | Nitro button |
| Camera (3D eras) | C | |
| Pause | P | Pause button |

A gamepad works too, with proportional steering, throttle and brake. From 2002 the touch stick and lever are proportional as well: the further you push, the more you get. If you prefer buttons, choose them in Settings, where you can also show the frame rate.

## Running it on your own computer

There is no build step. The files in this repository are the game. Browsers will not load it by double-clicking `index.html`, so start a small local server in this folder:

    python3 -m http.server 8000

Then open http://localhost:8000

## Where to change things

| Want to change | File |
|---|---|
| Circuit shapes, names, jumps | `js/tracks.js` |
| Speed, grip and scale per era | `js/eras.js` |
| Rival personalities, prices, prizes, weapons | `js/drivers.js` |
| The cars and colours you can choose, and their strengths | `CARS` and `COLOURS` in `js/drivers.js`, pictures in `img/cars` |
| How rivals think | `js/rivals.js` |
| Race rules, damage, pick-ups, and handling from 1974 to 1997 | `js/sim.js` |
| Realistic car physics, 2002 to today: tyres, springs, weight, power | `js/dynamics.js`, `js/gearbox.js` |
| Paint schemes, numbers, wings and wheels (2002 to today) | `js/liveries.js`, chosen per driver in `js/drivers.js` |
| Body shapes of the cars (2002 to today) | `js/shapes.js`, extra parts in `tools/blender/carparts.py`, chosen per driver in `js/drivers.js` |
| Dents, debris and loose wings (2002 to today) | `js/damage3d.js` |
| Solid trees near the road (today, Full detail) | `js/trees3d.js` |
| Colours, trees, hills | `js/scenery.js` |
| What stands around each circuit, 2002 to today | `js/places3d.js`, built from the pieces in `js/kit3d.js` |
| Drawing, 1974 to 1992 | `js/render2d.js` |
| Drawing, 1993 to today | `js/render3d.js`, `js/build3d.js`, `js/cars3d.js`, `js/shaders3d.js` |
| Sound, 1974 to 1997, and music | `js/audio.js` |
| Sound, 2002 to today | `js/recorded.js`, `snd/recordings.js` |
| Difficulty and saving | `js/career.js` |
| Menus and race display | `js/main.js`, `style.css` |

## Credits

- **Car model, 2002 onwards:** ["Car Concept"](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept) by Eric Chadwick, © 2024 Darmstadt Graphics Group GmbH, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Changed here: simplified into three detail levels, reshaped into four body styles with extra parts made in Blender, dented when hit, corner shading baked in, repainted, logos and some parts removed, wings, wheels and trim added. The car pictures used from 1982 to 1992 are made from the same model. This credit must stay.
- **Skies, surfaces, building fronts, rocks, cliffs and desert plants:** [Poly Haven](https://polyhaven.com) and [ambientCG](https://ambientcg.com), CC0. The grandstand, pits and people were modelled, and the light on Harbour Street baked, in [Blender](https://www.blender.org) with the scripts in `tools/blender`.
- **Trees, flat and solid (the palms are our own):** grown with [EZ-Tree](https://github.com/dgreenheck/ez-tree) by Daniel Greenheck, MIT (`licenses/ez-tree-LICENSE.txt`).
- **Sounds, 2002 onwards:** built from CC0 recordings on [OpenGameArt](https://opengameart.org), including work by qubodup and Black Lodge Games.
- **3D library:** [three.js](https://threejs.org), MIT (`licenses/three.js-LICENSE.txt`). `lib/loaders/GLTFLoader.js` has one small change, marked in the file.

## Licence

The game's own code is under the [MIT licence](LICENSE): use it, change it and share it, as long as the licence notice stays with it.

The MIT licence does **not** cover work by other people. Everything listed under Credits keeps its own licence. The one to watch is the car model (`lib/car-model.js` and the car pictures in `img/`), which is CC BY 4.0: if you reuse it, you must credit its author.

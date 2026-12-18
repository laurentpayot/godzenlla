# 枯山水 — Karesansui Garden × 10 m Godzilla

A detailed 3D Japanese garden built from scratch in **three.js**, with a button that
releases a **10-metre-tall Godzilla** who flattens the place.

Served over the local network — everyone on your Wi-Fi/LAN can open it in a browser.

```
./start.sh            # then open the URL it prints
```

```
  local    http://localhost:8080
  network  http://192.168.x.x:8080     <- give this one to your friends
```

---

## What's in the garden

Everything is generated procedurally at runtime — no model files, no image assets.
All textures (grass, raked sand, granite, wood grain, roof tiles, shoji paper,
 Godzilla scales, petals, smoke, scorch marks) are painted onto `<canvas>` elements
at startup.

| Zone | Contents |
|---|---|
| **Pond** | Carved basin, custom GLSL water shader (ripples, fresnel, shore foam, sun specular), 9 swimming koi, lily pads, 46 rim rocks |
| **Bridge** | 15 m arched *taiko-bashi* — 26 planks following a sine arc, curved handrails, gold finials, stone abutments |
| **Pagoda** | 5 storeys, plaster walls, vermilion posts, balconies with railings, shoji windows, curved hip roofs, gilded *sorin* finial |
| **Tea house** | Raised *engawa* veranda, 4 shoji panels, tatami floor, low table, hipped curved roof, wind chime, warm interior light |
| **Torii** | Inclined pillars, curved *kasagi*/*shimaki* beams, *gakuzuka* plaque, *shimenawa* rope with *shide* streamers |
| **Karesansui** | 26 × 19 m raked-sand court with procedurally drawn rake lines and rings around three rock arrangements |
| **Planting** | 8 cherry trees (tapered-tube trunks, branches, blossom clods, falling petals), 6 cloud-pruned pines, a 54-culm bamboo grove, 4 200 instanced grass tufts, hedges, moss mounds |
| **Props** | 8 stone lanterns with flickering lights, *tsukubai* water basin, *jizo* statue, *suzu* bell tower, small shrine, 10 rock clusters, stepping-stone paths, bamboo fence |

**44 destructible structures**, each pre-sliced into ~3 500 rubble chunks.

## Godzilla

Built from ~120 primitive parts in a proper skeletal hierarchy — hips → spine →
chest → neck → head, plus two-bone legs with clawed feet, arms, and an
18-segment tail chain. He is **10.85 m tall** and 15 m nose-to-tail.

- **Skin** — procedural scale texture + bump map, mottled green-grey
- **21 dorsal plates** that glow in a travelling wave when he charges his breath
- **Animations** — walk cycle (alternating hips/knees/ankles, body bob, arm swing,
  phased tail wave), idle breathing, roar, stomp, tail swipe, charge, atomic breath
- **AI director** — picks a target, walks to it, then chooses a stomp, a tail swipe
  or an atomic breath; crushes everything under his feet with every step

## Destruction

- Every structure is split into chunks at build time. Dense/sparse geometry
  (canopies, bamboo, roofs) is **voxelised** so debris is rubble-sized rather than
  one absurd bounding-box slab; solid geometry is split on a grid capped at 2.2 m.
- Tall things **topple** with an accelerating rotation, then shatter on the ground.
- Rigid debris has gravity, ground bounce, friction, spin, settling and shrink-out.
- Atomic breath: an animated noise shader beam that pierces a corridor, vaporising
  objects into blue sparks, scorching the ground and shaking the camera.
- Shockwaves, dust rings, smoke plumes, embers, water splash, scorch decals,
  trauma-based camera shake (applied post-render so OrbitControls never drifts).
- Procedural WebAudio: growl, sub-bass boom, crumbling, beam hum, charge sweep.

## Controls

| Input | Action |
|---|---|
| **🦖 RELEASE GODZILLA** | the whole point |
| `Space` | release / roar |
| `B` | atomic breath |
| `S` | stomp |
| `R` | rebuild the garden |
| `C` | toggle follow / free camera |
| `M` | mute |
| drag / scroll | orbit / zoom |

## Running it

```bash
./start.sh          # port 8080
./start.sh 3000     # or any other port
PORT=3000 ./start.sh
```

The server (`server.mjs`, zero dependencies) binds to `0.0.0.0`, sends
`Cache-Control: no-store` so nobody gets a stale module, and prints every
LAN address it is reachable on. Node 18+ is enough.

## Layout

```
index.html          markup + import map
styles.css          HUD / controls
server.mjs          static server, 0.0.0.0
start.sh            launcher
vendor/             three.js r160 + OrbitControls + BufferGeometryUtils
src/
  main.js           app, lighting, camera, AI director, HUD, render loop
  garden.js         every prop in the garden + chunk pre-slicing
  godzilla.js       the monster: rig, materials, pose/animation
  destruction.js    damage model, toppling, atomic beam
  fx.js             debris physics, GPU particles, shockwaves, scorch, shake
  geom.js           tapered tubes, curved roofs, voxel/pond geometry helpers
  textures.js       procedural canvas textures + value noise
  audio.js          procedural WebAudio SFX
tools/              headless Chrome (CDP) verification harness
```

## Verified

Driven through headless Chrome over CDP (`tools/verify.mjs`): boots with **0 console
errors**, 44 destructibles, water 21.5 × 14.2 m, Godzilla 10.85 m, full
release → roar → breath → rampage sequence, reset/rebuild round-trip, and every
audio path. ~430 draw calls / ~175 k triangles.

# 京庭 Kyōtei Garden — Godzilla Edition

A detailed 3D Japanese garden built with Three.js (1 unit = 1 metre), with a button
that releases a **10-metre Godzilla** which stomps, roars and fires atomic breath
until everything in the garden is destroyed.

## Run it

```bash
npm start          # or: node server.js
```

Then open:

- This machine: http://localhost:8080/
- **Any device on the local network:** http://10.24.68.238:8080/
  (the server binds `0.0.0.0` and prints every LAN address on startup)

Set `PORT=3000 npm start` to use a different port. Three.js is vendored under
`public/vendor/`, so clients need no internet connection.

## What's in the garden

Five-storey pagoda · tea house · koi pond with arched moon bridge · bamboo grove ·
torii gate · pine / cherry-blossom / maple trees · 12 stone lanterns · fences,
hedges, benches, signs, rocks and a waterfall — **63 destructible objects** in all.

## Godzilla

Procedurally modelled (segmented tail, dorsal spines, articulated jaw, claws,
glowing eyes) and scaled so its bounding-box height is **exactly 10.0 m**.
He walks a tour of the garden, then hunts whatever is left. Stomps shake the
camera and kick up dust; trees and lanterns topple, the pagoda and tea house
collapse into rubble, and atomic breath vaporises structures at range.

Deep links: `?release=1&follow=1&dusk=1` (all optional).

## Controls

Drag to orbit · scroll to zoom · right-drag to pan. Buttons: Release Godzilla,
Reset garden, Roar, Atomic breath, Follow cam, camera presets, Day/Dusk, Sound.
All sound effects are synthesized with WebAudio — no audio assets.

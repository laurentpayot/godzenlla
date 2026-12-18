# Kokoro — Japanese Garden

A procedural Three.js Japanese garden with a fully animated 10-meter Godzilla, physical-looking debris, sound, and a restore control.

## Run locally

```sh
npm install
npm run dev
```

Vite binds to `0.0.0.0`. Open the local URL shown in the terminal; other devices on the same network can use the LAN address printed by the server or your machine's local IP.

## Run the LAN server

```sh
npm install
npm run build
npm start
```

The production server listens on `0.0.0.0:3000` and prints each available LAN URL. Set `PORT` to use another port. Allow the selected port through your firewall if devices cannot connect.

## Controls

- Drag to orbit, scroll/pinch to zoom.
- **Release Godzilla** starts the approach and total garden destruction sequence.
- **Restore the garden** resets the scene.
- Sound is optional and is generated with the browser's Web Audio API.

All models, textures, and effects are generated procedurally. Three.js and Vite are the only runtime/build dependencies.

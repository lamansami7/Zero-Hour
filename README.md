# SHADOW PROTOCOL: ZERO HOUR

**Developer:** Amanuel Gebrezghi

**Genre:** cinematic sci-fi first-person action shooter

**Build:** playable browser game prototype with procedural 3D environments

## Run locally

Requirements: Node.js 18+ and npm.

```bash
npm install
npm run dev
```

Open the local Vite URL printed in the terminal (normally `http://localhost:5173`). Keep the server running while you play. Run `npm test` for the gameplay-rules test suite. To create a production bundle, run `npm run build`; generated files go to `dist/`.

## Controls

- **W / A / S / D** — move; **Shift** — sprint; **Ctrl** — crouch; **Space** — jump
- **Mouse** — look; **Left mouse** — fire (hold for pulse fire); **Right mouse** — aim
- **1 / 2 / 3** — switch weapons; **R** — recharge; **E** — interact; **F** — collect supplies; **G** — deploy sonic decoy
- **Esc** — pause / resume
- Controls can be remapped in **Settings → Key bindings**; click a binding, press its replacement, and the HUD hints update.

## Game systems

- Three campaign chapters with persistent objective checkpoints and mission-complete screens
- Training target drills and escalating Survival waves with score, elapsed time, and local best score
- Three distinct fictional first-person weapons, damage/reload/recoil behavior, line-of-sight awareness, squad alerts, search, cover-seeking retreat, and projectiles
- Health, armor, stamina, collectible supply caches, difficulty selection, and recovery
- Procedural city architecture, checkpoint and blacksite dressing, rain, wet road surfaces, emissive windows, real-time shadows, fog, and bloom on higher presets
- Responsive tactical HUD with waypoint projection, interaction prompts, FPS/draw-call telemetry, pause/settings/credits screens, fullscreen, and motion-reduction setting
- Locally synthesized ambience, footsteps, weapons, alerts, and interface cues; settings and campaign checkpoints save in browser storage

## Rendering note

This project uses Three.js with WebGL rendering, post-processing, and procedural assets. It does **not** claim to use Vulkan. Direct Vulkan is not a browser rendering API, so this version prioritizes a broadly compatible, runnable game in the supplied web-preview environment. Mission chapters currently reuse the same modular city route with distinct lighting and location set dressing; they are not separate large streamed levels.

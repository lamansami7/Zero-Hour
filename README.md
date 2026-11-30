# SHADOW PROTOCOL: ZERO HOUR

**Developer:** Yahya Ibrahim
**Genre:** cinematic first-person sci-fi action shooter
**Build:** playable browser prototype with procedural 3D environments

## Run it

Requirements: Node.js 18+ and npm.

```bash
npm install
npm run dev
```

Open the local Vite URL printed in the terminal. For a production bundle, run `npm run build` (output is written to `dist/`).

## Play

- **W / A / S / D** — move; **Shift** — sprint; **Ctrl** — crouch; **Space** — jump
- **Mouse** — look; **Left mouse** — fire; **Right mouse** — aim
- **1 / 2 / 3** — switch weapon; **R** — recharge; **E** — interact; **G** — sonic decoy
- **Esc** — pause / resume

The campaign has three linked mission chapters with persistent checkpoints. Training provides a non-lethal target range; Survival escalates enemy waves. Progress and checkpoints are saved in browser local storage.

## Technical note

This starter build is a browser game using Three.js with its WebGL renderer. It does **not** claim to use Vulkan: direct Vulkan is not a browser rendering API, so this implementation prioritizes a runnable, broadly compatible 3D game in the supplied web-preview environment. The scene uses procedural geometry, real-time lighting and shadows, fog, rain particles, first-person weapons, and synthesized audio cues; external game asset downloads are not required.

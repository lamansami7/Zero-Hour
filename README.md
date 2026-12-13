# SHADOW PROTOCOL: ZERO HOUR

**Developer:** Amanuel Gebrezghi

**Genre:** cinematic sci-fi first-person action shooter (browser game)

**Status:** playable prototype — three campaign chapters, training drills, and
survival waves in a procedural 3D city district. No screenshots are included
in this repository; run the game locally to see it (see below).

## Run locally

Requirements: Node.js 18+ and npm.

```bash
npm install
npm run dev
```

Open the local Vite URL printed in the terminal (normally
`http://localhost:5173`). Keep the server running while you play. A desktop
browser with WebGL 2 and hardware acceleration is required; pointer lock
(mouse capture) is used for aiming, so the game is designed for mouse +
keyboard play.

## Game modes

- **Campaign** — three chapters (_Signal in the Static_, _Ghosts at the Gate_,
  _Shadow Protocol_), each with three objectives, a relay beacon waypoint,
  and persistent checkpoints. Chapters reuse the same modular city route with
  distinct lighting and set dressing; they are not separate streamed levels.
- **Training Simulation** — non-lethal target drills for movement, aiming,
  and weapon handling. Targets respawn in sets of three.
- **Survival Protocol** — escalating waves of hostiles with score, elapsed
  time, resupply between waves, and a locally stored personal best.

## Controls

- **W / A / S / D** — move; **Shift** — sprint; **Ctrl** — crouch; **Space** — jump
- **Mouse** — look; **Left mouse** — fire (hold for pulse fire); **Right mouse** — aim
- **1 / 2 / 3** — switch weapons; **R** — recharge; **E** — interact; **F** — collect supplies; **G** — deploy sonic decoy
- **Esc** — pause / resume; **Enter** — start campaign from the menu
- Controls can be remapped in **Settings → Key bindings**; click a binding,
  press its replacement, and the HUD hints update.

## Game systems

- Three distinct fictional first-person weapons (K-17 Arc Rifle, LX-4 Lumen
  Driver, S-90 Sable Lance) with damage, energy cost, cooldown, and recoil
  differences
- Hostile AI with line-of-sight awareness, squad alerts, search behavior,
  cover-seeking retreat, and projectiles
- Health, armor, stamina, collectible supply caches, difficulty selection
  (Story / Standard / Veteran), and out-of-combat recovery
- Procedural city architecture, checkpoint and blacksite dressing, rain, wet
  road surfaces, emissive windows, real-time shadows, fog, and bloom on
  higher visual presets
- Tactical HUD with waypoint projection, interaction prompts, FPS/draw-call
  telemetry, pause/settings/credits screens, fullscreen, and a
  reduce-camera-motion setting
- Locally synthesized ambience, footsteps, weapons, alerts, and interface
  cues (no bundled audio files); settings and campaign checkpoints save in
  browser storage

## Technology stack

- [Three.js](https://threejs.org/) (WebGL rendering, post-processing)
- [Vite](https://vitejs.dev/) (dev server and production bundler)
- Vanilla JavaScript ES modules — no framework
- Node.js built-in test runner (`node:test`) for the rules test suite

## Development

```bash
npm install        # install dependencies (or: npm ci for a clean install)
npm run dev        # start the Vite dev server
npm test           # run the gameplay-rules and module test suites
npm run lint       # run ESLint
npm run format     # format the codebase with Prettier
npm run format:check  # verify formatting without writing
npm run build      # create a production bundle in dist/
npm run preview    # preview the production bundle
```

GitHub Actions (`.github/workflows/ci.yml`) runs `npm ci`, `npm test`,
`npm run lint`, `npm run format:check`, and `npm run build` on every push
and pull request to `main`.

## Project structure

```
index.html                  # menus, HUD, and settings markup
src/
  main.js                   # renderer, world building, input, AI, HUD, game loop
  game-rules.js             # pure gameplay rules (movement, damage, waves, ...)
  settings.js               # settings validation/normalization
  storage.js                # failure-safe browser storage + save helpers
  weapons.js                # weapon definitions
  missions.js               # campaign mission definitions
  game-state.js             # game-state machine (menu/playing/paused/dead/complete)
  style.css                 # UI stylesheet
  *.test.js                 # deterministic unit tests (node:test)
vite.config.js              # Vite configuration
eslint.config.js            # ESLint flat config
.prettierrc.json            # Prettier configuration
docs/AUDIT.md               # prioritized project audit with evidence
```

## Known limitations

- Desktop mouse + keyboard only for gameplay; menus are touch-friendly, but
  there are no on-screen touch controls for movement/aiming.
- Pointer lock requires a user gesture and is subject to browser cooldowns
  after pressing Esc; if mouse look does not engage after resuming, click
  the game view once to re-capture the mouse.
- The three campaign chapters share one city route with different lighting
  and dressing; they are not separate large streamed levels.
- Fullscreen cannot be re-entered automatically on load (browsers require a
  user gesture); the saved preference is reflected in Settings.
- Fonts load from Google Fonts at runtime; without network access the game
  falls back to system fonts.
- No screenshots are included in this repository.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Security reports: see
[SECURITY.md](SECURITY.md).

## License

No license file is included in this repository, and `package.json` is marked
`"private": true`, so all rights are reserved by the author by default. Add a
LICENSE file before redistributing the project.

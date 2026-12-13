# SHADOW PROTOCOL: ZERO HOUR

**Developer:** Amanuel Gebrezghi

**Genre:** cinematic sci-fi first-person action shooter (browser game)

**Status:** playable browser game — three campaign chapters (each with its own
landmark set piece, enemy mix and weather), training drills, and survival
waves in a procedural 3D city district. Playable with mouse + keyboard or
on-screen touch controls. No screenshots are included in this repository;
run the game locally to see it (see below).

## Run locally

Requirements: Node.js 18+ and npm.

```bash
npm install
npm run dev
```

Open the local Vite URL printed in the terminal (normally
`http://localhost:5173`). Keep the server running while you play. A browser
with WebGL 2 and hardware acceleration is required. Desktop play uses
pointer lock (mouse capture) for aiming; touch devices get on-screen
controls instead (see Controls).

## Game modes

- **Campaign** — three chapters (_Signal in the Static_, _Ghosts at the Gate_,
  _Shadow Protocol_), each with three objectives, a relay beacon waypoint,
  and persistent checkpoints. Chapters share one city corridor — rebuilding
  real level geometry per chapter would be a much larger change — but each
  has its own landmark set piece, lighting/fog mood, rain density, and
  sentinel archetypes: downtown fields scouts, the checkpoint fields heavies,
  the blacksite fields marksmen.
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
- **Touch / coarse-pointer devices** get on-screen controls automatically:
  a left thumbstick to move (push past the outer ring to sprint), a right
  thumbstick to look, and FIRE / AIM / RELOAD / USE / JUMP buttons.
  Touchscreen laptops with a mouse keep the desktop controls.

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
- Accessibility: visible keyboard focus, dialogs with focus trapping and
  Escape-to-close, a screen-reader live region for objectives and critical
  health, `prefers-reduced-motion` honoured on first run, and an audited
  colour palette (`npm run audit:contrast`)
- The menu shows the saved chapter/stage so returning players can see their
  progress before pressing BEGIN CAMPAIGN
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
npm run audit:perf # static hot-path audit (DOM lookups, allocations)
npm run audit:contrast  # WCAG contrast check of the UI palette
npm run verify     # tests + lint + format + contrast + build, in one go
```

GitHub Actions (`.github/workflows/ci.yml`) runs `npm ci`, `npm test`,
`npm run lint`, `npm run format:check`, `npm run audit:contrast`, and
`npm run build` on every push and pull request to `main`.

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
  districts.js              # per-chapter landmark / enemy mix / weather config
  input.js                  # pure stick + look maths shared by touch controls
  dom.js                    # memoised selector lookup used by the HUD
  a11y.js                   # focus-trap helpers for the modal screens
  style.css                 # UI stylesheet
  *.test.js                 # deterministic unit tests (node:test)
scripts/
  perf-audit.mjs            # static hot-path audit
  contrast-audit.mjs        # WCAG contrast audit of the palette
vite.config.js              # Vite configuration
eslint.config.js            # ESLint flat config
.prettierrc.json            # Prettier configuration
docs/AUDIT.md               # prioritized project audit with evidence
docs/PERFORMANCE.md         # measured performance facts and how to profile
```

## Known limitations

- Touch controls are implemented but were not exercised on physical hardware
  in the environment this release was prepared in; treat them as tested by
  logic and markup only. Desktop mouse + keyboard is the primary path.
- Pointer lock requires a user gesture and is subject to browser cooldowns
  after pressing Esc; if mouse look does not engage after resuming, click
  the game view once to re-capture the mouse.
- The three campaign chapters share one city corridor; they differ in
  landmark, mood, weather and enemy composition rather than level geometry.
- Frame rate and GPU timings have not been captured on real hardware; see
  `docs/PERFORMANCE.md` for what was measured and how to profile locally.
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

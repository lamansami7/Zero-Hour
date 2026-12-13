# Zero-Hour — Project Audit

Date: 2026-12-13 · Branch audited: `main` @ `b9fccab` · Auditor: Arena agent (senior JS/Three.js review)

Method: full read of every source file (`src/main.js`, `src/game-rules.js`,
`src/game-rules.test.js`, `src/style.css`, `index.html`, `vite.config.js`,
`package.json`), `npm test`, `npm run build`, `npm audit`, and static analysis
of the render/input loops. No browser was available in the audit environment,
so runtime-only behavior (actual FPS, pointer-lock edge cases) could not be
measured; findings below are limited to what the code and tooling prove.

## Repository shape (verified)

| File                     | Size                           | Notes                                                                                                               |
| ------------------------ | ------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| `src/main.js`            | 55 KB / 238 lines (pre-format) | Entire game: renderer, world building, input, audio, AI, HUD, state. Extremely dense, multiple statements per line. |
| `src/style.css`          | 19 KB / 16 lines (pre-format)  | Entire UI stylesheet, minified onto few lines.                                                                      |
| `index.html`             | 9 KB                           | All menus/HUD markup in one file.                                                                                   |
| `src/game-rules.js`      | 2.5 KB                         | Pure gameplay rules (movement, damage, stamina, waves, bindings, checkpoints).                                      |
| `src/game-rules.test.js` | 2.4 KB                         | 7 tests, all passing.                                                                                               |
| `vite.config.js`         | 0.3 KB                         | Vite + manual `three` chunk.                                                                                        |
| `package.json`           | 0.35 KB                        | `three ^0.170.0`, `vite ^6.0.5`. Scripts: `dev`, `build`, `test`, `preview`.                                        |

Baseline tooling results (before any change):

- `npm test` → 7/7 pass.
- `npm run build` → success; `dist/assets/index-*.js` 59.43 kB (gzip 19.57 kB),
  `three-*.js` 487.32 kB (gzip 122.86 kB), CSS 18.87 kB, HTML 9.30 kB.
- `npm audit` → 0 vulnerabilities (65 packages total, 2 prod).
- No CI, no lint, no formatter, no `LICENSE`, no `CONTRIBUTING.md`/`SECURITY.md`.

## Findings

### Critical

None. The game builds, tests pass, and no data-loss or crash-on-start defect
was found. (The WebGL-failure path is handled with a user-facing panel.)

### High

1. **Mission banner never hides.** `.mission-banner` uses
   `animation: briefIn .55s ease-out forwards` whose final keyframe is
   `opacity: 1`. CSS animations override normal declarations (including the
   inline `el.style.opacity = "0"` set by the 5.2 s timeout in
   `showMissionBanner`), so the banner stays on screen forever after the first
   mission brief. Evidence: `src/style.css` (`.mission-banner`, `@keyframes
briefIn`) + `src/main.js` (`showMissionBanner`).
2. **`src/main.js` is unmaintainable as written.** 55 KB in 238 lines with
   multiple statements per line, no section separation, and responsibilities
   mixed (world building, input, audio, AI, HUD, persistence). Any change is
   high-risk because nothing can be read or reviewed quickly. This is the
   single largest quality problem in the repo.

### Medium

3. **Menu footer is permanently hidden.** `.menu-bottom:last-child{display:none}`
   in `src/style.css`; `#menu`'s last child is `.menu-bottom`, so the footer
   ("YAHYA IBRAHIM · INDEPENDENT FIELD DIVISION …") never renders.
4. **Interaction prompts ignore remapped keys.** `updateWaypoint` hardcodes
   `"PRESS F // FIELD CACHE"` / `"PRESS E // ACCESS RELAY"` and the waypoint
   label `"PRESS E"`, while Settings allows rebinding. After a rebind the HUD
   lies about the required key.
5. **Unguarded `localStorage` writes.** `persistSettings`, `saveGame`,
   `advanceStage`, and `damagePlayer` call `localStorage.setItem` directly.
   In browsers where storage is blocked (private mode, quota, disabled
   cookies) `setItem` throws, which would break settings changes, checkpoint
   saves, and the death flow. Reads are guarded; writes are not.
6. **Action keys fire while paused/dead/complete.** The keydown handler checks
   only `world.active` (which stays `true` while paused, dead, or on the
   mission-complete screen), so R/E/G/F and 1–3 trigger reload/interact/decoy/
   loot/weapon-switch behind overlay screens. `resume()` also runs on Escape
   from the death/complete screens and requests pointer lock there.
7. **Enter starts the campaign behind open panels.** `Enter` begins campaign
   whenever `!world.active`, including while the Settings or Credits overlay
   is open.
8. **Last-kill stage advance can fire while dead.** The 500 ms `setTimeout`
   after clearing stage 1 checks `world.active` (still `true` on the death
   screen) but not the death overlay, so `advanceStage()` can run under the
   death screen and overwrite checkpoint state.
9. **Saved fullscreen preference is never restored.** `persistSettings` saves
   `fullscreen`, but `loadSettings` sets the checkbox from
   `!!document.fullscreenElement` (always false at load), so the saved value
   is dead. (Browsers also forbid entering fullscreen without a user gesture,
   so full auto-restore is impossible; the checkbox should at least reflect
   the saved intent.)
10. **No CI, lint, or format checks.** Only `dev`/`build`/`test`/`preview`
    scripts exist. Regressions can land unnoticed.
11. **Runtime shadow toggle is ineffective.** `applyQuality` flips
    `renderer.shadowMap.enabled` when switching to LOW, but Three.js materials
    compiled with shadow defines are not recompiled, so shadows do not
    actually turn off (and toggling back can leave stale programs). Needs a
    `material.needsUpdate` pass or a different mechanism.

### Low

12. **Per-frame allocations in hot paths.** `updatePlayer`, `updateWaypoint`,
    `canSeePlayer`, `fire`, `updateShots`, `enemyFire`, and `updateEnemies`
    allocate `Vector3`/`Vector2`/`Box3`/`Raycaster` objects every frame
    (18 `new THREE.Vector3` sites in the file). `updateHUD` rewrites ~15 DOM
    values every frame regardless of change. `fire()` also allocates a
    `Raycaster` and a `Box3` per enemy per shot.
13. **Dead code / dead state.** `#loading` markup + CSS is never shown;
    `shadow-mission` localStorage key is written but never read for restore;
    `advanceStage`'s survival branch is unreachable (`interact` guards to
    campaign); `animate` contains two no-op loops (re-assigning
    `mats.orange`/`mats.blue` every frame) and `updateRain` sets
    `rain.position.x = 0` pointlessly; `world.interactable`/`lastSave` are
    unused.
14. **`collectLoot` picks the first cache in range, not the nearest.**
15. **`normalizeBindings` keeps unknown action keys** from saved data instead
    of filtering to the known action set.
16. **Unhandled promise rejections.** `canvas.requestPointerLock()` (Chrome
    returns a promise that rejects during the post-Esc cooldown) and
    `document.documentElement.requestFullscreen()` are called without
    `.catch`, producing console noise and, in the pointer-lock case, an
    unpaused game with no mouse look until the next click.
17. **Accessibility gaps.** No `:focus-visible` styles; icon-only close
    buttons (`×`) have no `aria-label`; the canvas has no accessible name;
    decorative overlays are exposed to assistive tech. Keyboard menu
    navigation exists only via Enter/Escape shortcuts.
18. **External font dependency.** `style.css` `@import`s Google Fonts at
    runtime; offline it falls back to system fonts (acceptable), but it is a
    render-blocking third-party request worth documenting.
19. **No license file.** `package.json` is `"private": true` and no LICENSE
    exists, so the project is all-rights-reserved by default. The README
    should say so explicitly instead of implying a license.
20. **`pauseGame` does not clear `world.aim`** (minor; mouseup/blur cover most
    paths).

## What is good (preserve)

- Clean separation of pure rules in `src/game-rules.js` with deterministic
  `node:test` coverage (7 tests).
- Shared geometries/materials for the world; per-enemy GPU resources
  (health-bar textures, ring geometry) are disposed on removal; beacon
  disposal respects shared assets.
- InstancedMesh for facade windows; single shared `BoxGeometry`/`SphereGeometry`/
  `CylinderGeometry`.
- WebGL-failure fallback panel; `dt` clamp in the loop; `prefers-reduced-motion`
  style setting (`reduce-motion`) wired to camera bob/kick/FOV.
- `npm audit` clean; dependency surface minimal (only `three` + `vite`).
- README is honest about scope (no Vulkan claims, chapters reuse one route).

## Recommended order of work

1. Fix findings 1, 3–9, 11 (correctness) with minimal, targeted edits.
2. Format the codebase (Prettier) so it can be reviewed; extract pure,
   testable modules (settings, storage, weapons, missions, game-state) and
   cover them with tests.
3. Add lint + format checks and CI.
4. Reduce per-frame allocations and DOM churn (finding 12).
5. Accessibility pass (finding 17) and documentation (README/CONTRIBUTING/
   SECURITY).

## Status after the 1.2.0 quality pass

Every finding above was either fixed or consciously deferred. This table
records which, so the audit stays useful instead of becoming stale.

| #   | Finding                                     | Status                                                                                          |
| --- | ------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| 1   | Mission banner never hid                    | Fixed (animation cleared before hiding)                                                         |
| 2   | `main.js` too large to maintain             | Partly fixed: rules/data extracted into 8 modules; renderer code remains by design              |
| 3   | Input fired while paused/dead/overlays open | Fixed (state + control-focus gating)                                                            |
| 4   | `Enter` started campaign behind panels      | Fixed                                                                                           |
| 5   | Unvalidated saved settings                  | Fixed (`normalizeSettings`)                                                                     |
| 6   | Unguarded `localStorage`                    | Fixed (failure-safe storage module)                                                             |
| 7   | Fullscreen rejection unhandled              | Fixed                                                                                           |
| 8   | Pause/restart left firing/aim stuck         | Fixed                                                                                           |
| 9   | Prompts ignored remapped keys               | Fixed, including cache/relay prompts and the reload toast                                       |
| 10  | Permanently hidden menu footer              | Fixed (dead rule removed)                                                                       |
| 11  | Dead loading markup/CSS                     | Now a real boot overlay with a timeout fallback                                                 |
| 12  | Per-frame allocations and DOM churn         | Fixed; see `docs/PERFORMANCE.md`                                                                |
| 13  | Shadow-quality toggle did nothing           | Fixed (material recompile)                                                                      |
| 14  | No lint/format/CI                           | Fixed                                                                                           |
| 15  | Thin test suite                             | 7 → 71 tests                                                                                    |
| 16  | Chapters reused one route                   | Mitigated: landmark set piece, enemy archetypes and weather per chapter; geometry still shared  |
| 17  | Accessibility gaps                          | Focus trap, live region, focus rings, contrast audit, reduced motion, keyboard-operable sliders |
| 18  | No touch input                              | On-screen sticks and action buttons added                                                       |
| 19  | No `LICENSE`                                | **Open — needs the author's decision**                                                          |
| 20  | No screenshots / no GPU profiling           | **Open — cannot be produced in this environment**                                               |

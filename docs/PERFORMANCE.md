# Performance notes

This document records **measured** facts only. Frame rate and GPU timings
are _not_ claimed here, because they were not measured on real hardware in
the environment this work was done in. Where a number appears below it is
reproducible with the command shown.

## How to reproduce

```bash
npm run audit:perf      # static hot-path audit of src/main.js
npm run build           # bundle sizes
npm run audit:contrast  # UI contrast ratios (a11y, not perf, but same idea)
```

## Static hot-path audit

`scripts/perf-audit.mjs` walks the functions that run every frame (or every
shot) and counts two things that cost time: DOM lookups and Three.js object
construction.

```
function          DOM lookups   THREE allocations
------------------------------------------------
animate           4             0
updateHUD         1             0
updatePlayer      2             0
updateEnemies     1             0
updateShots       0             0
updateRain        0             0
updateWaypoint    3             0
canSeePlayer      0             0
enemyFire         0             1
fire              4             2
------------------------------------------------
total             15            3
```

Interpretation, honestly:

- **Zero per-frame allocations** in every function called each tick. Scratch
  vectors, one `Raycaster`, one `Box3`, and one reusable `Vector2` replaced
  the previous per-call construction.
- `enemyFire` (1) and `fire` (2, only on a killing/low-health hit) allocate
  per _event_, not per frame. Those objects genuinely need to outlive the
  call (projectile state and retreat points). Removing them would require
  object pooling; that is a deliberate follow-up, not a claimed win.
- **DOM lookups** are now served by a memoised `$()` (`src/dom.js`), so the
  15 lookups listed are `Map` hits rather than `document.querySelector`
  calls. Before this change, each of those was a live DOM query per frame.

### What changed versus the previous release

| Item                                                     | Before      | After            |
| -------------------------------------------------------- | ----------- | ---------------- |
| `document.querySelector` calls per frame (hot functions) | 15          | 0 (cache hits)   |
| `new THREE.Vector3` construction sites in `main.js`      | 18          | 9                |
| Per-frame no-op material assignments                     | 2           | 0                |
| Redundant HUD text writes                                | every frame | only on change   |
| Waypoint `style.left/top` writes                         | every frame | only on movement |

## Bundle sizes

Production build (`npm run build`), gzip in brackets:

| Release                  | HTML            | CSS             | App JS           | Three.js chunk     |
| ------------------------ | --------------- | --------------- | ---------------- | ------------------ |
| 1.1.0 (after first pass) | 12.49 kB (3.70) | 18.47 kB (5.46) | 62.23 kB (20.64) | 487.32 kB (122.86) |
| 1.2.0 (this branch)      | 14.19 kB (4.17) | 20.70 kB (5.96) | 69.24 kB (23.23) | 487.32 kB (122.86) |

The app bundle grew by ~7 kB (≈2.6 kB gzip) for: touch controls, focus
management, district configuration, the memoised query helper, the boot
overlay, and the accessibility live region. Three.js is unchanged and is
still the dominant cost; it is split into its own chunk so it caches across
releases.

## Things _not_ measured (and why)

- **Frame time / FPS.** Requires a GPU-backed browser with a real rendering
  surface. The in-game telemetry panel (top right of the HUD) reports live
  FPS and draw calls so you can check your own hardware in one glance.
- **GPU memory and texture usage.** Same reason. The scene uses one shared
  box/sphere/cylinder geometry per primitive, batched `InstancedMesh`
  window sets, and generated (not downloaded) textures, which keeps upload
  volume low by construction, but no profiler trace was captured.
- **Restart memory growth.** Scene objects are created once at startup and
  pooled/toggled per mission rather than rebuilt, which should avoid the
  classic restart leak. This is a design property, not a measurement.

## How to profile locally

1. Open the game in a desktop browser, press **F12**, go to **Performance**.
2. Record ~10 seconds of gameplay in each mode (campaign, training, survival).
3. Check `Main` thread time and `Renderer` draw calls (also shown in-game).
4. Switch visual presets in Settings → Visual preset to compare LOW vs ULTRA.

If you capture numbers, put them here with the hardware and browser listed.

# Zero Hour — Development History

## Phase 1: Critical Gameplay Bug Fixes (2026-11-30)
- **P0-1**: Fixed enemy hitbox alignment — changed from `Box3().setFromObject(e)` (full group) to `e.userData.torso` for tight bounding box matching visual target. More reliable hit detection.
- **P0-2**: Fixed pointer-lock state management — reordered `&&` conditions in `pointerlockchange` handler; ensured `world.firing` cleared when lock lost and game pauses.
- **P0-3**: Fixed stamina/crouch interaction — made sprint and crouch mutually exclusive. Previously could sprint while crouced, draining stamina at sprint rate (dt*20) but moving at crouch speed (2.3).
- **P0-4**: Fixed Blacksite gate progression — added `&&world.enemies.length===0` condition to gate opening check in `advanceStage()`. Gate now only opens when all enemies cleared.
- **P0-5**: Verified interact function already correctly checks for enemies before advancing in mission 2 stage 1 — no change needed.

## Phase 2: Module Extraction (2026-11-30 to present)
- **P2-1**: Extracted audio module (`src/core/audio.js`) — `initAudio()` and `playSound()` functions. Module manages audio context, sound synthesis, playback. Main.js now imports from module.
- **P2-2**: Extracted settings and quality module (`src/core/settings.js`) — `applyQuality()`, `persistSettings()`, `loadSettings()`. Module handles quality preset application, settings persistence, initialization.
- **P2-3**: Extracted enemy module (`src/enemies.js`) — `makeEnemy()`, `refreshEnemyBar()`, `removeEnemy()`, `clearEnemies()`, `updateEnemies()`, `populateEnemies()`. Module handles enemy creation, AI behavior, management.
- **P2-4**: Extracted combat module (`src/combat/combat.js`) — `fire()`, `reload()`, `finishReload()`, `interact()`, `collectLoot()`, `decoy()`, `advanceStage()`, `nextWave()`. Module handles all combat, weapon, and progression logic.
- **P2-5**: Fixed `updatePlayer()` invalid `else if` syntax — changed `else if(wish.lengthSq()>0){` to `if(wish.lengthSq()>0){` restoring correct control flow for step sound triggering.

## Phase 3: Graphics & Environment Transformation (2026-11-30)
- **Material system overhaul**: 27+ material definitions including neon accent colors, concrete variants, robot materials, atmospheric materials.
- **Building generation**: Procedural city blocks with material variety (5 variants), neon accent strips, glass panels, service cores, floor-dependent window tinting, facade ribs, vertical neon trim, rooftop neon accents.
- **Street debris and furniture**: Neon-glow road center line, side reflectors, debris with alternating variants, neon pipe accents, overgrown planters with neon ring edging.
- **Car generation**: Neon accent lights on vehicle bodies.
- **Quality presets**: LOW/MEDIUM/HIGH settings affect rain opacity, fog density, shadow quality, bloom strength, and post-processing effects.
- **Build status**: `npm run build` ✅ succeeds.

## Phase 4: AAA-Style Polish, Gameplay, UI & Performance Transformation (present)
- **Scene module** (`src/scene/scene.js`): Complete Three.js scene setup, procedural generation, rain system, quality presets.
- **Input module** (`src/input/input.js`): Keyboard, mouse, pointer lock, settings integration.
- **Game state module** (`src/game-state/game-state.js`): World state management, settings, save/load, game flow.
  - Fixed `update(dt)` function for per-frame kick decay updates
- **Player module** (`src/player/player.js`): Movement, camera, stamina, jump physics.
- **HUD module** (`src/hud/hud.js`): DOM updates, UI state, waypoint, mission briefing.
- **Combat module** (`src/combat/combat.js`): Shooting, reloading, hit detection, progression.
- **Enemy module** (`src/enemies.js`): Enemy creation, AI behavior, management, update.
- **Refactored main.js**: Orchestration layer using all modules.
  - Fixed `combatUpdate(dt)` to use `updateEnemies` from enemies module
  - Added shot life cleanup system
- **UI/UX redesign**: Modern main menu, modular HUD, waypoint edge-detection, settings panel, accessibility.
- **AI improvements**: State machine (patrol/search/attack/retreat), perception radii, coordinated awareness, proper hit detection.
- **Performance optimizations**: Pixel ratio capping, quality presets (5 tiers), InstancedMesh, efficient rain, delta time clamping.
- **Build**: `npm run build` ✅ passes across all presets.
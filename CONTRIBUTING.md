# Contributing to Zero-Hour

Thanks for your interest in improving Zero-Hour. This document describes how
to set up, test, and submit changes.

## Setup

Requirements: Node.js 18+ and npm.

```bash
npm ci        # clean, reproducible install
npm run dev   # start the dev server (http://localhost:5173)
```

## Before you submit

Run the full check suite — the same commands CI runs:

```bash
npm test
npm run lint
npm run format:check
npm run build
```

- `npm test` runs the deterministic unit tests (`node:test`). Pure logic
  lives in `src/game-rules.js`, `src/settings.js`, `src/storage.js`,
  `src/weapons.js`, `src/missions.js`, and `src/game-state.js`; add tests
  there when you change rules. Tests must be deterministic — no randomness,
  timers, or network.
- `npm run lint` runs ESLint. Keep it clean.
- `npm run format` formats with Prettier; run it before committing so
  `format:check` passes.
- `npm run build` must succeed.

## Guidelines

- Preserve existing game modes, missions, and features. Do not remove
  functionality for visual simplicity.
- Keep gameplay rules pure and testable; keep DOM/Three.js code in
  `src/main.js` thin and delegate to the rule modules.
- Do not add runtime dependencies without discussion; dev-only tooling
  (lint/format) is acceptable.
- Do not commit `dist/`, `node_modules/`, or other build artifacts.
- One logical change per pull request, with a clear description of what
  changed and why.

## Pull requests

- Branch from `main`, push your branch, and open a pull request against
  `main`.
- Include test/build results and note any known limitations.
- Do not merge your own PR unless asked; maintainers review first.

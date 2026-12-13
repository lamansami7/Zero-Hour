#!/usr/bin/env node
/**
 * Static performance audit for src/main.js.
 *
 * This does not measure frame time (that needs a GPU-backed browser). It
 * counts the things that are known to cost time per frame and are visible
 * in the source, so regressions show up in review and in CI output:
 *
 *   - how many DOM lookups each hot function performs
 *   - how many expensive Three.js objects are constructed
 *
 * Run: node scripts/perf-audit.mjs
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(join(here, "..", "src", "main.js"), "utf8");

/** Every function body, by name (top-level function declarations only). */
function functions(src) {
  const out = new Map();
  const re = /^function\s+([A-Za-z0-9_$]+)\s*\([^)]*\)\s*\{/gm;
  let match;
  while ((match = re.exec(src))) {
    const start = re.lastIndex;
    let depth = 1;
    let i = start;
    while (i < src.length && depth > 0) {
      const ch = src[i];
      if (ch === "{") depth++;
      else if (ch === "}") depth--;
      i++;
    }
    out.set(match[1], src.slice(start, i - 1));
  }
  return out;
}

const count = (text, re) => (text.match(re) ?? []).length;
const domLookups = /\$\("#[^"]+"\)/g;
const allocs =
  /new\s+THREE\.(Vector[234]|Raycaster|Box3|Mesh|Group|TorusGeometry|SphereGeometry|CylinderGeometry|CircleGeometry|PlaneGeometry|InstancedMesh|CanvasTexture)\b/g;

const fns = functions(source);

// Functions that run once per animation frame or once per shot/hit.
const HOT = [
  "animate",
  "updateHUD",
  "updatePlayer",
  "updateEnemies",
  "updateShots",
  "updateRain",
  "updateWaypoint",
  "canSeePlayer",
  "enemyFire",
  "fire",
];

const rows = HOT.filter((name) => fns.has(name)).map((name) => {
  const body = fns.get(name);
  return {
    function: name,
    domLookups: count(body, domLookups),
    allocations: count(body, allocs),
  };
});

const total = rows.reduce(
  (acc, r) => ({
    domLookups: acc.domLookups + r.domLookups,
    allocations: acc.allocations + r.allocations,
  }),
  { domLookups: 0, allocations: 0 },
);

const pad = (v, n) => String(v).padEnd(n);
console.log("Zero-Hour static hot-path audit (src/main.js)\n");
console.log(pad("function", 18) + pad("DOM lookups", 14) + "THREE allocations");
console.log("-".repeat(48));
for (const r of rows)
  console.log(pad(r.function, 18) + pad(r.domLookups, 14) + r.allocations);
console.log("-".repeat(48));
console.log(
  pad("total", 18) + pad(total.domLookups, 14) + total.allocations + "\n",
);
console.log(
  "DOM lookups use a memoised $(), so after the first frame these are\n" +
    "Map hits rather than document.querySelector calls. Allocations should\n" +
    "stay at zero in per-frame paths (scratch vectors are reused).",
);

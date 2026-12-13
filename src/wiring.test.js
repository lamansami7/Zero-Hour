import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

/**
 * Wiring contract tests.
 *
 * The game is a single page whose script drives a fixed DOM. A selector
 * typo, a renamed id, or a binding button with no handler is invisible to
 * the rule tests but breaks the game at runtime. These checks read the
 * real markup and the real script and assert they still agree, so a
 * refactor cannot silently orphan part of the UI.
 */

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const html = readFileSync(join(root, "index.html"), "utf8");
const main = readFileSync(join(root, "src", "main.js"), "utf8");

const htmlIds = new Set(
  Array.from(html.matchAll(/\bid="([^"]+)"/g), (m) => m[1]),
);

const selectorIds = Array.from(
  main.matchAll(/\$\("#([A-Za-z0-9_-]+)"\)/g),
  (m) => m[1],
);

test("index.html defines at least the core screens", () => {
  for (const id of ["menu", "hud", "game", "pause", "death", "settings-panel"])
    assert.ok(htmlIds.has(id), `missing #${id}`);
});

test("every element id in index.html is unique", () => {
  const seen = new Set();
  const duplicates = [];
  for (const m of html.matchAll(/\bid="([^"]+)"/g)) {
    if (seen.has(m[1])) duplicates.push(m[1]);
    seen.add(m[1]);
  }
  assert.deepEqual(duplicates, [], `duplicate ids: ${duplicates.join(", ")}`);
});

test("every #id selector used in main.js exists in index.html", () => {
  const missing = [...new Set(selectorIds)].filter((id) => !htmlIds.has(id));
  assert.deepEqual(
    missing,
    [],
    `main.js queries ids that index.html does not define: ${missing.join(", ")}`,
  );
});

test("main.js references a realistic number of ids (guards the regex)", () => {
  // If the lookup style changes, this test should be updated rather than
  // silently passing with an empty list.
  assert.ok(selectorIds.length > 40, `only found ${selectorIds.length}`);
});

test("every key-binding button maps to a real action in main.js", () => {
  const bindActions = Array.from(
    html.matchAll(/data-bind="([A-Za-z0-9_-]+)"/g),
    (m) => m[1],
  );
  assert.ok(bindActions.length >= 8);

  const defaults = main.match(/const defaultBindings = \{([\s\S]*?)\n\};/);
  assert.ok(defaults, "defaultBindings block not found in main.js");
  const known = new Set(
    Array.from(defaults[1].matchAll(/^\s*([A-Za-z0-9_]+):/gm), (m) => m[1]),
  );

  const orphaned = bindActions.filter((a) => !known.has(a));
  assert.deepEqual(
    orphaned,
    [],
    `binding buttons with no action: ${orphaned.join(", ")}`,
  );
});

test("every action in main.js has a settings button to remap it", () => {
  const defaults = main.match(/const defaultBindings = \{([\s\S]*?)\n\};/);
  const known = Array.from(
    defaults[1].matchAll(/^\s*([A-Za-z0-9_]+):/gm),
    (m) => m[1],
  );
  const buttons = new Set(
    Array.from(html.matchAll(/data-bind="([A-Za-z0-9_-]+)"/g), (m) => m[1]),
  );
  const unreachable = known.filter((a) => !buttons.has(a));
  assert.deepEqual(
    unreachable,
    [],
    `actions with no remap button: ${unreachable.join(", ")}`,
  );
});

test("HUD hint elements exist for every movement binding", () => {
  for (const id of [
    "move-hint",
    "sprint-hint",
    "jump-hint",
    "crouch-hint",
    "reload-hint",
    "interact-hint",
    "loot-hint",
    "decoy-hint",
    "training-controls",
  ])
    assert.ok(htmlIds.has(id), `missing hint element #${id}`);
});

test("the accessibility live region and loading state exist", () => {
  assert.ok(htmlIds.has("sr-status"), "missing live region #sr-status");
  assert.ok(htmlIds.has("loading"), "missing loading state #loading");
});

test("every local import in main.js is actually exported", () => {
  const imports = Array.from(
    main.matchAll(/import\s*\{([^}]+)\}\s*from\s*"\.\/([^"]+)"/g),
  );
  assert.ok(imports.length >= 6, "expected several local imports");
  const missing = [];
  for (const [, names, file] of imports) {
    const source = readFileSync(join(root, "src", file), "utf8");
    const exported = new Set([
      ...Array.from(
        source.matchAll(
          /^\s*export\s+(?:async\s+)?(?:function|const|let|var|class)\s+([A-Za-z0-9_$]+)/gm,
        ),
        (m) => m[1],
      ),
      ...Array.from(source.matchAll(/export\s*\{([^}]+)\}/g), (m) =>
        m[1]
          .split(",")
          .map((part) =>
            part
              .trim()
              .split(/\s+as\s+/)
              .pop(),
          )
          .filter(Boolean),
      ).flat(),
    ]);
    for (const raw of names.split(",")) {
      const name = raw.trim().split(/\s+as\s+/)[0];
      if (!name) continue;
      if (!exported.has(name)) missing.push(`${file}: ${name}`);
    }
  }
  assert.deepEqual(missing, [], `imported but not exported: ${missing}`);
});

test("every local module import points at a file that exists", () => {
  const files = [
    "main.js",
    "settings.js",
    "storage.js",
    "game-rules.js",
    "districts.js",
    "dom.js",
    "a11y.js",
    "input.js",
  ];
  const broken = [];
  for (const file of files) {
    const source = readFileSync(join(root, "src", file), "utf8");
    for (const m of source.matchAll(/from\s+"\.\/([^"]+)"/g)) {
      try {
        readFileSync(join(root, "src", m[1]), "utf8");
      } catch {
        broken.push(`${file} -> ./${m[1]}`);
      }
    }
  }
  assert.deepEqual(broken, [], `missing modules: ${broken.join(", ")}`);
});

test("the canvas is labelled and decorative layers are hidden", () => {
  assert.match(html, /<canvas[^>]*aria-label="/);
  assert.match(html, /class="grain" aria-hidden="true"/);
  assert.match(html, /class="vignette" aria-hidden="true"/);
});

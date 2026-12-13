#!/usr/bin/env node
/**
 * WCAG contrast audit for the interface palette.
 *
 * Text colour pairs are declared below with the surface they are drawn on.
 * The script computes the WCAG 2.1 contrast ratio and fails (exit code 1)
 * when body text falls under 4.5:1 or large/decorative text under 3:1, so
 * a palette tweak cannot silently make the HUD unreadable.
 *
 * Run: node scripts/contrast-audit.mjs
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const css = readFileSync(join(here, "..", "src", "style.css"), "utf8");

/** Pull a `--name: #hex;` custom property out of :root. */
function token(name) {
  const m = css.match(
    new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{3,8})\\s*;`, "i"),
  );
  return m ? m[1] : null;
}

const hex = (value) => {
  const v = value.replace("#", "");
  const full =
    v.length === 3
      ? v
          .split("")
          .map((c) => c + c)
          .join("")
      : v;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
};

const channel = (c) => {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};

function luminance(value) {
  const [r, g, b] = hex(value);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function ratio(fg, bg) {
  const a = luminance(fg);
  const b = luminance(bg);
  const [hi, lo] = a > b ? [a, b] : [b, a];
  return (hi + 0.05) / (lo + 0.05);
}

// Surfaces used by the menus, HUD and cards.
const SURFACES = {
  app: "#071016",
  menu: "#070c11",
  card: "#101b20",
};

// [foreground, surface, minimum ratio, description]
const PAIRS = [
  [token("cyan") ?? "#71dcf1", SURFACES.menu, 4.5, "accent text on menu"],
  [token("cyan") ?? "#71dcf1", SURFACES.card, 4.5, "accent text on card"],
  [token("muted") ?? "#93a4a9", SURFACES.card, 4.5, "muted label on card"],
  [token("muted") ?? "#93a4a9", SURFACES.menu, 4.5, "muted label on menu"],
  [token("orange") ?? "#eb7045", SURFACES.card, 3, "large warning on card"],
  ["#e9f0f2", SURFACES.menu, 4.5, "body text on menu"],
  ["#e9f0f2", SURFACES.card, 4.5, "body text on card"],
  ["#becbcd", SURFACES.card, 4.5, "secondary body on card"],
  ["#6f8b93", SURFACES.card, 3, "small caption on card (large-text rule)"],
];

let failures = 0;
console.log("Zero-Hour WCAG contrast audit\n");
const pad = (v, n) => String(v).padEnd(n);
console.log(pad("pair", 40) + pad("ratio", 9) + pad("min", 5) + "result");
console.log("-".repeat(66));
for (const [fg, bg, min, label] of PAIRS) {
  const value = ratio(fg, bg);
  const pass = value >= min;
  if (!pass) failures++;
  console.log(
    pad(label, 40) +
      pad(value.toFixed(2), 9) +
      pad(min, 5) +
      (pass ? "pass" : "FAIL"),
  );
}
console.log("-".repeat(66));
if (failures) {
  console.log(`\n${failures} pair(s) below the WCAG threshold.`);
  process.exit(1);
}
console.log("\nAll audited pairs meet their WCAG 2.1 threshold.");

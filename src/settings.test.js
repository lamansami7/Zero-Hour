import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_SETTINGS, normalizeSettings } from "./settings.js";

const defaultBindings = { forward: "KeyW", backward: "KeyS" };

test("normalizeSettings returns defaults for missing or invalid input", () => {
  assert.deepEqual(normalizeSettings(null, defaultBindings), {
    ...DEFAULT_SETTINGS,
    bindings: { ...defaultBindings },
  });
  assert.deepEqual(normalizeSettings("nope", defaultBindings), {
    ...DEFAULT_SETTINGS,
    bindings: { ...defaultBindings },
  });
  assert.deepEqual(normalizeSettings(undefined), { ...DEFAULT_SETTINGS });
});

test("normalizeSettings clamps numeric ranges", () => {
  assert.equal(normalizeSettings({ sensitivity: 99 }).sensitivity, 2);
  assert.equal(normalizeSettings({ sensitivity: 0.01 }).sensitivity, 0.4);
  assert.equal(normalizeSettings({ sensitivity: NaN }).sensitivity, 1);
  assert.equal(normalizeSettings({ volume: -1 }).volume, 0);
  assert.equal(normalizeSettings({ volume: 5 }).volume, 1);
  assert.equal(normalizeSettings({ volume: "loud" }).volume, 0.35);
  assert.equal(normalizeSettings({ sensitivity: 1.5 }).sensitivity, 1.5);
});

test("normalizeSettings only accepts known quality and difficulty values", () => {
  assert.equal(normalizeSettings({ quality: "ULTRA" }).quality, "ULTRA");
  assert.equal(normalizeSettings({ quality: "POTATO" }).quality, "HIGH");
  assert.equal(normalizeSettings({ quality: "high" }).quality, "HIGH");
  assert.equal(
    normalizeSettings({ difficulty: "veteran" }).difficulty,
    "veteran",
  );
  assert.equal(
    normalizeSettings({ difficulty: "nightmare" }).difficulty,
    "standard",
  );
});

test("normalizeSettings coerces boolean flags", () => {
  assert.equal(normalizeSettings({ reduceMotion: true }).reduceMotion, true);
  assert.equal(normalizeSettings({ reduceMotion: 1 }).reduceMotion, true);
  assert.equal(normalizeSettings({}).reduceMotion, false);
  assert.equal(normalizeSettings({ fullscreen: "yes" }).fullscreen, true);
});

test("normalizeSettings validates bindings against the defaults", () => {
  const settings = normalizeSettings(
    { bindings: { forward: "ArrowUp", bogus: "KeyZ" } },
    defaultBindings,
  );
  assert.deepEqual(settings.bindings, { forward: "ArrowUp", backward: "KeyS" });
  const conflict = normalizeSettings(
    { bindings: { forward: "KeyS", backward: "KeyS" } },
    defaultBindings,
  );
  assert.deepEqual(conflict.bindings, { ...defaultBindings });
});

import test from "node:test";
import assert from "node:assert/strict";
import {
  createSafeStorage,
  loadCheckpoint,
  loadSurvivalBest,
  saveCheckpoint,
  saveSurvivalBest,
} from "./storage.js";

function memoryBacking() {
  const data = new Map();
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
  };
}

function throwingBacking() {
  return {
    getItem: () => {
      throw new Error("denied");
    },
    setItem: () => {
      throw new Error("denied");
    },
  };
}

test("safe storage round-trips values and JSON", () => {
  const store = createSafeStorage(memoryBacking());
  assert.equal(store.get("missing"), null);
  assert.equal(store.set("k", "v"), true);
  assert.equal(store.get("k"), "v");
  assert.equal(store.setJSON("j", { a: 1 }), true);
  assert.deepEqual(store.getJSON("j", null), { a: 1 });
  assert.equal(store.getJSON("missing", "fallback"), "fallback");
});

test("safe storage fails soft when the backing store throws", () => {
  const store = createSafeStorage(throwingBacking());
  assert.equal(store.get("k"), null);
  assert.equal(store.set("k", "v"), false);
  assert.equal(store.getJSON("k", "fallback"), "fallback");
  assert.equal(store.setJSON("k", {}), false);
});

test("safe storage tolerates a missing backing store", () => {
  const store = createSafeStorage(null);
  assert.equal(store.get("k"), null);
  assert.equal(store.set("k", "v"), false);
  assert.equal(store.getJSON("k", 42), 42);
});

test("checkpoint save and load round-trip through validation", () => {
  const store = createSafeStorage(memoryBacking());
  assert.deepEqual(loadCheckpoint(store), { mission: 0, stage: 0 });
  assert.equal(saveCheckpoint(store, { mission: 2, stage: 1 }), true);
  assert.deepEqual(loadCheckpoint(store), { mission: 2, stage: 1 });
  // Out-of-range values are normalized on save.
  saveCheckpoint(store, { mission: 9, stage: 9 });
  assert.deepEqual(loadCheckpoint(store), { mission: 0, stage: 0 });
});

test("corrupt checkpoint JSON falls back to the start", () => {
  const store = createSafeStorage(memoryBacking());
  store.set("shadow-checkpoint", "{not json");
  assert.deepEqual(loadCheckpoint(store), { mission: 0, stage: 0 });
});

test("survival best only increases", () => {
  const store = createSafeStorage(memoryBacking());
  assert.equal(loadSurvivalBest(store), 0);
  assert.equal(saveSurvivalBest(store, 500), 500);
  assert.equal(saveSurvivalBest(store, 300), 500);
  assert.equal(saveSurvivalBest(store, 900), 900);
  assert.equal(loadSurvivalBest(store), 900);
  assert.equal(saveSurvivalBest(store, NaN), 900);
});

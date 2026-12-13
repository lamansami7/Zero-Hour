import test from "node:test";
import assert from "node:assert/strict";
import {
  DISTRICTS,
  districtAt,
  enemyArchetypes,
  rainIntensity,
} from "./districts.js";

test("every district is complete and frozen", () => {
  assert.equal(DISTRICTS.length, 3);
  assert.ok(Object.isFrozen(DISTRICTS));
  for (const d of DISTRICTS) {
    assert.equal(typeof d.id, "string");
    assert.ok(d.label.startsWith("NOVA-7"));
    assert.ok(["relay", "checkpoint", "core"].includes(d.landmark));
    assert.ok(Array.isArray(d.enemyMix) && d.enemyMix.length > 0);
    assert.ok(Object.isFrozen(d.enemyMix));
    assert.ok(d.rain >= 0 && d.rain <= 1);
    assert.ok(Number.isInteger(d.accent));
  }
});

test("district ids are unique", () => {
  const ids = DISTRICTS.map((d) => d.id);
  assert.equal(new Set(ids).size, ids.length);
});

test("districtAt falls back safely", () => {
  assert.equal(districtAt(1).id, "checkpoint");
  assert.equal(districtAt(2).id, "blacksite");
  assert.equal(districtAt(99).id, "downtown");
  assert.equal(districtAt(-1).id, "downtown");
  assert.equal(districtAt(1.5).id, "downtown");
  assert.equal(districtAt(undefined).id, "downtown");
});

test("enemyArchetypes follows the district mix and the requested count", () => {
  const downtown = districtAt(0);
  assert.deepEqual(enemyArchetypes(downtown, 3), [0, 0, 0]);
  assert.deepEqual(enemyArchetypes(downtown, 6), [0, 0, 0, 1, 2, 0]);
  assert.deepEqual(enemyArchetypes(downtown, 0), []);
  assert.deepEqual(enemyArchetypes(downtown, -2), []);
  assert.deepEqual(enemyArchetypes(downtown, NaN), []);
  assert.deepEqual(enemyArchetypes(undefined, 2), [0, 0]);
  // Each chapter leads with its own archetype.
  assert.equal(enemyArchetypes(districtAt(1), 1)[0], 1);
  assert.equal(enemyArchetypes(districtAt(2), 1)[0], 2);
  // Every archetype must map onto an existing weapon-independent enemy kind.
  for (const archetype of enemyArchetypes(downtown, 9))
    assert.ok([0, 1, 2].includes(archetype));
});

test("rainIntensity clamps and defaults", () => {
  assert.equal(rainIntensity(districtAt(2)), 0.25);
  assert.equal(rainIntensity({ rain: 5 }), 1);
  assert.equal(rainIntensity({ rain: -3 }), 0);
  assert.equal(rainIntensity({ rain: "wet" }), 0.55);
  assert.equal(rainIntensity(null), 0.55);
});

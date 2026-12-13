import test from "node:test";
import assert from "node:assert/strict";
import {
  enemyShotInterval,
  isInRange,
  moveSpeed,
  normalizeBindings,
  normalizeCheckpoint,
  recoverStamina,
  resolveDamage,
  waveSize,
} from "./game-rules.js";

test("movement is normalized across stance and sprint choices", () => {
  assert.equal(moveSpeed(), 5.2);
  assert.equal(moveSpeed({ sprinting: true }), 8.5);
  assert.equal(moveSpeed({ crouching: true, sprinting: true }), 2.3);
});

test("stamina drains and recovers without escaping its bounds", () => {
  assert.equal(recoverStamina(50, 1, true), 30);
  assert.equal(recoverStamina(5, 1, true), 0);
  assert.equal(recoverStamina(95, 1, false), 100);
});

test("armor absorbs up to three quarters of incoming damage before health", () => {
  assert.deepEqual(resolveDamage(100, 60, 10), {
    health: 97.5,
    armor: 52.5,
    absorbed: 7.5,
    dealt: 2.5,
  });
  assert.deepEqual(resolveDamage(90, 20, 40), {
    health: 70,
    armor: 0,
    absorbed: 20,
    dealt: 20,
  });
});

test("difficulty scales hostile damage and attack cadence", () => {
  assert.equal(resolveDamage(100, 0, 10, "story").health, 93.5);
  assert.equal(resolveDamage(100, 0, 10, "veteran").health, 86.5);
  assert.ok(enemyShotInterval(2, "veteran") < enemyShotInterval(2, "standard"));
  assert.ok(enemyShotInterval(2, "story") > enemyShotInterval(2, "standard"));
});

test("survival wave population scales but stays within the cap", () => {
  assert.equal(waveSize(1), 4);
  assert.equal(waveSize(4), 7);
  assert.equal(waveSize(100), 9);
});

test("key bindings accept unique keys and fall back safely on conflicts", () => {
  const defaults = { forward: "KeyW", back: "KeyS" };
  assert.deepEqual(normalizeBindings({ forward: "ArrowUp" }, defaults), {
    forward: "ArrowUp",
    back: "KeyS",
  });
  assert.deepEqual(
    normalizeBindings({ forward: "KeyS", back: "KeyS" }, defaults),
    defaults,
  );
  assert.deepEqual(normalizeBindings(null, defaults), defaults);
});

test("interaction range and checkpoint data are validated", () => {
  assert.equal(isInRange(3, 3.1), true);
  assert.equal(isInRange(3.2, 3.1), false);
  assert.deepEqual(normalizeCheckpoint({ mission: 2, stage: 1 }), {
    mission: 2,
    stage: 1,
  });
  assert.deepEqual(normalizeCheckpoint({ mission: 3, stage: 1 }), {
    mission: 0,
    stage: 0,
  });
  assert.deepEqual(normalizeCheckpoint({ mission: 0 }), {
    mission: 0,
    stage: 0,
  });
});

test("movement rules reject invalid stance input", () => {
  assert.equal(moveSpeed({ crouching: false, sprinting: false }), 5.2);
  assert.equal(moveSpeed({ crouching: true }), 2.3);
  assert.equal(moveSpeed(null), 5.2);
  assert.equal(moveSpeed({ crouching: "yes" }), 2.3);
});

test("stamina rules handle invalid and fractional input", () => {
  assert.equal(recoverStamina(0, 0, false), 0);
  assert.equal(recoverStamina(100, 10, true), 0);
  assert.equal(recoverStamina(NaN, 1, false), 13);
  assert.equal(recoverStamina(50, -1, false), 50);
  assert.equal(recoverStamina(50, NaN, true), 50);
  assert.equal(recoverStamina(50, 0.5, false), 56.5);
});

test("damage rules never produce negative health or armor", () => {
  const lethal = resolveDamage(10, 0, 9999);
  assert.equal(lethal.health, 0);
  assert.equal(lethal.armor, 0);
  const zero = resolveDamage(100, 60, 0);
  assert.deepEqual(zero, { health: 100, armor: 60, absorbed: 0, dealt: 0 });
  const negative = resolveDamage(100, 60, -50);
  assert.equal(negative.health, 100);
  assert.equal(negative.armor, 60);
  // Unknown difficulty falls back to standard scaling.
  assert.equal(resolveDamage(100, 0, 10, "nightmare").health, 90);
  assert.equal(resolveDamage(100, 0, 10, undefined).health, 90);
  // NaN inputs are treated as zero.
  assert.equal(resolveDamage(NaN, NaN, NaN).health, 0);
});

test("enemy shot interval is floored and difficulty-aware", () => {
  assert.equal(enemyShotInterval(0, "standard"), 0.2);
  assert.equal(enemyShotInterval(-5, "standard"), 0.2);
  assert.equal(enemyShotInterval(1, "standard", 1), 1.2);
  assert.equal(enemyShotInterval(1, "standard", 0), 1);
  assert.equal(enemyShotInterval(1, "unknown"), 1);
  assert.ok(
    enemyShotInterval(1, "veteran", 1) < enemyShotInterval(1, "standard", 1),
  );
});

test("wave size handles invalid wave numbers", () => {
  assert.equal(waveSize(0), 4);
  assert.equal(waveSize(-3), 4);
  assert.equal(waveSize(NaN), 4);
  assert.equal(waveSize(2), 5);
  assert.equal(waveSize(6), 9);
});

test("interaction range rejects non-finite distances", () => {
  assert.equal(isInRange(0, 3.1), true);
  assert.equal(isInRange(-1, 3.1), false);
  assert.equal(isInRange(NaN, 3.1), false);
  assert.equal(isInRange(Infinity, 3.1), false);
  assert.equal(isInRange(3.1, 3.1), true);
});

test("key bindings ignore unknown actions and invalid values", () => {
  const defaults = { forward: "KeyW", back: "KeyS" };
  assert.deepEqual(
    normalizeBindings({ forward: "KeyX", bogus: "KeyZ" }, defaults),
    { forward: "KeyX", back: "KeyS" },
  );
  assert.deepEqual(normalizeBindings({ forward: "" }, defaults), defaults);
  assert.deepEqual(normalizeBindings({ forward: 42 }, defaults), defaults);
  assert.deepEqual(normalizeBindings("KeyW", defaults), defaults);
  assert.deepEqual(normalizeBindings({}, defaults), defaults);
});

test("checkpoint validation rejects non-integer and out-of-range values", () => {
  assert.deepEqual(normalizeCheckpoint({ mission: 1.5, stage: 0 }), {
    mission: 0,
    stage: 0,
  });
  assert.deepEqual(normalizeCheckpoint({ mission: -1, stage: 0 }), {
    mission: 0,
    stage: 0,
  });
  assert.deepEqual(normalizeCheckpoint({ mission: 0, stage: 3 }), {
    mission: 0,
    stage: 0,
  });
  assert.deepEqual(normalizeCheckpoint(null), { mission: 0, stage: 0 });
  assert.deepEqual(normalizeCheckpoint("checkpoint"), {
    mission: 0,
    stage: 0,
  });
  assert.deepEqual(
    normalizeCheckpoint({ mission: 2, stage: 2 }, { mission: 1, stage: 1 }),
    { mission: 2, stage: 2 },
  );
});

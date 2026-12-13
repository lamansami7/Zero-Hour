import test from "node:test";
import assert from "node:assert/strict";
import {
  STICK_DEADZONE,
  applyDeadzone,
  clampStick,
  lookDelta,
  prefersTouch,
  stickAxes,
} from "./input.js";

test("clampStick keeps diagonals at unit length", () => {
  const s = clampStick(1, 1);
  assert.ok(Math.abs(Math.hypot(s.x, s.y) - 1) < 1e-9);
  assert.equal(clampStick(0.5, 0).x, 0.5);
});

test("clampStick tolerates junk input", () => {
  assert.deepEqual(clampStick(NaN, undefined), { x: 0, y: 0 });
  assert.deepEqual(clampStick("0.5", null), { x: 0.5, y: 0 });
});

test("applyDeadzone zeroes small drift and rescales the rim", () => {
  const inside = applyDeadzone(0.05, 0.05);
  assert.deepEqual(inside, { x: 0, y: 0 });
  const rim = applyDeadzone(1, 0);
  assert.ok(Math.abs(rim.x - 1) < 1e-9);
  const mid = applyDeadzone(0.5, 0);
  assert.ok(mid.x > 0 && mid.x < 0.5);
});

test("applyDeadzone default matches the exported constant", () => {
  const justInside = applyDeadzone(STICK_DEADZONE - 0.01, 0);
  assert.deepEqual(justInside, { x: 0, y: 0 });
});

test("stickAxes maps screen-down to backward movement", () => {
  assert.deepEqual(stickAxes(0, -1), { forward: 1, strafe: 0 });
  assert.deepEqual(stickAxes(0, 1), { forward: -1, strafe: 0 });
  assert.deepEqual(stickAxes(1, 0), { forward: 0, strafe: 1 });
  // Up + right = forward and strafe together.
  const ne = stickAxes(0.707, -0.707);
  assert.ok(ne.forward > 0.4 && ne.strafe > 0.4);
});

test("lookDelta scales with sensitivity, dt and direction", () => {
  const base = lookDelta(1, 0, 1, 0.016);
  assert.ok(base.yaw < 0); // pushing right turns right (yaw decreases)
  assert.equal(base.pitch, 0);
  const half = lookDelta(1, 0, 0.5, 0.016);
  assert.ok(Math.abs(half.yaw - base.yaw / 2) < 1e-12);
  assert.ok(Math.abs(lookDelta(1, 0, 1, 0.032).yaw - base.yaw * 2) < 1e-12);
  assert.deepEqual(lookDelta(0, 0, 1, 0.016), { yaw: 0, pitch: 0 });
});

test("prefersTouch respects matchMedia and the touch fallback", () => {
  const coarse = () => ({ matches: true });
  const fine = () => ({ matches: false });
  assert.equal(prefersTouch(coarse, false), true);
  assert.equal(prefersTouch(fine, false), false);
  assert.equal(prefersTouch(fine, true), true);
  // A touchscreen laptop also hovers with a mouse: keep desktop controls.
  const hoverLaptop = (query) => ({ matches: query.includes("hover: hover") });
  assert.equal(prefersTouch(hoverLaptop, true), false);
  // A throwing matchMedia must not break startup.
  const boom = () => {
    throw new Error("nope");
  };
  assert.equal(prefersTouch(boom, false), false);
  assert.equal(prefersTouch(boom, true), true);
  assert.equal(prefersTouch(undefined, undefined), false);
});

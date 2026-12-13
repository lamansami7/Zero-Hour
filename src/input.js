/**
 * Pure input maths shared by keyboard and touch input.
 *
 * Nothing here touches the DOM, so the same rules can be unit-tested and
 * reused by both the desktop key handler and the on-screen thumbsticks.
 */

/** Radial dead zone: thumb drift inside this radius is ignored. */
export const STICK_DEADZONE = 0.16;

// Avoid returning -0, which leaks into player state and makes equality
// checks (and snapshots) needlessly surprising.
const zero = (n) => (n === 0 ? 0 : n);

/** Clamp a 2D offset to the unit circle so diagonals are not faster. */
export function clampStick(x, y) {
  const nx = Number(x) || 0;
  const ny = Number(y) || 0;
  const length = Math.hypot(nx, ny);
  if (length <= 1) return { x: nx, y: ny };
  return { x: nx / length, y: ny / length };
}

/**
 * Apply a dead zone and rescale the remaining travel back to 0..1 so the
 * stick still reaches full speed at the rim.
 */
export function applyDeadzone(x, y, dead = STICK_DEADZONE) {
  const stick = clampStick(x, y);
  const length = Math.hypot(stick.x, stick.y);
  if (length <= dead) return { x: 0, y: 0 };
  const scaled = (length - dead) / (1 - dead);
  return {
    x: (stick.x / length) * scaled,
    y: (stick.y / length) * scaled,
  };
}

/**
 * Convert a movement stick (x = right, y = down/screen space) into the
 * forward/strafe axes the player code expects. Values stay in -1..1.
 */
export function stickAxes(x, y, dead = STICK_DEADZONE) {
  const stick = applyDeadzone(x, y, dead);
  return { forward: zero(-stick.y), strafe: zero(stick.x) };
}

/** Per-frame look delta from a look stick, in radians. */
export function lookDelta(x, y, sensitivity, dt, dead = STICK_DEADZONE) {
  const stick = applyDeadzone(x, y, dead);
  const perSecond = 2.4;
  return {
    yaw: zero(-stick.x * perSecond * sensitivity * dt),
    pitch: zero(-stick.y * perSecond * sensitivity * dt),
  };
}

/**
 * Does this device need on-screen controls instead of a mouse/keyboard?
 *
 * A touchscreen laptop reports touch points but also a precise hovering
 * pointer, so the hover capability is the deciding factor: only devices
 * with no hovering pointer get the on-screen sticks.
 */
export function prefersTouch(matchMediaFn, hasTouch) {
  try {
    if (typeof matchMediaFn === "function") {
      if (matchMediaFn("(pointer: coarse) and (hover: none)").matches)
        return true;
      if (matchMediaFn("(any-pointer: coarse) and (hover: none)").matches)
        return true;
      const hover = matchMediaFn("(hover: hover)");
      if (hover && hover.matches === true) return false;
    }
  } catch {
    // A browser that rejects the query falls through to the touch check.
  }
  return Boolean(hasTouch);
}

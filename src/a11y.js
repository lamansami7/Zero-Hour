/**
 * Focus-management helpers for the modal panels (settings, credits, pause,
 * mission complete, death).
 *
 * The game is a full-screen canvas, so a keyboard user must be able to
 * open a panel, tab around only inside it, and get focus back where they
 * left it. These helpers keep that logic pure and testable.
 */

export const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type='hidden'])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

const CONTROL_TAGS = new Set(["INPUT", "SELECT", "TEXTAREA", "BUTTON", "A"]);

/**
 * Is this keyboard event target an interactive control that must handle
 * its own keys? A global game key handler has to leave these alone, or
 * arrow keys stop adjusting sliders and Space stops activating buttons.
 */
export function isFormControl(target) {
  if (!target || typeof target.tagName !== "string") return false;
  return CONTROL_TAGS.has(target.tagName.toUpperCase());
}

/** Filter out nodes that are hidden or untabbable. */
export function isVisible(node) {
  if (!node) return false;
  if (node.disabled) return false;
  const hidden = node.getAttribute?.("aria-hidden");
  if (hidden === "true") return false;
  const style = node.style;
  if (style && (style.display === "none" || style.visibility === "hidden"))
    return false;
  return true;
}

/** Collect the focusable descendants of a root, in DOM order. */
export function focusableWithin(root) {
  if (!root || typeof root.querySelectorAll !== "function") return [];
  return Array.from(root.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
    isVisible,
  );
}

/** Wrap an index into 0..length-1 (length 0 safely returns 0). */
export function wrapIndex(index, length) {
  if (!Number.isFinite(length) || length <= 0) return 0;
  const n = Math.trunc(index) || 0;
  return ((n % length) + length) % length;
}

/**
 * Index that should receive focus for a Tab press.
 * `shift` reverses the direction; both ends wrap around.
 */
export function nextFocusIndex(current, length, shift = false) {
  if (length <= 0) return 0;
  if (current < 0) return shift ? length - 1 : 0;
  return wrapIndex(current + (shift ? -1 : 1), length);
}

/**
 * Element to focus first when a panel opens: the first focusable node, or
 * the panel itself as a fallback.
 */
export function initialFocus(root, fallback = null) {
  const list = focusableWithin(root);
  return list[0] ?? fallback ?? root ?? null;
}

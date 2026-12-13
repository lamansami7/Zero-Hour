import test from "node:test";
import assert from "node:assert/strict";
import {
  FOCUSABLE_SELECTOR,
  focusableWithin,
  initialFocus,
  isFormControl,
  isVisible,
  nextFocusIndex,
  wrapIndex,
} from "./a11y.js";

function node(attrs = {}) {
  return {
    disabled: Boolean(attrs.disabled),
    style: attrs.style ?? {},
    getAttribute: (name) => (attrs[name] === undefined ? null : attrs[name]),
  };
}

test("wrapIndex wraps in both directions and guards zero length", () => {
  assert.equal(wrapIndex(0, 3), 0);
  assert.equal(wrapIndex(3, 3), 0);
  assert.equal(wrapIndex(4, 3), 1);
  assert.equal(wrapIndex(-1, 3), 2);
  assert.equal(wrapIndex(2, 0), 0);
  assert.equal(wrapIndex(2, -1), 0);
});

test("nextFocusIndex moves forward and backward with wrapping", () => {
  assert.equal(nextFocusIndex(0, 3, false), 1);
  assert.equal(nextFocusIndex(2, 3, false), 0);
  assert.equal(nextFocusIndex(0, 3, true), 2);
  assert.equal(nextFocusIndex(1, 3, true), 0);
  assert.equal(nextFocusIndex(0, 0, false), 0);
});

test("nextFocusIndex enters the list when nothing is focused", () => {
  assert.equal(nextFocusIndex(-1, 4, false), 0);
  assert.equal(nextFocusIndex(-1, 4, true), 3);
});

test("isVisible rejects disabled, aria-hidden and hidden styling", () => {
  assert.equal(isVisible(node()), true);
  assert.equal(isVisible(node({ disabled: true })), false);
  assert.equal(isVisible(node({ "aria-hidden": "true" })), false);
  assert.equal(isVisible(node({ style: { display: "none" } })), false);
  assert.equal(isVisible(node({ style: { visibility: "hidden" } })), false);
  assert.equal(isVisible(null), false);
});

test("focusableWithin filters hidden nodes in DOM order", () => {
  const first = node();
  const second = node({ disabled: true });
  const third = node();
  const root = {
    querySelectorAll(selector) {
      assert.equal(selector, FOCUSABLE_SELECTOR);
      return [first, second, third];
    },
  };
  assert.deepEqual(focusableWithin(root), [first, third]);
});

test("focusableWithin is safe for nodes without markup", () => {
  assert.deepEqual(focusableWithin(null), []);
  assert.deepEqual(focusableWithin({}), []);
});

test("isFormControl recognises controls that own their own keys", () => {
  for (const tagName of ["INPUT", "SELECT", "TEXTAREA", "BUTTON", "A"])
    assert.equal(isFormControl({ tagName }), true);
  assert.equal(isFormControl({ tagName: "input" }), true);
  for (const tagName of ["DIV", "BODY", "CANVAS", "SPAN"])
    assert.equal(isFormControl({ tagName }), false);
  assert.equal(isFormControl(null), false);
  assert.equal(isFormControl({}), false);
  assert.equal(isFormControl({ tagName: 42 }), false);
});

test("initialFocus prefers the first control, then the panel", () => {
  const button = node();
  const root = {
    querySelectorAll: () => [button],
  };
  assert.equal(initialFocus(root), button);
  const empty = { querySelectorAll: () => [] };
  assert.equal(initialFocus(empty), empty);
  const fallback = node();
  assert.equal(initialFocus(empty, fallback), fallback);
  assert.equal(initialFocus(null), null);
});

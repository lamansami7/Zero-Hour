import test from "node:test";
import assert from "node:assert/strict";
import { createOptionalQuery, createQuery } from "./dom.js";

function fakeRoot(nodes) {
  const asked = [];
  return {
    asked,
    querySelector(selector) {
      asked.push(selector);
      return nodes[selector] ?? null;
    },
  };
}

const A = { id: "a" };
const B = { id: "b" };

test("cached query resolves each selector once", () => {
  const root = fakeRoot({ "#a": A, "#b": B });
  const $ = createQuery(root);
  assert.equal($("#a"), A);
  assert.equal($("#a"), A);
  assert.equal($("#a"), A);
  assert.deepEqual(root.asked, ["#a"]);
  assert.equal($("#b"), B);
  assert.deepEqual(root.asked, ["#a", "#b"]);
});

test("missing nodes are cached as null rather than re-queried", () => {
  const root = fakeRoot({});
  const $ = createQuery(root);
  assert.equal($("#gone"), null);
  assert.equal($("#gone"), null);
  assert.deepEqual(root.asked, ["#gone"]);
});

test("optional query never throws for absent markup", () => {
  const $ = createOptionalQuery(fakeRoot({ "#a": A }));
  assert.equal($("#a"), A);
  assert.equal($("#missing"), null);
});

test("createQuery rejects a root without querySelector", () => {
  assert.throws(() => createQuery(null), TypeError);
  assert.throws(() => createQuery({}), TypeError);
});

import test from "node:test";
import assert from "node:assert/strict";
import { MISSIONS, missionAt, missionCount } from "./missions.js";

test("campaign has three missions with three stages each", () => {
  assert.equal(missionCount(), 3);
  assert.equal(MISSIONS.length, 3);
  for (const mission of MISSIONS) {
    assert.ok(mission.area.length > 0);
    assert.ok(mission.name.length > 0);
    assert.ok(mission.story.length > 0);
    assert.equal(mission.objectives.length, 3);
    assert.equal(mission.points.length, 3);
    for (const objective of mission.objectives) {
      assert.ok(objective.length > 0);
    }
    for (const point of mission.points) {
      assert.equal(point.length, 3);
      assert.ok(point.every(Number.isFinite));
    }
  }
});

test("mission names are unique", () => {
  const names = MISSIONS.map((m) => m.name);
  assert.equal(new Set(names).size, names.length);
});

test("missionAt returns the requested mission and falls back safely", () => {
  assert.equal(missionAt(0).name, "SIGNAL IN THE STATIC");
  assert.equal(missionAt(2).name, "SHADOW PROTOCOL");
  assert.equal(missionAt(99), MISSIONS[0]);
  assert.equal(missionAt(-1), MISSIONS[0]);
  assert.equal(missionAt(NaN), MISSIONS[0]);
});

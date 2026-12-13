import test from "node:test";
import assert from "node:assert/strict";
import { MAGAZINE_SIZE, MAX_RESERVE, WEAPONS, weaponAt } from "./weapons.js";

test("weapon table has three distinct, fully specified weapons", () => {
  assert.equal(WEAPONS.length, 3);
  const names = new Set();
  for (const weapon of WEAPONS) {
    assert.ok(weapon.name.length > 0);
    assert.ok(weapon.subtitle.length > 0);
    assert.ok(weapon.type.length > 0);
    assert.ok(weapon.cost >= 1);
    assert.ok(weapon.cooldown > 0);
    assert.ok(weapon.damage > 0);
    assert.ok(weapon.kick >= 0);
    assert.ok(weapon.soundFreq > 0);
    assert.ok(weapon.selectLabel.length > 0);
    names.add(weapon.name);
  }
  assert.equal(names.size, 3);
});

test("weaponAt returns the requested weapon and falls back safely", () => {
  assert.equal(weaponAt(0).name, "K-17");
  assert.equal(weaponAt(1).name, "LX-4");
  assert.equal(weaponAt(2).name, "S-90");
  assert.equal(weaponAt(3), WEAPONS[0]);
  assert.equal(weaponAt(-1), WEAPONS[0]);
  assert.equal(weaponAt(NaN), WEAPONS[0]);
  assert.equal(weaponAt("1"), WEAPONS[0]);
});

test("magazine and reserve limits are positive and ordered", () => {
  assert.ok(MAGAZINE_SIZE > 0);
  assert.ok(MAX_RESERVE >= MAGAZINE_SIZE);
});

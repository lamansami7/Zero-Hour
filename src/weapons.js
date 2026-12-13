/**
 * Weapon definitions. Values mirror the tuning previously hardcoded in
 * main.js (fire cost, cooldown, damage, recoil kick, sound frequency).
 */
export const WEAPONS = Object.freeze([
  Object.freeze({
    name: "K-17",
    subtitle: "ARC RIFLE",
    type: "FIELD ISSUE // PULSE",
    cost: 1,
    cooldown: 0.14,
    damage: 42,
    kick: 0.012,
    muzzleIntensity: 3.8,
    soundFreq: 175,
    selectLabel: "K-17 ARC RIFLE SELECTED",
  }),
  Object.freeze({
    name: "LX-4",
    subtitle: "LUMEN DRIVER",
    type: "FIELD ISSUE // ENERGY",
    cost: 2,
    cooldown: 0.38,
    damage: 60,
    kick: 0.028,
    muzzleIntensity: 5,
    soundFreq: 255,
    selectLabel: "LX-4 LUMEN DRIVER SELECTED",
  }),
  Object.freeze({
    name: "S-90",
    subtitle: "SABLE LANCE",
    type: "FIELD ISSUE // PRECISION",
    cost: 3,
    cooldown: 0.68,
    damage: 88,
    kick: 0.052,
    muzzleIntensity: 3.8,
    soundFreq: 105,
    selectLabel: "S-90 SABLE LANCE SELECTED",
  }),
]);

export const MAGAZINE_SIZE = 24;
export const MAX_RESERVE = 180;

/** Safe accessor: out-of-range indexes fall back to the first weapon. */
export function weaponAt(index) {
  return Number.isInteger(index) && index >= 0 && index < WEAPONS.length
    ? WEAPONS[index]
    : WEAPONS[0];
}

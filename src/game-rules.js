export const DIFFICULTY = Object.freeze({
  story: { incomingDamage: 0.65, enemyInterval: 1.45 },
  standard: { incomingDamage: 1, enemyInterval: 1 },
  veteran: { incomingDamage: 1.35, enemyInterval: 0.72 },
});

export function moveSpeed(options) {
  const { crouching = false, sprinting = false } = options ?? {};
  if (crouching) return 2.3;
  return sprinting ? 8.5 : 5.2;
}

export function recoverStamina(current, deltaSeconds, sprinting) {
  const delta = Math.max(0, Number(deltaSeconds) || 0) * (sprinting ? -20 : 13);
  return Math.max(0, Math.min(100, (Number(current) || 0) + delta));
}

export function resolveDamage(
  health,
  armor,
  incoming,
  difficulty = "standard",
) {
  const scale =
    DIFFICULTY[difficulty]?.incomingDamage ??
    DIFFICULTY.standard.incomingDamage;
  const amount = Math.max(0, Number(incoming) || 0) * scale;
  const currentArmor = Math.max(0, Number(armor) || 0);
  const absorbed = Math.min(currentArmor, amount * 0.75);
  const nextArmor = Math.max(0, currentArmor - absorbed);
  const nextHealth = Math.max(0, (Number(health) || 0) - (amount - absorbed));
  return {
    health: nextHealth,
    armor: nextArmor,
    absorbed,
    dealt: amount - absorbed,
  };
}

export function enemyShotInterval(
  base,
  difficulty = "standard",
  archetype = 0,
) {
  const factor =
    DIFFICULTY[difficulty]?.enemyInterval ?? DIFFICULTY.standard.enemyInterval;
  return Math.max(
    0.2,
    Math.max(0, Number(base) || 0) * factor * (archetype === 1 ? 1.2 : 1),
  );
}

export function waveSize(wave) {
  return Math.max(
    1,
    Math.min(9, 3 + Math.max(1, Math.floor(Number(wave) || 1))),
  );
}

export function isInRange(distance, range) {
  return Number.isFinite(distance) && distance >= 0 && distance <= range;
}

export function normalizeBindings(value, defaults) {
  const safeDefaults = { ...defaults };
  if (!value || typeof value !== "object") return safeDefaults;
  // Only known actions are kept; unknown keys from saved data are ignored.
  const candidate = {};
  for (const key of Object.keys(safeDefaults)) {
    candidate[key] =
      typeof value[key] === "string" && value[key].length > 0
        ? value[key]
        : safeDefaults[key];
  }
  const values = Object.values(candidate);
  return new Set(values).size === values.length ? candidate : safeDefaults;
}

export function normalizeCheckpoint(
  value,
  fallback = { mission: 0, stage: 0 },
) {
  if (
    !value ||
    !Number.isInteger(value.mission) ||
    !Number.isInteger(value.stage)
  )
    return { ...fallback };
  if (
    value.mission < 0 ||
    value.mission > 2 ||
    value.stage < 0 ||
    value.stage > 2
  )
    return { ...fallback };
  return { mission: value.mission, stage: value.stage };
}

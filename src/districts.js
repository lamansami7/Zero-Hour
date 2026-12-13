/**
 * Per-chapter district configuration.
 *
 * The three campaign chapters share one corridor mesh (rebuilding the whole
 * district per mission would risk the startup path), but each chapter now
 * gets its own landmark set piece, enemy composition, and weather density.
 * Keeping the values here means the layout can be tuned without touching
 * the renderer.
 */

export const DISTRICTS = Object.freeze([
  Object.freeze({
    id: "downtown",
    label: "NOVA-7 / DOWNTOWN",
    landmark: "relay",
    // Archetype sequence cycled when spawning a stage:
    // 0 = scout, 1 = heavy, 2 = marksman.
    enemyMix: Object.freeze([0, 0, 0, 1, 2]),
    rain: 0.55,
    rainSize: 0.045,
    accent: 0x62d5e5,
  }),
  Object.freeze({
    id: "checkpoint",
    label: "NOVA-7 / CHECKPOINT 09",
    landmark: "checkpoint",
    enemyMix: Object.freeze([1, 1, 0, 2, 0]),
    rain: 0.4,
    rainSize: 0.05,
    accent: 0xff9a6b,
  }),
  Object.freeze({
    id: "blacksite",
    label: "NOVA-7 / BLACKSITE",
    landmark: "core",
    enemyMix: Object.freeze([2, 2, 1, 0, 0]),
    rain: 0.25,
    rainSize: 0.038,
    accent: 0x9aabff,
  }),
]);

/** Safe accessor: out-of-range indexes fall back to the first district. */
export function districtAt(index) {
  return Number.isInteger(index) && index >= 0 && index < DISTRICTS.length
    ? DISTRICTS[index]
    : DISTRICTS[0];
}

/**
 * Choose `count` enemy archetypes (0 scout, 1 heavy, 2 sniper) for a stage,
 * cycling through the district's weighted mix so every stage of a chapter
 * feels like that chapter.
 */
export function enemyArchetypes(district, count) {
  const mix = (district && district.enemyMix) || DISTRICTS[0].enemyMix;
  const total = Number(count);
  if (!Number.isFinite(total) || total <= 0) return [];
  const out = [];
  for (let i = 0; i < Math.floor(total); i++) out.push(mix[i % mix.length]);
  return out;
}

/** Rain particle density 0..1, clamped, with a safe fallback. */
export function rainIntensity(district) {
  // Note: `Number(null)` is 0, which would look like "no rain" rather than
  // "missing data", so the presence check has to happen first.
  if (!district || typeof district !== "object") return 0.55;
  const value = Number(district.rain);
  if (!Number.isFinite(value)) return 0.55;
  return Math.max(0, Math.min(1, value));
}

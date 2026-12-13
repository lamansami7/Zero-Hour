import { normalizeBindings } from "./game-rules.js";

export const QUALITY_LEVELS = Object.freeze([
  "LOW",
  "MEDIUM",
  "HIGH",
  "ULTRA",
  "CINEMATIC",
]);

export const DIFFICULTY_LEVELS = Object.freeze([
  "story",
  "standard",
  "veteran",
]);

export const SENSITIVITY_RANGE = Object.freeze({ min: 0.4, max: 2 });
export const VOLUME_RANGE = Object.freeze({ min: 0, max: 1 });

export const DEFAULT_SETTINGS = Object.freeze({
  sensitivity: 1,
  volume: 0.35,
  quality: "HIGH",
  difficulty: "standard",
  reduceMotion: false,
  fullscreen: false,
});

function clampNumber(value, fallback, { min, max }) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function pickEnum(value, levels, fallback) {
  return levels.includes(value) ? value : fallback;
}

/**
 * Validate and normalize a raw settings object (e.g. parsed from storage).
 * Unknown or invalid fields fall back to defaults; never throws.
 * Bindings are normalized against `defaultBindings` when provided.
 */
export function normalizeSettings(raw, defaultBindings) {
  const source = raw && typeof raw === "object" ? raw : {};
  const settings = {
    sensitivity: clampNumber(
      source.sensitivity,
      DEFAULT_SETTINGS.sensitivity,
      SENSITIVITY_RANGE,
    ),
    volume: clampNumber(source.volume, DEFAULT_SETTINGS.volume, VOLUME_RANGE),
    quality: pickEnum(source.quality, QUALITY_LEVELS, DEFAULT_SETTINGS.quality),
    difficulty: pickEnum(
      source.difficulty,
      DIFFICULTY_LEVELS,
      DEFAULT_SETTINGS.difficulty,
    ),
    reduceMotion: Boolean(source.reduceMotion),
    fullscreen: Boolean(source.fullscreen),
  };
  if (defaultBindings) {
    settings.bindings = normalizeBindings(source.bindings, defaultBindings);
  }
  return settings;
}

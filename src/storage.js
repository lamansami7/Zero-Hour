import { normalizeCheckpoint } from "./game-rules.js";

export const SETTINGS_KEY = "shadow-settings";
export const CHECKPOINT_KEY = "shadow-checkpoint";
export const SURVIVAL_BEST_KEY = "shadow-survival-best";

/**
 * Wrap a Web Storage-like backing object so every operation is safe:
 * storage may be unavailable (private mode, disabled cookies, quota) and
 * any access can throw. All methods fail soft instead of throwing.
 */
export function createSafeStorage(backing) {
  return {
    get(key) {
      try {
        const value = backing?.getItem(key);
        return value == null ? null : String(value);
      } catch {
        return null;
      }
    },
    set(key, value) {
      try {
        if (!backing) return false;
        backing.setItem(key, String(value));
        return true;
      } catch {
        return false;
      }
    },
    getJSON(key, fallback) {
      const raw = this.get(key);
      if (raw == null) return fallback;
      try {
        return JSON.parse(raw);
      } catch {
        return fallback;
      }
    },
    setJSON(key, value) {
      try {
        return this.set(key, JSON.stringify(value));
      } catch {
        return false;
      }
    },
  };
}

function getDefaultBacking() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** Shared storage instance backed by the browser's localStorage. */
export const storage = createSafeStorage(getDefaultBacking());

export function loadSettingsData(store = storage) {
  return store.getJSON(SETTINGS_KEY, null);
}

export function saveSettingsData(store, data) {
  return store.setJSON(SETTINGS_KEY, data);
}

export function loadCheckpoint(store = storage) {
  return normalizeCheckpoint(store.getJSON(CHECKPOINT_KEY, null));
}

export function saveCheckpoint(store, checkpoint) {
  return store.setJSON(CHECKPOINT_KEY, normalizeCheckpoint(checkpoint));
}

export function loadSurvivalBest(store = storage) {
  const value = Number(store.get(SURVIVAL_BEST_KEY));
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

/**
 * Persist a survival score if it beats the stored best.
 * Returns the best score after the update.
 */
export function saveSurvivalBest(store, score) {
  const best = loadSurvivalBest(store);
  const candidate = Math.floor(Number(score) || 0);
  if (candidate > best) {
    store.set(SURVIVAL_BEST_KEY, String(candidate));
    return candidate;
  }
  return best;
}

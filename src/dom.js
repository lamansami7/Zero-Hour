/**
 * Memoised selector lookup.
 *
 * The game's markup is static once the page has loaded, so repeated
 * `document.querySelector` calls in the render loop are pure overhead.
 * `createQuery` returns a `$`-style function that resolves each selector
 * once and serves the same node afterwards.
 */
export function createQuery(root) {
  if (!root || typeof root.querySelector !== "function")
    throw new TypeError("createQuery requires a querySelector-capable root");
  const cache = new Map();
  return function query(selector) {
    if (cache.has(selector)) return cache.get(selector);
    const node = root.querySelector(selector);
    cache.set(selector, node);
    return node;
  };
}

/** Number of selectors resolved so far (diagnostics / tests). */
export function cacheSize(query) {
  return query.cacheSize ? query.cacheSize() : 0;
}

/**
 * Cached lookup that tolerates a missing node: returns null instead of
 * throwing, so optional UI (e.g. a removed panel) cannot break the loop.
 */
export function createOptionalQuery(root) {
  const query = createQuery(root);
  return (selector) => query(selector) ?? null;
}

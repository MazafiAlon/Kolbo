/**
 * Fixed-window attempt counter, per key (for example IP + email).
 * In-memory, so it resets on restart and isn't shared between processes.
 * That's enough for one community-store server. Use Redis if you ever run several instances.
 */
export function attemptLimiter({ max = 10, windowMs = 15 * 60e3 } = {}) {
  const hits = new Map();
  return {
    /** Counts an attempt. Returns true once the key has gone over `max` within the window. */
    tooMany(key) {
      const now = Date.now(), h = hits.get(key);
      if (!h || h.reset < now) { hits.set(key, { n: 1, reset: now + windowMs }); return false; }
      h.n++;
      if (hits.size > 10_000) for (const [k, v] of hits) if (v.reset < now) hits.delete(k);
      return h.n > max;
    },
    clear: key => hits.delete(key)
  };
}

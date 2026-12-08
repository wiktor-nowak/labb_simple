/*
 * Fixed-window rate limit kept in this process's memory: enough for one PM2
 * process, and it forgets everything on restart (see ADR 0005).
 */

export function createRateLimiter({
  limit,
  windowMs,
}: {
  limit: number;
  windowMs: number;
}) {
  const windows = new Map<string, { start: number; count: number }>();

  return {
    /** Counts one attempt for `key`; false once the limit is used up. */
    hit(key: string, now: number): boolean {
      for (const [k, w] of windows) {
        if (now - w.start >= windowMs) windows.delete(k);
      }
      const current = windows.get(key);
      if (!current) {
        windows.set(key, { start: now, count: 1 });
        return true;
      }
      current.count += 1;
      return current.count <= limit;
    },
  };
}

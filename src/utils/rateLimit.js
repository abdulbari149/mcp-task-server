function nowInSeconds() {
  return Math.floor(Date.now() / 1000);
}

function resolveClientKey(req) {
  const forwardedFor = req.header?.("x-forwarded-for");
  if (forwardedFor) {
    return String(forwardedFor).split(",")[0].trim();
  }

  return req.ip || req.socket?.remoteAddress || "unknown";
}

export function createFixedWindowRateLimiter(options = {}) {
  const maxAttempts = Number(options.maxAttempts || 10);
  const windowSeconds = Number(options.windowSeconds || 60);
  const lockoutSeconds = Number(options.lockoutSeconds || 300);
  const buckets = new Map();

  return function checkRateLimit(req, res, keySuffix = "") {
    const key = `${resolveClientKey(req)}:${keySuffix}`;
    const currentTime = nowInSeconds();
    const bucket = buckets.get(key);

    if (bucket?.lockedUntil && bucket.lockedUntil > currentTime) {
      const retryAfter = bucket.lockedUntil - currentTime;
      if (res?.set) {
        res.set("retry-after", String(retryAfter));
      }
      return { allowed: false, retryAfter };
    }

    if (!bucket || bucket.windowStart + windowSeconds <= currentTime) {
      buckets.set(key, {
        count: 1,
        windowStart: currentTime,
        lockedUntil: 0,
      });
      return { allowed: true, remaining: maxAttempts - 1 };
    }

    bucket.count += 1;
    if (bucket.count > maxAttempts) {
      bucket.lockedUntil = currentTime + lockoutSeconds;
      if (res?.set) {
        res.set("retry-after", String(lockoutSeconds));
      }
      return { allowed: false, retryAfter: lockoutSeconds };
    }

    return { allowed: true, remaining: maxAttempts - bucket.count };
  };
}

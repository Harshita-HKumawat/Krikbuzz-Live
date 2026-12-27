import { AppError } from '../utils/errors.js';

/**
 * Sliding-window per-user rate limiter (default: 5 messages per 10 seconds).
 */
export function createUserRateLimiter({ maxRequests = 5, windowMs = 10_000 } = {}) {
  /** @type {Map<string, number[]>} */
  const buckets = new Map();

  return function rateLimitMiddleware(req, _res, next) {
    const key = req.user?._id?.toString() || req.ip;
    const now = Date.now();
    const cutoff = now - windowMs;

    const history = (buckets.get(key) || []).filter((ts) => ts > cutoff);
    if (history.length >= maxRequests) {
      const retryAfterSec = Math.ceil((history[0] + windowMs - now) / 1000);
      return next(
        new AppError(
          `Rate limit exceeded: max ${maxRequests} messages per ${Math.round(windowMs / 1000)} seconds. Try again in ${retryAfterSec}s.`,
          429,
          'RATE_LIMITED',
          { retryAfterSeconds: retryAfterSec }
        )
      );
    }

    history.push(now);
    buckets.set(key, history);
    next();
  };
}

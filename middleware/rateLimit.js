/**
 * Lightweight in-memory sliding-window rate limiter with temporary IP blocking.
 * Protects against brute-force login, spam orders, and traffic spikes with minimal memory.
 */
const buckets = new Map()
const blocked = new Map()

// Periodic cleanup so memory stays bounded under high traffic
setInterval(() => {
  const now = Date.now()
  for (const [k, v] of buckets) {
    if (now - v.start > 120_000) buckets.delete(k)
  }
  for (const [ip, until] of blocked) {
    if (now >= until) blocked.delete(ip)
  }
}, 60_000).unref()

export function rateLimit({ windowMs = 60_000, max = 120, blockMs = 5 * 60_000, prefix = 'api' } = {}) {
  return (req, res, next) => {
    const ip = req.ip || req.socket?.remoteAddress || 'unknown'
    const now = Date.now()

    const blockedUntil = blocked.get(ip)
    if (blockedUntil && now < blockedUntil) {
      const retryAfter = Math.ceil((blockedUntil - now) / 1000)
      res.set('Retry-After', String(retryAfter))
      return res.status(429).json({ error: 'Too many requests. Please wait a few minutes and try again.' })
    }

    const key = `${prefix}:${ip}`
    let entry = buckets.get(key)
    if (!entry || now - entry.start >= windowMs) {
      entry = { start: now, count: 1, strikes: 0 }
      buckets.set(key, entry)
      return next()
    }

    entry.count += 1
    if (entry.count > max) {
      entry.strikes += 1
      if (entry.strikes >= 3) {
        blocked.set(ip, now + blockMs)
      }
      const retryAfter = Math.ceil((entry.start + windowMs - now) / 1000)
      res.set('Retry-After', String(Math.max(1, retryAfter)))
      return res.status(429).json({ error: 'Too many requests. Please slow down and try again shortly.' })
    }

    return next()
  }
}

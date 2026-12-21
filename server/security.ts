import type { RequestHandler } from 'express'

type AuthOptions = {
  supabaseUrl: string
  publishableKey: string
  fetcher?: typeof fetch
}

export function createSupabaseAuthMiddleware({
  supabaseUrl,
  publishableKey,
  fetcher = fetch,
}: AuthOptions): RequestHandler {
  return async (req, res, next) => {
    const authorization = req.get('authorization') || ''
    const match = authorization.match(/^Bearer\s+(\S+)$/i)
    if (!match) {
      res.setHeader('WWW-Authenticate', 'Bearer')
      res.status(401).json({ error: 'A valid signed-in session is required.' })
      return
    }

    if (!supabaseUrl || !publishableKey) {
      res.status(503).json({ error: 'Authentication is temporarily unavailable.' })
      return
    }

    try {
      const response = await fetcher(`${supabaseUrl.replace(/\/+$/, '')}/auth/v1/user`, {
        headers: {
          apikey: publishableKey,
          Authorization: `Bearer ${match[1]}`,
        },
        signal: AbortSignal.timeout(8000),
      })

      if (response.status === 401 || response.status === 403) {
        res.setHeader('WWW-Authenticate', 'Bearer')
        res.status(401).json({ error: 'Your session is invalid or expired.' })
        return
      }

      if (!response.ok) {
        res.status(503).json({ error: 'Authentication is temporarily unavailable.' })
        return
      }

      const user: unknown = await response.json()
      if (!user || typeof user !== 'object' || !('id' in user) || typeof user.id !== 'string' || !user.id) {
        res.status(401).json({ error: 'Your session is invalid or expired.' })
        return
      }

      res.locals.userId = user.id
      next()
    } catch {
      res.status(503).json({ error: 'Authentication is temporarily unavailable.' })
    }
  }
}

type RateLimitOptions = {
  maxRequests?: number
  windowMs?: number
  maxUsers?: number
}

export function createUserRateLimiter({
  maxRequests = 8,
  windowMs = 60_000,
  maxUsers = 10_000,
}: RateLimitOptions = {}): RequestHandler {
  const requests = new Map<string, number[]>()

  return (_req, res, next) => {
    const userId = res.locals.userId
    if (typeof userId !== 'string' || !userId) {
      res.status(401).json({ error: 'A valid signed-in session is required.' })
      return
    }

    const now = Date.now()
    const timestamps = (requests.get(userId) || []).filter((timestamp) => now - timestamp < windowMs)
    if (timestamps.length >= maxRequests) {
      const retryAfter = Math.max(1, Math.ceil((windowMs - (now - timestamps[0])) / 1000))
      res.setHeader('Retry-After', String(retryAfter))
      res.status(429).json({ error: 'AI request limit reached. Please try again shortly.' })
      requests.set(userId, timestamps)
      return
    }

    timestamps.push(now)
    requests.delete(userId)
    requests.set(userId, timestamps)

    if (requests.size > maxUsers) {
      const oldestUser = requests.keys().next().value
      if (oldestUser !== undefined) requests.delete(oldestUser)
    }

    next()
  }
}

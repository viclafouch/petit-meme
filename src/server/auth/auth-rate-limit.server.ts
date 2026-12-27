import type { BetterAuthRateLimitStorage } from 'better-auth'
import { SECOND } from '~/constants/time'
import { db } from '~/db/client.server'

const countRequest = async (key: string, max: number, windowMs: number) => {
  const { rate_limit: rateLimit } = db.sql.public
  const now = Date.now()
  const windowStart = now - windowMs
  const [entry] = await db.query(
    db.raw.sql`
      INSERT INTO rate_limit AS entry (id, key, count, last_request)
      VALUES (gen_random_uuid()::text, ${key}, 1, ${now}::bigint)
      ON CONFLICT (key) DO UPDATE SET
        count = CASE
          WHEN entry.last_request <= ${windowStart}::bigint THEN 1
          ELSE LEAST(entry.count, ${max}::int) + 1
        END,
        last_request = CASE
          WHEN entry.last_request <= ${windowStart}::bigint
            OR entry.count < ${max}::int
          THEN ${now}::bigint
          ELSE entry.last_request
        END
      RETURNING count, last_request AS "lastRequest"
    `
      .returnsRow({
        count: rateLimit.columns.count,
        lastRequest: rateLimit.columns.last_request
      })
      .build()
  )

  if (!entry) {
    throw new Error('The database kept no count of an auth request')
  }

  return { ...entry, now }
}

export const authRateLimitStorage = {
  consume: async (key, { max, window }) => {
    const windowMs = window * SECOND
    const { count, lastRequest, now } = await countRequest(key, max, windowMs)

    return count <= max
      ? { allowed: true, retryAfter: null }
      : {
          allowed: false,
          retryAfter: Math.ceil((lastRequest + windowMs - now) / SECOND)
        }
  }
} satisfies BetterAuthRateLimitStorage

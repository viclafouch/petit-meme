import { Pool } from 'pg'
import { describe, expect, it } from 'vitest'
import { PrismaPg } from '@prisma/adapter-pg'

describe('the database pool', () => {
  it('should be the one Prisma queries through, which a second copy of pg would replace', async () => {
    const pool = new Pool()

    const adapter = await new PrismaPg(pool).connect()

    expect(adapter.underlyingDriver()).toBe(pool)
  })
})

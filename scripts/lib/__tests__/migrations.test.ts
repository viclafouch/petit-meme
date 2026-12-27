import { globSync, readFileSync } from 'node:fs'
import { basename, dirname } from 'node:path'
import { describe, expect, it } from 'vitest'

const FIRST_ADDITIVE_MIGRATION = '20261109120000'
const TAKES_SOMETHING_AWAY =
  /\b(?:DROP|TRUNCATE|RENAME|DELETE\s+FROM|SET\s+NOT\s+NULL|SET\s+DATA\s+TYPE)\b/iu

describe('migrations', () => {
  it('should only add to the production database, whose rows are real', () => {
    const migrations = globSync('prisma/migrations/*/migration.sql').filter(
      (path) => {
        return basename(dirname(path)) >= FIRST_ADDITIVE_MIGRATION
      }
    )

    expect(migrations).not.toHaveLength(0)
    expect(
      migrations.filter((path) => {
        return TAKES_SOMETHING_AWAY.test(readFileSync(path, 'utf8'))
      })
    ).toStrictEqual([])
  })
})

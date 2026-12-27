import type { TestProject } from 'vitest/node'
import { startDatabase } from './e2e/emulators/database'

export const setup = async ({ config }: TestProject) => {
  const database = await startDatabase(config.env.DATABASE_URL ?? '')

  return () => {
    return database.stop()
  }
}

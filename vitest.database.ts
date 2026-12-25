import { once } from 'node:events'
import { createServer } from 'node:net'
import type { TestProject } from 'vitest/node'
import { startDatabase } from './e2e/emulators/database'

declare module 'vitest' {
  // oxlint-disable-next-line typescript/consistent-type-definitions -- only an interface merges into the one Vitest declares
  export interface ProvidedContext {
    databaseUrl: string
  }
}

const findFreePort = async () => {
  const server = createServer().listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  server.close()
  await once(server, 'close')

  if (address === null || typeof address === 'string') {
    throw new Error('The system gave no port to the test database')
  }

  return address.port
}

export const setup = async (project: TestProject) => {
  const databaseUrl = `postgresql://test:test@127.0.0.1:${await findFreePort()}/petit-meme`
  const database = await startDatabase(databaseUrl)
  project.provide('databaseUrl', databaseUrl)

  return () => {
    return database.stop()
  }
}

// oxlint-disable-next-line import/no-unassigned-import -- the network guard installs itself on import, before any emulator can make a request
import '../network-guard'
import { E2E_ENV } from '../env'
import { buildAlgoliaEmulator } from './algolia'
import { buildAnthropicEmulator } from './anthropic'
import { buildBunnyEmulators } from './bunny'
import { startDatabase } from './database'
import { OUTSIDE_SERVICES_READY, startEmulator } from './emulator'
import { buildResendEmulator } from './resend'
import { buildStripeEmulator } from './stripe'

const database = await startDatabase(E2E_ENV.DATABASE_URL)
const emulators = [
  ...(await buildBunnyEmulators()),
  buildStripeEmulator(),
  buildAlgoliaEmulator(),
  buildResendEmulator(),
  buildAnthropicEmulator()
]
const servers = await Promise.all(emulators.map(startEmulator))

for (const { name, origin } of emulators) {
  console.log(`${name}: ${origin}`)
}

console.log(OUTSIDE_SERVICES_READY)

const stop = async () => {
  for (const server of servers) {
    server.closeAllConnections()
    server.close()
  }

  await database.stop()
  process.exit(0)
}

process.once('SIGTERM', () => {
  void stop()
})
process.once('SIGINT', () => {
  void stop()
})

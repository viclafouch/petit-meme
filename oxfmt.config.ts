import { defineConfig } from 'oxfmt'
import { oxfmtConfig } from '@viclafouch/oxc-config/formatting'

export default defineConfig({
  ...oxfmtConfig,
  ignorePatterns: [
    ...oxfmtConfig.ignorePatterns,
    // Written by TanStack Router
    'src/routeTree.gen.ts',
    // Written by `perf/contract.ts`, one answer per line
    'perf/contract.lock.json',
    // Written by Prisma
    '**/db/generated/**',
    // The video of the e2e library, in HLS: its `.ts` files are MPEG segments
    'e2e/emulators/bunny/fixture/files/**'
  ]
})

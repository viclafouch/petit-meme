import { defineConfig } from 'oxfmt'
import { oxfmtConfig } from '@viclafouch/oxc-config/formatting'

export default defineConfig({
  ...oxfmtConfig,
  sortTailwindcss: {
    stylesheet: './src/styles.css',
    functions: ['cn', 'cva']
  },
  ignorePatterns: [
    ...oxfmtConfig.ignorePatterns,
    // Written by `perf/contract.ts`, one answer per line
    'perf/contract.lock.json',
    // Written by Prisma
    '**/db/generated/**',
    // Written by Prisma
    'prisma/migrations/**',
    // The video of the e2e library, in HLS: its `.ts` files are MPEG segments
    'e2e/emulators/bunny/fixture/files/**'
  ]
})

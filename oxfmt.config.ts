import { defineConfig } from 'oxfmt'
import { oxfmtConfig } from '@viclafouch/oxc-config/formatting'

export default defineConfig({
  ...oxfmtConfig,
  ignorePatterns: [
    'src/routeTree.gen.ts',
    'perf/contract.lock.json',
    '**/db/generated/**',
    '**/paraglide/**',
    'messages/**',
    '.claude/**',
    '**/*.md',
    'e2e/emulators/bunny/fixture/files/**'
  ]
})

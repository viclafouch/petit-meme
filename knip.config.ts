import { defineConfig } from 'knip/config'

export default defineConfig({
  entry: [
    'vite.config.ts',
    'src/service-worker/sw.ts',
    'src/instrument.server.ts',
    'src/**/*.dev.ts',
    'src/**/*.dev.server.ts',
    'playwright.config.ts',
    'prisma.config.ts',
    'prisma/seed.ts',
    'project.inlang/paraglide.config.ts',
    'scripts/*.ts',
    'e2e/*.setup.ts',
    'e2e/network-guard.ts',
    'e2e/emulators/index.ts',
    'e2e/emulators/vite.config.ts',
    'e2e/emulators/bunny/fixture/generate.ts',
    '.claude/skills/*/scripts/*.mjs'
  ],
  vite: { config: [] },
  playwright: { config: [] },
  prisma: { config: [] },
  'react-email': { entry: ['src/emails/*.tsx'] },
  ignore: ['src/db/generated/**', 'e2e/emulators/bunny/fixture/files/**'],
  ignoreIssues: {
    'src/components/ui/**': ['exports', 'types'],
    'src/components/animate-ui/**': ['exports', 'types']
  },
  ignoreBinaries: ['run', 'vercel', 'ffmpeg', 'openssl'],
  ignoreDependencies: [
    '@ffmpeg/core',
    '@dicebear/styles',
    'pino-pretty',
    '@tanstack/intent',
    '@react-email/ui'
  ],
  rules: {
    cycles: 'error'
  },
  treatConfigHintsAsErrors: true,
  treatTagHintsAsErrors: true
})

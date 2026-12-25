import { defineConfig } from 'oxlint'
import {
  typescript,
  react,
  hooks,
  jsxA11y,
  tanstackQuery,
  tanstackStart,
  paraglide,
  vitest,
  imports,
  playwright,
  createNodeFilesOverride
} from '@viclafouch/oxc-config'

const TAKUMI_TAILWIND_PROP = 'tw'

const FILES_RUN_BY_NODE = [
  '.claude/skills/*/scripts/**',
  'perf/report.ts',
  'perf/verdict.ts',
  'scripts/bundle-size.ts',
  'scripts/check-env.ts',
  'scripts/copy-ffmpeg.ts',
  'scripts/lib/bundle-size*.ts',
  'scripts/lib/env-parity.ts',
  'scripts/oxlint/*.ts',
  'e2e/network-guard.ts',
  'e2e/loopback.ts',
  'vite.config.ts',
  'vite-plugins/*.ts',
  'pwa-assets.config.ts',
  'src/constants/env.ts',
  'src/constants/export-guard.ts',
  'src/constants/http.ts',
  'src/constants/meme-fill.ts',
  'src/constants/pwa.ts',
  'src/constants/sentry.ts',
  'src/constants/seo.ts',
  'src/constants/time.ts',
  'src/env/base.server.ts',
  'src/env/client-schema.ts',
  'src/env/deployment-url.ts',
  'src/env/export-guard-rules.ts',
  'src/env/server-schema.server.ts',
  'src/env/server.server.ts',
  'src/helpers/app-icon.ts'
]

export default defineConfig({
  extends: [
    typescript,
    react,
    hooks,
    jsxA11y,
    tanstackQuery,
    tanstackStart,
    paraglide,
    vitest,
    playwright,
    imports
  ],
  jsPlugins: ['./scripts/oxlint/plugin.ts'],
  ignorePatterns: [
    '**/db/generated/**',
    'e2e/emulators/bunny/fixture/files/**',
    'prisma/migrations/**',
    'src/routeTree.gen.ts'
  ],
  rules: {
    'import/no-namespace': [
      'error',
      { ignore: ['@sentry/tanstackstart-react', 'motion/react-m'] }
    ],
    'viclafouch/app-folders': 'off',
    'petit-meme/no-link-as-button': 'error',
    'react/forbid-elements': [
      'error',
      {
        forbid: [
          { element: 'input', message: 'Use the shadcn `Input`.' },
          { element: 'textarea', message: 'Use the shadcn `Textarea`.' },
          { element: 'select', message: 'Use the shadcn `Select`.' }
        ]
      }
    ]
  },
  overrides: [
    createNodeFilesOverride(FILES_RUN_BY_NODE),
    {
      files: [...FILES_RUN_BY_NODE, 'perf/**', 'prisma/**'],
      rules: {
        'import/no-relative-parent-imports': 'off'
      }
    },
    {
      files: ['perf/**', 'prisma/**', 'e2e/emulators/**'],
      rules: {
        'no-console': 'off'
      }
    },
    {
      files: ['e2e/emulators/**', 'e2e/network-guard.ts'],
      rules: {
        'playwright/require-hook': 'off'
      }
    },
    {
      files: ['src/emails/*.tsx'],
      rules: {
        'import/no-default-export': 'off'
      }
    },
    {
      files: ['src/components/og/**'],
      rules: {
        'react/no-unknown-property': [
          'error',
          { ignore: [TAKUMI_TAILWIND_PROP] }
        ]
      }
    }
  ]
})

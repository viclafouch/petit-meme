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
  createNodeFilesOverride,
  createTerminalFilesOverride
} from '@viclafouch/oxc-config'

const TAKUMI_TAILWIND_PROP = 'tw'

const FILES_RUN_BY_NODE = [
  '.claude/skills/*/scripts/**',
  'perf/report.ts',
  'perf/verdict.ts',
  'scripts/bundle-size.ts',
  'scripts/check-env.ts',
  'scripts/lib/bundle-size*.ts',
  'scripts/lib/env-parity.ts',
  'e2e/network-guard.ts',
  'e2e/loopback.ts',
  'vite.config.ts',
  'vite-plugins/*.ts',
  'vitest.config.ts',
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
  ignorePatterns: [
    // Written by Prisma
    '**/db/generated/**',
    // The video of the e2e library, in HLS: its `.ts` files are MPEG segments
    'e2e/emulators/bunny/fixture/files/**',
    // Written by TanStack Router
    'src/routeTree.gen.ts'
  ],
  rules: {
    // Sentry and Motion document `import * as`, which lets the bundler drop what the app never calls
    'import/no-namespace': [
      'error',
      { ignore: ['@sentry/tanstackstart-react', 'motion/react-m'] }
    ],
    // The folders of src/ are older than the rule: helpers, emails, env, db, @types, service-worker
    'viclafouch/app-folders': 'off',
    // The shadcn fields carry the focus, the error and the size of the design system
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
      // Node.js does not read the `~/` alias of tsconfig.json, and the alias covers src/ alone
      files: [...FILES_RUN_BY_NODE, 'perf/**', 'prisma/**'],
      rules: {
        'import/no-relative-parent-imports': 'off'
      }
    },
    createTerminalFilesOverride(['perf/**', 'prisma/**', 'e2e/emulators/**']),
    {
      // Commands start the emulators and their fixture generator, and each process loads the network guard first: none of them holds a test
      files: ['e2e/emulators/**', 'e2e/network-guard.ts'],
      rules: {
        'playwright/require-hook': 'off'
      }
    },
    {
      // The preview server of React Email reads the default export of each email
      files: ['src/emails/*.tsx'],
      rules: {
        'import/no-default-export': 'off'
      }
    },
    {
      // The writes of one transaction run one after the other
      files: ['src/server/admin/ai-assist/meme-fill-record.server.ts'],
      rules: {
        'no-await-in-loop': 'off'
      }
    },
    {
      // A Mac with another signing team picks its own bundle through the shell
      files: ['.claude/skills/phone/scripts/web-driver-agent.ts'],
      rules: {
        'node/no-process-env': 'off'
      }
    },
    {
      // These two are still over 400 lines. The ceiling only goes down
      files: ['src/components/ui/{file-upload,sidebar}.tsx'],
      rules: {
        'max-lines': ['error', { max: 670 }]
      }
    },
    {
      // The player works around a Chrome bug that only a real phone lets you hear, and without its reason the delay looks useless
      files: ['src/lib/video.ts'],
      rules: {
        'viclafouch/comment-policy': 'off'
      }
    },
    {
      // Takumi draws these images, and reads the Tailwind classes from the `tw` prop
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

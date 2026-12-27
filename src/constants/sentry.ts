import type { ExhaustiveDataCollection } from '@sentry/tanstackstart-react'

const STACK_FRAME_CONTEXT_LINES = 5

const PII_KEY_DENYLIST = ['forwarded', '-ip', 'remote-', 'via', '-user']

export const SENTRY_DATA_COLLECTION = {
  userInfo: false,
  cookies: false,
  httpHeaders: {
    request: { deny: PII_KEY_DENYLIST },
    response: { deny: PII_KEY_DENYLIST }
  },
  httpBodies: [],
  urlQueryParams: { deny: PII_KEY_DENYLIST },
  genAI: { inputs: false, outputs: false },
  databaseQueryData: false,
  graphQL: { document: false, variables: false },
  mcp: { inputs: false, outputs: false },
  queues: false,
  stackFrameVariables: false,
  frameContextLines: STACK_FRAME_CONTEXT_LINES
} satisfies ExhaustiveDataCollection

export const SENTRY_ORG = 'viclafouch'

export const SENTRY_PROJECT = 'petit-meme'

export const SENTRY_TRACES_SAMPLE_RATE = 0.2

export const SENTRY_IGNORE_ERRORS = [/Unreachable hosts/u]

export const BROWSER_NETWORK_ERRORS = [
  /^Failed to fetch(?: \([^)]+\))?$/u,
  /^Load failed(?: \([^)]+\))?$/u,
  /^NetworkError when attempting to fetch resource\.(?: \([^)]+\))?$/u
]

export const BROWSER_NOISE_ERRORS = [
  /not allowed by the user agent or the platform in the current context/u,
  /^Failed to execute '(?:insertBefore|removeChild)' on 'Node'/u,
  /^NS_ERROR_FAILURE/u,
  /^Invalid call to runtime\.sendMessage\(\)/u
]

export const AUTOMATED_BROWSER_USER_AGENT =
  /HeadlessChrome|GoogleOther|meta-webindexer/u

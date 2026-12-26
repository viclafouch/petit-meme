import { parseArgs } from 'node:util'

const FRA1_TO_NEON_ONE_WAY_DELAY_MS = 1

export const { values: options, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    build: { type: 'string', default: '.output' },
    against: { type: 'string' },
    'db-delay': {
      type: 'string',
      default: String(FRA1_TO_NEON_ONE_WAY_DELAY_MS)
    }
  }
})

export const buildDirectory = options.build
export const oneWayDelayMs = Number(options['db-delay'])

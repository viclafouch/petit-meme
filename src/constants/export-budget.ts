import {
  DAY,
  DAYS_PER_WEEK,
  FIVE_MINUTES_MS,
  HOUR,
  TEN_MINUTES_MS
} from './time.ts'

export type ExportBudgetRule = {
  maxPerWindow: number
  windowMs: number
  maxPerBurst: number
  burstWindowMs: number
  blockMsByStrike: readonly number[]
  strikeMemoryMs: number
}

const SECOND_STRIKE_BLOCK_HOURS = 3

const STRIKE_MEMORY_MS = DAYS_PER_WEEK * DAY

const BLOCK_MS_BY_STRIKE = [
  TEN_MINUTES_MS,
  SECOND_STRIKE_BLOCK_HOURS * HOUR,
  DAY
] as const

export const EXPORT_BUDGET_RULES = {
  visitor: {
    maxPerWindow: 50,
    windowMs: DAY,
    maxPerBurst: 10,
    burstWindowMs: FIVE_MINUTES_MS,
    blockMsByStrike: BLOCK_MS_BY_STRIKE,
    strikeMemoryMs: STRIKE_MEMORY_MS
  },
  user: {
    maxPerWindow: 50,
    windowMs: DAY,
    maxPerBurst: 10,
    burstWindowMs: FIVE_MINUTES_MS,
    blockMsByStrike: BLOCK_MS_BY_STRIKE,
    strikeMemoryMs: STRIKE_MEMORY_MS
  },
  premium: {
    maxPerWindow: 150,
    windowMs: DAY,
    maxPerBurst: 20,
    burstWindowMs: FIVE_MINUTES_MS,
    blockMsByStrike: BLOCK_MS_BY_STRIKE,
    strikeMemoryMs: STRIKE_MEMORY_MS
  }
} as const satisfies Record<string, ExportBudgetRule>

export type ExportBudgetRuleName = keyof typeof EXPORT_BUDGET_RULES

export const EXPORT_BOT_ALLOWLIST: readonly string[] = []

export const EXPORT_BUDGET_RETENTION_MS = STRIKE_MEMORY_MS

const SERVER_FN_BASE_PATH = '/_serverFn'

const MEME_EXPORT_FILE_SERVER_FN_ID = 'meme-export-file'

export const MEME_EXPORT_FILE_SERVER_FN = {
  name: 'getMemeExportFile',
  id: MEME_EXPORT_FILE_SERVER_FN_ID,
  path: `${SERVER_FN_BASE_PATH}/${MEME_EXPORT_FILE_SERVER_FN_ID}`
} as const

import { DAY, DAYS_PER_WEEK } from './time.ts'

export const STRIKE_MEMORY_MS = DAYS_PER_WEEK * DAY

export const EXPORT_BOT_ALLOWLIST: readonly string[] = []

const SERVER_FN_BASE_PATH = '/_serverFn'

const MEME_EXPORT_FILE_SERVER_FN_ID = 'meme-export-file'

export const MEME_EXPORT_FILE_SERVER_FN = {
  name: 'getMemeExportFile',
  id: MEME_EXPORT_FILE_SERVER_FN_ID,
  path: `${SERVER_FN_BASE_PATH}/${MEME_EXPORT_FILE_SERVER_FN_ID}`
} as const

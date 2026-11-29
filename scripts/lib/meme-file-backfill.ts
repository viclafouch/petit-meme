import { parseArgs } from 'node:util'
import type { MemeStoredFile } from '~/constants/bunny'
import { MEME_BUNNY_ID_SELECT } from '~/constants/meme'
import { prismaClient } from '~/db/client.server'
import type { MemeStatus } from '~/db/generated/prisma/enums'
import { toErrorText } from '~/helpers/error'
import { processWithConcurrency } from '~/helpers/promise'
import {
  checkMemeFileExists,
  uploadMemeFile
} from '~/server/meme/meme-file.server'
import { countResults } from './concurrency'
import { logEnvironmentInfo } from './env-guard'

const CONCURRENCY = 3

type BackfillResult = 'done' | 'skipped' | 'failed' | 'to-process'

type RunMemeFileBackfillParams = {
  file: MemeStoredFile
  storage: string
  statuses: MemeStatus[]
  extract: (bunnyId: string) => Promise<Buffer<ArrayBuffer>>
  prepare?: () => Promise<void>
}

export const runMemeFileBackfill = async ({
  file,
  storage,
  statuses,
  extract,
  prepare
}: RunMemeFileBackfillParams) => {
  const { values } = parseArgs({
    options: { 'dry-run': { type: 'boolean', default: false } }
  })
  const dryRun = values['dry-run']

  logEnvironmentInfo()
  console.log(`Storage:         ${storage}`)
  console.log(`Mode:            ${dryRun ? 'DRY RUN' : 'WRITE'}\n`)

  if (!dryRun) {
    await prepare?.()
  }

  const memes = await prismaClient.meme.findMany({
    where: { status: { in: statuses } },
    select: { id: true, ...MEME_BUNNY_ID_SELECT },
    orderBy: { createdAt: 'asc' }
  })
  console.log(
    `Found ${memes.length} ${statuses.join(' or ').toLowerCase()} memes\n`
  )

  const backfillMeme = async (bunnyId: string): Promise<BackfillResult> => {
    if (await checkMemeFileExists(bunnyId, file)) {
      return 'skipped'
    }

    if (dryRun) {
      return 'to-process'
    }

    await uploadMemeFile(bunnyId, file, await extract(bunnyId))

    return 'done'
  }

  const results = await processWithConcurrency(
    memes,
    CONCURRENCY,
    async (meme, index) => {
      const prefix = `  [${index + 1}/${memes.length}] ${meme.id} ${meme.video.bunnyId}`

      try {
        const result = await backfillMeme(meme.video.bunnyId)
        console.log(`${prefix} ${result}`)

        return result
      } catch (error) {
        console.error(`${prefix} FAILED: ${toErrorText(error)}`)

        return 'failed'
      }
    }
  )

  const counts = countResults(results)

  console.log('\n--- Summary ---')

  if (dryRun) {
    console.log(`To process: ${counts['to-process'] ?? 0}`)
  } else {
    console.log(`Done:       ${counts.done ?? 0}`)
  }

  console.log(`Skipped:    ${counts.skipped ?? 0}`)
  console.log(`Failed:     ${counts.failed ?? 0}`)

  process.exit((counts.failed ?? 0) > 0 ? 1 : 0)
}

import { parseArgs } from 'node:util'
import { MEME_STORED_FILES, type MemeStoredFile } from '~/constants/bunny'
import { MEME_BUNNY_ID_SELECT } from '~/constants/meme'
import { prismaClient } from '~/db/client.server'
import { MemeStatus } from '~/db/generated/prisma/enums'
import { serverEnv } from '~/env/server.server'
import { toErrorText } from '~/helpers/error'
import { processWithConcurrency } from '~/helpers/promise'
import { fetchThumbnailBytes } from '~/lib/first-frame'
import { extractMp3 } from '~/lib/mp3'
import {
  checkMemeFileExists,
  uploadMemeFile
} from '~/server/meme/meme-file.server'
import { countResults } from './lib/concurrency'
import { logEnvironmentInfo } from './lib/env-guard'
import { fetchOriginal } from './lib/original-video'
import { encodeFirstFrame, watermarkVideo } from './lib/video-files'

const CONCURRENCY = 3

const FILES_BY_STATUS = {
  [MemeStatus.PUBLISHED]: MEME_STORED_FILES,
  [MemeStatus.ARCHIVED]: ['mp4', 'mp3']
} as const satisfies Partial<Record<MemeStatus, readonly MemeStoredFile[]>>

type BuildResult = 'done' | 'skipped' | 'failed' | 'to-process'

type BuildFileParams = {
  bunnyId: string
  original: Blob
}

const toBuffer = async (file: Blob) => {
  return Buffer.from(await file.arrayBuffer())
}

const FILE_BUILDERS = {
  mp4: async ({ original }) => {
    return toBuffer(await watermarkVideo(original))
  },
  mp3: async ({ original }) => {
    return toBuffer(await extractMp3(original))
  },
  'first-frame': async ({ bunnyId, original }) => {
    return Buffer.from(
      await encodeFirstFrame({
        video: original,
        maxBytes: await fetchThumbnailBytes(bunnyId)
      })
    )
  }
} as const satisfies Record<
  MemeStoredFile,
  (params: BuildFileParams) => Promise<Buffer<ArrayBuffer>>
>

const listMissingFiles = async (
  bunnyId: string,
  files: readonly MemeStoredFile[]
) => {
  const missingFiles = await Promise.all(
    files.map(async (file) => {
      return (await checkMemeFileExists(bunnyId, file)) ? [] : [file]
    })
  )

  return missingFiles.flat()
}

const main = async () => {
  const { values } = parseArgs({
    options: { 'dry-run': { type: 'boolean', default: false } }
  })
  const dryRun = values['dry-run']

  logEnvironmentInfo()
  console.log(
    `Storage:         ${serverEnv.BUNNY_STORAGE_API_ORIGIN}/${serverEnv.BUNNY_STORAGE_ZONE_NAME}`
  )
  console.log(`Mode:            ${dryRun ? 'DRY RUN' : 'WRITE'}\n`)

  const memes = await prismaClient.meme.findMany({
    where: { status: { in: [MemeStatus.PUBLISHED, MemeStatus.ARCHIVED] } },
    select: { id: true, status: true, ...MEME_BUNNY_ID_SELECT },
    orderBy: { downloadCount: 'desc' }
  })
  console.log(`Found ${memes.length} published or archived memes\n`)

  const buildMissingFiles = async (
    bunnyId: string,
    files: readonly MemeStoredFile[]
  ): Promise<BuildResult> => {
    const missingFiles = await listMissingFiles(bunnyId, files)

    if (missingFiles.length === 0) {
      return 'skipped'
    }

    if (dryRun) {
      return 'to-process'
    }

    const original = await fetchOriginal(bunnyId)

    await Promise.all(
      missingFiles.map(async (file) => {
        await uploadMemeFile(
          bunnyId,
          file,
          await FILE_BUILDERS[file]({ bunnyId, original })
        )
      })
    )

    return 'done'
  }

  const results = await processWithConcurrency(
    memes,
    CONCURRENCY,
    async ({ id, status, video }, index): Promise<BuildResult> => {
      const prefix = `  [${index + 1}/${memes.length}] ${id}`
      const files =
        status === MemeStatus.ARCHIVED
          ? FILES_BY_STATUS.ARCHIVED
          : FILES_BY_STATUS.PUBLISHED

      try {
        const result = await buildMissingFiles(video.bunnyId, files)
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
  console.log(
    dryRun
      ? `To process: ${counts['to-process'] ?? 0}`
      : `Done:       ${counts.done ?? 0}`
  )
  console.log(`Skipped:    ${counts.skipped ?? 0}`)
  console.log(`Failed:     ${counts.failed ?? 0}`)

  process.exit((counts.failed ?? 0) > 0 ? 1 : 0)
}

void main()

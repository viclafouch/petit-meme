import { execFile } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import {
  BUNNY_STORAGE_ENDPOINT,
  MEME_FIRST_FRAME_FILE_NAME
} from '~/constants/bunny'
import { MemeStatus } from '~/db/generated/prisma/enums'
import { serverEnv } from '~/env/server.server'
import { FFMPEG_INPUT_FILE } from '~/lib/ffmpeg'
import {
  encodeFirstFrameWithinBudget,
  fetchThumbnailBytes
} from '~/lib/first-frame'
import { runMemeFileBackfill } from './lib/meme-file-backfill'
import { downloadOriginalVideo } from './lib/original-video'

// oxlint-disable-next-line typescript/strict-void-return -- util.promisify picks execFile's custom promisified form, not the callback overload the rule compares against
const execFileAsync = promisify(execFile)

const TOOL_TIMEOUT_MS = 120_000
const FIRST_FRAME_PNG_FILE = 'first-frame.png'

const assertCwebpIsInstalled = async () => {
  try {
    await execFileAsync('cwebp', ['-version'])
  } catch {
    throw new Error(
      'cwebp is missing, the local ffmpeg has no WebP encoder: brew install webp'
    )
  }
}

const extractFirstFrame = async (bunnyId: string) => {
  const workDir = await fs.mkdtemp(
    path.join(os.tmpdir(), 'backfill-first-frame-')
  )

  try {
    const [thumbnailBytes] = await Promise.all([
      fetchThumbnailBytes(bunnyId),
      downloadOriginalVideo(bunnyId, path.join(workDir, FFMPEG_INPUT_FILE))
    ])

    await execFileAsync(
      'ffmpeg',
      [
        '-v',
        'error',
        '-i',
        FFMPEG_INPUT_FILE,
        '-frames:v',
        '1',
        '-y',
        FIRST_FRAME_PNG_FILE
      ],
      { cwd: workDir, timeout: TOOL_TIMEOUT_MS }
    )

    const image = await encodeFirstFrameWithinBudget({
      encode: async (quality) => {
        await execFileAsync(
          'cwebp',
          [
            '-quiet',
            '-q',
            String(quality),
            '-metadata',
            'none',
            FIRST_FRAME_PNG_FILE,
            '-o',
            MEME_FIRST_FRAME_FILE_NAME
          ],
          { cwd: workDir, timeout: TOOL_TIMEOUT_MS }
        )

        return fs.readFile(path.join(workDir, MEME_FIRST_FRAME_FILE_NAME))
      },
      maxBytes: thumbnailBytes
    })

    return Buffer.from(image)
  } finally {
    await fs.rm(workDir, { recursive: true, force: true })
  }
}

void runMemeFileBackfill({
  file: 'first-frame',
  storage: `${BUNNY_STORAGE_ENDPOINT}/${serverEnv.BUNNY_IMAGES_STORAGE_ZONE_NAME}`,
  statuses: [MemeStatus.PUBLISHED],
  extract: extractFirstFrame,
  prepare: assertCwebpIsInstalled
})

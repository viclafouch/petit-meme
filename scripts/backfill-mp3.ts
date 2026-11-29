import { execFile } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import { BUNNY_STORAGE_ENDPOINT } from '~/constants/bunny'
import { MemeStatus } from '~/db/generated/prisma/enums'
import { serverEnv } from '~/env/server.server'
import {
  FFMPEG_AUDIO_OUTPUT,
  FFMPEG_INPUT_FILE,
  FFMPEG_MP3_ENCODING_ARGS
} from '~/lib/ffmpeg'
import { buildMp3InputArgs, parseVideoProbe, VIDEO_PROBE_ARGS } from '~/lib/mp3'
import { runMemeFileBackfill } from './lib/meme-file-backfill'
import { downloadOriginalVideo } from './lib/original-video'

// oxlint-disable-next-line typescript/strict-void-return -- util.promisify picks execFile's custom promisified form, not the callback overload the rule compares against
const execFileAsync = promisify(execFile)

const FFMPEG_TIMEOUT_MS = 120_000

const extractMp3 = async (bunnyId: string) => {
  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), 'backfill-mp3-'))

  try {
    await downloadOriginalVideo(bunnyId, path.join(workDir, FFMPEG_INPUT_FILE))

    const { stdout } = await execFileAsync('ffprobe', VIDEO_PROBE_ARGS, {
      cwd: workDir,
      timeout: FFMPEG_TIMEOUT_MS
    })

    await execFileAsync(
      'ffmpeg',
      [
        '-v',
        'error',
        ...buildMp3InputArgs(parseVideoProbe(stdout)),
        ...FFMPEG_MP3_ENCODING_ARGS
      ],
      { cwd: workDir, timeout: FFMPEG_TIMEOUT_MS }
    )

    return await fs.readFile(path.join(workDir, FFMPEG_AUDIO_OUTPUT.fileName))
  } finally {
    await fs.rm(workDir, { recursive: true, force: true })
  }
}

void runMemeFileBackfill({
  file: 'mp3',
  storage: `${BUNNY_STORAGE_ENDPOINT}/${serverEnv.BUNNY_STORAGE_ZONE_NAME}`,
  statuses: [MemeStatus.PUBLISHED, MemeStatus.ARCHIVED],
  extract: extractMp3
})

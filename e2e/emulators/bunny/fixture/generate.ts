import { execFile } from 'node:child_process'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { promisify } from 'node:util'
import {
  WATERMARK_ASSET_PATH,
  WATERMARK_FFMPEG_FILTER
} from '~/constants/watermark'
import { buildMp3InputArgs } from '../../../../scripts/lib/ffmpeg'
import {
  FIXTURE_RENDITIONS,
  FIXTURE_STORED_FILES,
  FIXTURE_STREAM_FILES,
  FIXTURE_VIDEO
} from './video'

// oxlint-disable-next-line typescript/strict-void-return -- util.promisify picks execFile's custom promisified form, not the callback overload the rule compares against
const execFileAsync = promisify(execFile)

const SOURCE_VIDEO = path.resolve('public/videos/want-a-cookie.mp4')
const WATERMARK_PATH = path.resolve(`public${WATERMARK_ASSET_PATH}`)
const FRAME_RATE = 24
const HLS_SEGMENT_SECONDS = 2
const PREVIEW_FRAME_COUNT = 6

const { directory } = FIXTURE_VIDEO

const fromDirectory = (...segments: string[]) => {
  return path.join(directory, ...segments)
}

const ffmpeg = (args: readonly string[]) => {
  return execFileAsync('ffmpeg', [
    '-hide_banner',
    '-loglevel',
    'error',
    '-y',
    ...args
  ])
}

const buildOriginal = () => {
  return ffmpeg([
    '-t',
    String(FIXTURE_VIDEO.duration),
    '-i',
    SOURCE_VIDEO,
    '-an',
    '-filter:v',
    `scale=${FIXTURE_VIDEO.width}:${FIXTURE_VIDEO.height},fps=${FRAME_RATE}`,
    '-c:v',
    'libx264',
    '-profile:v',
    'main',
    '-pix_fmt',
    'yuv420p',
    '-crf',
    '30',
    '-movflags',
    '+faststart',
    '-map_metadata',
    '-1',
    fromDirectory(FIXTURE_STREAM_FILES.original)
  ])
}

type FixtureRendition = (typeof FIXTURE_RENDITIONS)[number]

const buildRenditionEncodingArgs = ({
  width,
  height,
  isSource
}: FixtureRendition) => {
  if (isSource) {
    return ['-c', 'copy']
  }

  return [
    '-filter:v',
    `scale=${width}:${height}`,
    '-c:v',
    'libx264',
    '-profile:v',
    'main',
    '-pix_fmt',
    'yuv420p',
    '-crf',
    '32'
  ]
}

const buildRendition = async (rendition: FixtureRendition) => {
  await mkdir(fromDirectory(rendition.name), { recursive: true })
  await ffmpeg([
    '-i',
    fromDirectory(FIXTURE_STREAM_FILES.original),
    ...buildRenditionEncodingArgs(rendition),
    '-f',
    'hls',
    '-hls_time',
    String(HLS_SEGMENT_SECONDS),
    '-hls_playlist_type',
    'vod',
    '-hls_segment_filename',
    fromDirectory(rendition.name, 'video%d.ts'),
    fromDirectory(rendition.name, 'video.m3u8')
  ])
}

const buildHlsStream = async () => {
  await Promise.all(FIXTURE_RENDITIONS.map(buildRendition))
  await writeFile(
    fromDirectory(FIXTURE_STREAM_FILES.playlist),
    [
      '#EXTM3U',
      '#EXT-X-VERSION:3',
      ...FIXTURE_RENDITIONS.flatMap(({ name, width, height, bandwidth }) => {
        return [
          `#EXT-X-STREAM-INF:BANDWIDTH=${bandwidth},RESOLUTION=${width}x${height}`,
          `${name}/video.m3u8`
        ]
      }),
      ''
    ].join('\n')
  )
}

const buildMp4Fallback = () => {
  return ffmpeg([
    '-i',
    fromDirectory(FIXTURE_STREAM_FILES.original),
    '-filter:v',
    'scale=-2:240',
    '-c:v',
    'libx264',
    '-crf',
    '32',
    '-c:a',
    'copy',
    '-movflags',
    '+faststart',
    fromDirectory(FIXTURE_STREAM_FILES.mp4Fallback)
  ])
}

const buildThumbnail = () => {
  return ffmpeg([
    '-i',
    fromDirectory(FIXTURE_STREAM_FILES.original),
    '-frames:v',
    '1',
    '-q:v',
    '5',
    fromDirectory(FIXTURE_STREAM_FILES.thumbnail)
  ])
}

const buildPreview = async () => {
  const framesDirectory = fromDirectory('.preview-frames')
  await mkdir(framesDirectory, { recursive: true })

  try {
    await ffmpeg([
      '-i',
      fromDirectory(FIXTURE_STREAM_FILES.original),
      '-filter:v',
      `fps=${PREVIEW_FRAME_COUNT / FIXTURE_VIDEO.duration},scale=180:-2`,
      path.join(framesDirectory, 'frame%d.png')
    ])
    const frames = Array.from({ length: PREVIEW_FRAME_COUNT }, (_, index) => {
      return path.join(framesDirectory, `frame${index + 1}.png`)
    })
    await execFileAsync('img2webp', [
      '-loop',
      '0',
      '-lossy',
      '-q',
      '40',
      '-d',
      '500',
      ...frames,
      '-o',
      fromDirectory(FIXTURE_STREAM_FILES.preview)
    ])
  } finally {
    await rm(framesDirectory, { recursive: true, force: true })
  }
}

const buildWatermarkedVideo = () => {
  return ffmpeg([
    '-i',
    fromDirectory(FIXTURE_STREAM_FILES.original),
    '-i',
    WATERMARK_PATH,
    '-filter_complex',
    WATERMARK_FFMPEG_FILTER,
    '-map',
    '0:a:0?',
    '-c:v',
    'libx264',
    '-c:a',
    'copy',
    '-crf',
    '30',
    '-pix_fmt',
    'yuv420p',
    '-map_metadata',
    '-1',
    fromDirectory(FIXTURE_STORED_FILES.mp4)
  ])
}

const buildSound = () => {
  return ffmpeg([
    ...buildMp3InputArgs({ hasAudio: false, duration: FIXTURE_VIDEO.duration }),
    '-c:a',
    'libmp3lame',
    '-q:a',
    '2',
    '-map_metadata',
    '-1',
    '-id3v2_version',
    '0',
    fromDirectory(FIXTURE_STORED_FILES.mp3)
  ])
}

const buildFirstFrame = async () => {
  const framePath = fromDirectory('.first-frame.png')

  try {
    await ffmpeg([
      '-i',
      fromDirectory(FIXTURE_STREAM_FILES.original),
      '-frames:v',
      '1',
      framePath
    ])
    await execFileAsync('cwebp', [
      '-quiet',
      '-q',
      '75',
      '-metadata',
      'none',
      framePath,
      '-o',
      fromDirectory(FIXTURE_STORED_FILES['first-frame'])
    ])
  } finally {
    await rm(framePath, { force: true })
  }
}

await rm(directory, { recursive: true, force: true })
await mkdir(directory, { recursive: true })
await buildOriginal()
await Promise.all([
  buildHlsStream(),
  buildMp4Fallback(),
  buildThumbnail(),
  buildPreview(),
  buildWatermarkedVideo(),
  buildSound(),
  buildFirstFrame()
])

console.log(`The e2e video files are in ${directory}`)

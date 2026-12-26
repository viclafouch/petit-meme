import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import {
  FilePathTarget,
  HlsOutputFormat,
  Mp4OutputFormat,
  MpegTsOutputFormat,
  Output,
  PathedTarget,
  Quality,
  VideoSampleSink
} from 'mediabunny'
import sharp from 'sharp'
import {
  convert,
  createBufferOutput,
  getVideoTrack,
  readOutput,
  readVideo
} from '~/lib/conversion'
import { extractMp3 } from '~/lib/mp3'
import {
  encodeFirstFrame,
  watermarkVideo
} from '../../../../scripts/lib/video-files'
import { toImage } from '../../../../scripts/lib/video-image'
import {
  FIXTURE_RENDITIONS,
  FIXTURE_STORED_FILES,
  FIXTURE_STREAM_FILES,
  FIXTURE_VIDEO
} from './video'

const SOURCE_VIDEO = path.resolve('public/videos/want-a-cookie.mp4')
const FRAME_RATE = 24
const ORIGINAL_QUALITY = new Quality('low')
const RENDITION_QUALITY = new Quality('very-low')
const FALLBACK_HEIGHT = 240
const THUMBNAIL_QUALITY = 75
const PREVIEW = {
  frameCount: 6,
  width: 180,
  quality: 40,
  delayMs: 500
} as const

const { directory, duration, width, height } = FIXTURE_VIDEO

const fromDirectory = (...segments: string[]) => {
  return path.join(directory, ...segments)
}

const save = async (fileName: string, file: Blob | Uint8Array) => {
  await writeFile(
    fromDirectory(fileName),
    file instanceof Blob ? new Uint8Array(await file.arrayBuffer()) : file
  )
}

const buildOriginal = async () => {
  const source = new Blob([await readFile(SOURCE_VIDEO)])

  return readVideo(source, async (input) => {
    const output = createBufferOutput(
      new Mp4OutputFormat({ fastStart: 'in-memory' })
    )

    await convert({
      input,
      output,
      trim: { start: 0, end: duration },
      video: {
        width,
        height,
        fit: 'fill',
        frameRate: FRAME_RATE,
        codec: 'avc',
        quality: ORIGINAL_QUALITY
      },
      audio: { discard: true }
    })

    return readOutput(output, 'video/mp4')
  })
}

const buildHlsStream = (original: Blob) => {
  return readVideo(original, async (input) => {
    await Promise.all(
      FIXTURE_RENDITIONS.map((rendition) => {
        return mkdir(fromDirectory(rendition.name), { recursive: true })
      })
    )

    await convert({
      input,
      output: new Output({
        format: new HlsOutputFormat({
          segmentFormat: new MpegTsOutputFormat(),
          targetDuration: duration,
          getPlaylistPath: ({ n }) => {
            return `${FIXTURE_RENDITIONS[n - 1]?.name}/video.m3u8`
          },
          getSegmentPath: ({ n }) => {
            return `video${n - 1}.ts`
          }
        }),
        target: new PathedTarget(
          FIXTURE_STREAM_FILES.playlist,
          ({ path: filePath }) => {
            return new FilePathTarget(fromDirectory(filePath))
          }
        )
      }),
      video: FIXTURE_RENDITIONS.map((rendition) => {
        return {
          width: rendition.width,
          height: rendition.height,
          fit: 'fill',
          codec: 'avc',
          quality: RENDITION_QUALITY,
          keyFrameInterval: duration
        }
      })
    })
  })
}

const buildMp4Fallback = (original: Blob) => {
  return readVideo(original, async (input) => {
    const output = createBufferOutput(
      new Mp4OutputFormat({ fastStart: 'in-memory' })
    )

    await convert({
      input,
      output,
      video: {
        height: FALLBACK_HEIGHT,
        codec: 'avc',
        quality: RENDITION_QUALITY
      }
    })

    return readOutput(output, 'video/mp4')
  })
}

const buildImages = (original: Blob) => {
  return readVideo(original, async (input) => {
    const { videoTrack } = await getVideoTrack(input)
    const sink = new VideoSampleSink(videoTrack)
    const timestamps = Array.from(
      { length: PREVIEW.frameCount },
      (_, index) => {
        return (index * duration) / PREVIEW.frameCount
      }
    )
    const frames: Buffer[] = []

    for await (const sample of sink.samplesAtTimestamps(timestamps)) {
      if (sample === null) {
        throw new Error('The original misses a preview frame')
      }

      const { image } = await toImage(sample, { width, height })
      sample.close()

      if (frames.length === 0) {
        await image
          .clone()
          .jpeg({ quality: THUMBNAIL_QUALITY })
          .toFile(fromDirectory(FIXTURE_STREAM_FILES.thumbnail))
      }

      frames.push(await image.resize({ width: PREVIEW.width }).png().toBuffer())
    }

    await sharp(frames, { join: { animated: true } })
      .webp({ quality: PREVIEW.quality, delay: PREVIEW.delayMs, loop: 0 })
      .toFile(fromDirectory(FIXTURE_STREAM_FILES.preview))
  })
}

await rm(directory, { recursive: true, force: true })
await mkdir(directory, { recursive: true })

const original = await buildOriginal()

await Promise.all([
  save(FIXTURE_STREAM_FILES.original, original),
  buildHlsStream(original),
  buildMp4Fallback(original).then((file) => {
    return save(FIXTURE_STREAM_FILES.mp4Fallback, file)
  }),
  buildImages(original),
  watermarkVideo(original).then((file) => {
    return save(FIXTURE_STORED_FILES.mp4, file)
  }),
  extractMp3(original).then((file) => {
    return save(FIXTURE_STORED_FILES.mp3, file)
  }),
  encodeFirstFrame({
    video: original,
    maxBytes: Number.POSITIVE_INFINITY
  }).then((file) => {
    return save(FIXTURE_STORED_FILES['first-frame'], file)
  })
])

console.log(`The e2e video files are in ${directory}`)

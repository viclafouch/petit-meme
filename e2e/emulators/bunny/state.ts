import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { buildWatermarkedFileName } from '~/constants/watermark'
import {
  FIXTURE_STORED_FILES,
  FIXTURE_STREAM_FILES,
  FIXTURE_VIDEO
} from './fixture/video'

type StoredFile = {
  bytes: Uint8Array
  contentType: string
}

export type LibraryVideo = {
  guid: string
  title: string
  width: number
  height: number
  length: number
  original: Uint8Array | null
}

const CONTENT_TYPES = {
  '.m3u8': 'application/x-mpegurl',
  '.ts': 'video/mp2t',
  '.mp4': 'video/mp4',
  '.mp3': 'audio/mpeg',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp'
} as const satisfies Record<string, string>

const STORED_FILE_NAMES = new Set<string>(Object.values(FIXTURE_STORED_FILES))

export const toContentType = (filePath: string) => {
  return (
    Object.entries(CONTENT_TYPES).find(([extension]) => {
      return filePath.endsWith(extension)
    })?.[1] ?? 'application/octet-stream'
  )
}

const readFixtureFiles = async () => {
  const relativePaths = await readdir(FIXTURE_VIDEO.directory, {
    recursive: true
  })
  const files = await Promise.all(
    relativePaths
      .filter((relativePath) => {
        return path.extname(relativePath) !== ''
      })
      .map(async (relativePath) => {
        const bytes = await readFile(
          path.join(FIXTURE_VIDEO.directory, relativePath)
        )

        return [
          relativePath.split(path.sep).join('/'),
          {
            bytes: new Uint8Array(bytes),
            contentType: toContentType(relativePath)
          }
        ] as const
      })
  )

  return new Map<string, StoredFile>(files)
}

type CreateBunnyStateParams = {
  videoId: string
  filesZoneName: string
  imagesZoneName: string
}

export const createBunnyState = async ({
  videoId,
  filesZoneName,
  imagesZoneName
}: CreateBunnyStateParams) => {
  const fixtureFiles = await readFixtureFiles()
  const readFixtureFile = (relativePath: string) => {
    const file = fixtureFiles.get(relativePath)

    if (file === undefined) {
      throw new Error(`The e2e video fixture misses ${relativePath}`)
    }

    return file
  }

  const videos = new Map<string, LibraryVideo>([
    [
      videoId,
      {
        guid: videoId,
        title: 'e2e',
        width: FIXTURE_VIDEO.width,
        height: FIXTURE_VIDEO.height,
        length: FIXTURE_VIDEO.duration,
        original: null
      }
    ]
  ])

  const storageZones = new Map<string, Map<string, StoredFile>>([
    [
      filesZoneName,
      new Map([
        [
          buildWatermarkedFileName(videoId),
          readFixtureFile(FIXTURE_STORED_FILES.mp4)
        ],
        [`${videoId}.mp3`, readFixtureFile(FIXTURE_STORED_FILES.mp3)]
      ])
    ],
    [
      imagesZoneName,
      new Map([
        [
          `${videoId}/first-frame.webp`,
          readFixtureFile(FIXTURE_STORED_FILES['first-frame'])
        ]
      ])
    ]
  ])

  const readVideoFile = (video: LibraryVideo, file: string) => {
    if (file === 'original') {
      const original = readFixtureFile(FIXTURE_STREAM_FILES.original)

      return video.original === null
        ? original
        : { ...original, bytes: video.original }
    }

    return STORED_FILE_NAMES.has(file) ? undefined : fixtureFiles.get(file)
  }

  return { videos, storageZones, readVideoFile }
}

export type BunnyState = Awaited<ReturnType<typeof createBunnyState>>

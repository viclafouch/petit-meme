import path from 'node:path'

export const FIXTURE_VIDEO = {
  duration: 3,
  width: 360,
  height: 426,
  directory: path.resolve(import.meta.dirname, 'files')
} as const

export const FIXTURE_RENDITIONS = [
  {
    name: '360p',
    width: FIXTURE_VIDEO.width,
    height: FIXTURE_VIDEO.height,
    bandwidth: 400_000,
    isSource: true
  },
  { name: '240p', width: 240, height: 284, bandwidth: 200_000, isSource: false }
] as const

export const FIXTURE_STREAM_FILES = {
  original: 'original.mp4',
  playlist: 'playlist.m3u8',
  mp4Fallback: 'play_240p.mp4',
  thumbnail: 'thumbnail.jpg',
  preview: 'preview.webp'
} as const

export const FIXTURE_STORED_FILES = {
  mp4: 'watermarked.mp4',
  mp3: 'sound.mp3',
  'first-frame': 'first-frame.webp'
} as const

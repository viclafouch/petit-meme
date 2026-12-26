import { z } from 'zod'

type VideoProbe = {
  hasAudio: boolean
  duration: number
}

const SILENT_AUDIO_SOURCE = 'anullsrc=channel_layout=stereo:sample_rate=44100'

const PROBE_SCHEMA = z.object({
  streams: z.array(z.object({ codec_type: z.string() })).default([]),
  format: z.object({ duration: z.coerce.number().positive() })
})

export const FFMPEG_INPUT_FILE = 'input.mp4'

export const FFMPEG_MP3_FILE = 'output.mp3'

export const VIDEO_PROBE_ARGS = [
  '-v',
  'error',
  '-select_streams',
  'a',
  '-show_entries',
  'stream=codec_type:format=duration',
  '-of',
  'json',
  FFMPEG_INPUT_FILE
] as const satisfies readonly string[]

export const FFMPEG_MP3_ENCODING_ARGS = [
  '-vn',
  '-c:a',
  'libmp3lame',
  '-b:a',
  '192k',
  '-map_metadata',
  '-1',
  '-id3v2_version',
  '0',
  '-y',
  FFMPEG_MP3_FILE
] as const satisfies readonly string[]

export const parseVideoProbe = (probeOutput: string): VideoProbe => {
  const { streams, format } = PROBE_SCHEMA.parse(JSON.parse(probeOutput))

  return { hasAudio: streams.length > 0, duration: format.duration }
}

export const buildMp3InputArgs = ({ hasAudio, duration }: VideoProbe) => {
  if (hasAudio) {
    return ['-i', FFMPEG_INPUT_FILE, '-map', '0:a:0']
  }

  return ['-f', 'lavfi', '-t', String(duration), '-i', SILENT_AUDIO_SOURCE]
}

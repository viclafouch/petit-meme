import {
  AudioSample,
  AudioSampleSource,
  canEncodeAudio,
  Mp3OutputFormat,
  Quality,
  type AudioEncodingConfig
} from 'mediabunny'
import { registerMp3Encoder } from '@mediabunny/mp3-encoder'
import { MEME_STORED_FILE_CONTENT_TYPES } from '~/constants/bunny'
import {
  convert,
  createBufferOutput,
  readOutput,
  readVideo
} from '~/lib/conversion'

const MP3_ENCODING = {
  codec: 'mp3',
  quality: new Quality({ bitrate: 192_000 })
} as const satisfies AudioEncodingConfig

const SILENCE_SAMPLE_RATE = 44_100

const writeSilence = async (
  output: ReturnType<typeof createBufferOutput>,
  duration: number
) => {
  const source = new AudioSampleSource(MP3_ENCODING)
  const silence = new AudioSample({
    data: new Float32Array(Math.ceil(duration * SILENCE_SAMPLE_RATE)),
    format: 'f32',
    numberOfChannels: 1,
    sampleRate: SILENCE_SAMPLE_RATE,
    timestamp: 0
  })

  output.addAudioTrack(source)
  await output.start()
  await source.add(silence)
  silence.close()
  await output.finalize()
}

export const extractMp3 = async (video: Blob) => {
  if (!(await canEncodeAudio('mp3'))) {
    registerMp3Encoder()
  }

  return readVideo(video, async (input) => {
    const audioTrack = await input.getPrimaryAudioTrack()
    const output = createBufferOutput(new Mp3OutputFormat())

    await (audioTrack === null
      ? writeSilence(output, await input.computeDuration())
      : convert({
          input,
          output,
          video: { discard: true },
          audio: MP3_ENCODING
        }))

    return readOutput(output, MEME_STORED_FILE_CONTENT_TYPES.mp3)
  })
}

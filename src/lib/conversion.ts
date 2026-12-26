import {
  BlobSource,
  BufferTarget,
  Conversion,
  Input,
  MP4,
  Output,
  QTFF,
  type ConversionOptions,
  type OutputFormat
} from 'mediabunny'

export const openVideo = (video: Blob) => {
  return new Input({ source: new BlobSource(video), formats: [MP4, QTFF] })
}

export const readVideo = async <TResult>(
  video: Blob,
  read: (input: Input) => Promise<TResult>
) => {
  const input = openVideo(video)

  try {
    return await read(input)
  } finally {
    input.dispose()
  }
}

const roundToEven = (size: number) => {
  return 2 * Math.round(size / 2)
}

export const getVideoTrack = async (input: Input) => {
  const videoTrack = await input.getPrimaryVideoTrack()

  if (videoTrack === null) {
    throw new Error('The video has no picture')
  }

  const [width, height] = await Promise.all([
    videoTrack.getDisplayWidth(),
    videoTrack.getDisplayHeight()
  ])

  return {
    videoTrack,
    width: roundToEven(width),
    height: roundToEven(height)
  }
}

export const createBufferOutput = (format: OutputFormat) => {
  return new Output({ format, target: new BufferTarget() })
}

type BufferOutput = ReturnType<typeof createBufferOutput>

export const readOutput = ({ target }: BufferOutput, type: string) => {
  if (target.buffer === null) {
    throw new Error('The conversion produced no file')
  }

  return new Blob([target.buffer], { type })
}

type ConvertParams = ConversionOptions & {
  onProgress?: (progress: number) => void
}

export const convert = async ({ onProgress, ...options }: ConvertParams) => {
  const conversion = await Conversion.init({
    tracks: 'primary',
    tags: {},
    ...options
  })
  const lostTracks = conversion.discardedTracks.filter(({ reason }) => {
    return reason !== 'discarded_by_user'
  })

  if (!conversion.isValid || lostTracks.length > 0) {
    const reasons = lostTracks.map(({ track, reason }) => {
      return `${track.type} ${reason}`
    })

    throw new Error(
      `This browser cannot convert the video (${reasons.join(', ')})`
    )
  }

  conversion.onProgress = onProgress
  await conversion.execute()
}

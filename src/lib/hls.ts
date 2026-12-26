import { preloadModule } from 'react-dom'
import { createClientOnlyFn } from '@tanstack/react-start'

export type HlsPlayer = InstanceType<
  NonNullable<Awaited<ReturnType<typeof loadHls>>>
>

export const hlsPlayerByVideo = new WeakMap<HTMLVideoElement, HlsPlayer>()

export const loadHls = async () => {
  try {
    const { default: Hls } = await import('hls.js/light')

    return Hls
  } catch {
    return null
  }
}

export const downloadHls = createClientOnlyFn(() => {
  if (HLS_CHUNK_URL !== '') {
    preloadModule(HLS_CHUNK_URL)
  }
})

export const preloadHls = createClientOnlyFn(() => {
  void loadHls()
})

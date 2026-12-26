import { fetchOriginalVideo } from '~/server/platforms/bunny.server'

const FETCH_TIMEOUT_MS = 30_000

export const fetchOriginal = async (bunnyId: string) => {
  const response = await fetchOriginalVideo(bunnyId, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS)
  })

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`)
  }

  return response.blob()
}

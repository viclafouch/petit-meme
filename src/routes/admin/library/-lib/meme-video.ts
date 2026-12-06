import { BUNNY_STATUS } from '~/constants/bunny'
import { matchIsVideoPlayable } from '~/lib/video'

export type MemeVideoPhase = 'encoding' | 'ready' | 'failed' | 'deleted'

export const resolveMemeVideoPhase = (bunnyStatus: number): MemeVideoPhase => {
  if (matchIsVideoPlayable(bunnyStatus)) {
    return 'ready'
  }

  if (bunnyStatus === BUNNY_STATUS.FAILED) {
    return 'failed'
  }

  if (bunnyStatus === BUNNY_STATUS.VIDEO_DELETED) {
    return 'deleted'
  }

  return 'encoding'
}

export const resolveEncodingStepLabel = (bunnyStatus: number) => {
  if (bunnyStatus === BUNNY_STATUS.PROCESSING) {
    return 'Bunny prépare la vidéo'
  }

  if (bunnyStatus === BUNNY_STATUS.ENCODING) {
    return 'Bunny encode la vidéo'
  }

  return 'Vidéo en file chez Bunny'
}

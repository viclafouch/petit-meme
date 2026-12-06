import { describe, expect, it } from 'vitest'
import { BUNNY_STATUS } from '~/constants/bunny'
import {
  resolveEncodingStepLabel,
  resolveMemeVideoPhase
} from '~/routes/admin/library/-lib/meme-video'

describe('resolveMemeVideoPhase', () => {
  it.each([
    [BUNNY_STATUS.QUEUED, 'encoding'],
    [BUNNY_STATUS.PROCESSING, 'encoding'],
    [BUNNY_STATUS.ENCODING, 'encoding'],
    [BUNNY_STATUS.FINISHED, 'ready'],
    [BUNNY_STATUS.RESOLUTION_FINISHED, 'ready'],
    [BUNNY_STATUS.FAILED, 'failed'],
    [BUNNY_STATUS.VIDEO_DELETED, 'deleted']
  ])('reads Bunny status %i as %s', (bunnyStatus, phase) => {
    expect(resolveMemeVideoPhase(bunnyStatus)).toBe(phase)
  })
})

describe('resolveEncodingStepLabel', () => {
  it('names the step Bunny reported', () => {
    expect(resolveEncodingStepLabel(BUNNY_STATUS.ENCODING)).toBe(
      'Bunny encode la vidéo'
    )
  })

  it('reads a video Bunny has not picked up yet as queued', () => {
    expect(resolveEncodingStepLabel(BUNNY_STATUS.QUEUED)).toBe(
      'Vidéo en file chez Bunny'
    )
  })
})

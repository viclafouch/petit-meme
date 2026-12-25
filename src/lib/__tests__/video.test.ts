import { describe, expect, it } from 'vitest'
import { BUNNY_STATUS } from '~/constants/bunny'
import { resolveLatestBunnyStatus } from '~/lib/video'

describe('resolveLatestBunnyStatus', () => {
  it('keeps the loaded status over an older polled one left in the cache', () => {
    expect(
      resolveLatestBunnyStatus(BUNNY_STATUS.ENCODING, BUNNY_STATUS.FINISHED)
    ).toBe(BUNNY_STATUS.FINISHED)
  })

  it('takes the polled status once Bunny moves past the loaded one', () => {
    expect(
      resolveLatestBunnyStatus(BUNNY_STATUS.FINISHED, BUNNY_STATUS.QUEUED)
    ).toBe(BUNNY_STATUS.FINISHED)
  })

  it('falls back to the loaded status before the first poll', () => {
    expect(resolveLatestBunnyStatus(undefined, BUNNY_STATUS.PROCESSING)).toBe(
      BUNNY_STATUS.PROCESSING
    )
  })
})

import { describe, expect, it } from 'vitest'
import { matchCanOfferInstall } from '~/helpers/export-follow-up'

const PERSON_ON_A_PHONE = {
  isInstallable: true,
  isOnPhone: true,
  isOverFullScreenPlayer: false,
  wasInstallOffered: false
}

describe('matchCanOfferInstall', () => {
  it('should offer the app on a phone', () => {
    expect(matchCanOfferInstall(PERSON_ON_A_PHONE)).toBe(true)
  })

  it.each([
    { reason: 'on a computer', situation: { isOnPhone: false } },
    { reason: 'once installed', situation: { isInstallable: false } },
    { reason: 'twice', situation: { wasInstallOffered: true } },
    {
      reason: 'over a full screen player',
      situation: { isOverFullScreenPlayer: true }
    }
  ])('should never offer the app $reason', ({ situation }) => {
    expect(matchCanOfferInstall({ ...PERSON_ON_A_PHONE, ...situation })).toBe(
      false
    )
  })
})

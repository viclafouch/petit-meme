import { describe, expect, it } from 'vitest'
import { DAY } from '~/constants/time'
import { resolveExportFollowUp } from '~/helpers/export-follow-up'

const NOW = new Date('2026-11-14T12:00:00.000Z').getTime()
const PREMIUM_QUIET_DAYS = 3

const FREE_PERSON_AFTER_AN_EXPORT = {
  isPremium: false,
  isInstallable: true,
  isOnPhone: true,
  canShowInstallOfferHere: true,
  wasInstallOffered: false,
  premiumSnoozedAt: null,
  now: NOW
}

const FREE_PERSON_WHO_JUST_SAW_PREMIUM = {
  ...FREE_PERSON_AFTER_AN_EXPORT,
  premiumSnoozedAt: NOW - DAY
}

describe('resolveExportFollowUp', () => {
  it('should offer Premium after the first export', () => {
    expect(resolveExportFollowUp(FREE_PERSON_AFTER_AN_EXPORT)).toBe('premium')
  })

  it('should offer the app on a phone while Premium keeps quiet', () => {
    expect(resolveExportFollowUp(FREE_PERSON_WHO_JUST_SAW_PREMIUM)).toBe(
      'install'
    )
  })

  it('should never offer the app on a computer', () => {
    expect(
      resolveExportFollowUp({
        ...FREE_PERSON_WHO_JUST_SAW_PREMIUM,
        isOnPhone: false
      })
    ).toBeNull()
  })

  it('should keep the app offer for later over a full screen player', () => {
    expect(
      resolveExportFollowUp({
        ...FREE_PERSON_WHO_JUST_SAW_PREMIUM,
        canShowInstallOfferHere: false
      })
    ).toBeNull()
  })

  it('should stay quiet once both were offered', () => {
    expect(
      resolveExportFollowUp({
        ...FREE_PERSON_WHO_JUST_SAW_PREMIUM,
        wasInstallOffered: true
      })
    ).toBeNull()
  })

  it('should offer Premium again once the quiet period is over', () => {
    expect(
      resolveExportFollowUp({
        ...FREE_PERSON_AFTER_AN_EXPORT,
        premiumSnoozedAt: NOW - PREMIUM_QUIET_DAYS * DAY
      })
    ).toBe('premium')
  })

  it('should offer the app, never Premium, to a Premium person', () => {
    expect(
      resolveExportFollowUp({ ...FREE_PERSON_AFTER_AN_EXPORT, isPremium: true })
    ).toBe('install')
  })

  it('should leave a Premium person alone once the app is installed', () => {
    expect(
      resolveExportFollowUp({
        ...FREE_PERSON_AFTER_AN_EXPORT,
        isPremium: true,
        isInstallable: false
      })
    ).toBeNull()
  })
})

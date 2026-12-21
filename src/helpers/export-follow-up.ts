import { DAY } from '~/constants/time'

const PREMIUM_INVITATION_QUIET_DAYS = 3

const PREMIUM_INVITATION_QUIET_PERIOD_MS = PREMIUM_INVITATION_QUIET_DAYS * DAY

export type ExportFollowUp = 'install' | 'premium'

type ResolveExportFollowUpParams = {
  isPremium: boolean
  isInstallable: boolean
  isOnPhone: boolean
  canShowInstallOfferHere: boolean
  wasInstallOffered: boolean
  premiumSnoozedAt: number | null
  now: number
}

export const resolveExportFollowUp = ({
  isPremium,
  isInstallable,
  isOnPhone,
  canShowInstallOfferHere,
  wasInstallOffered,
  premiumSnoozedAt,
  now
}: ResolveExportFollowUpParams): ExportFollowUp | null => {
  const isPremiumQuiet =
    premiumSnoozedAt !== null &&
    now - premiumSnoozedAt < PREMIUM_INVITATION_QUIET_PERIOD_MS

  if (!isPremium && !isPremiumQuiet) {
    return 'premium'
  }

  const canOfferInstall =
    isInstallable && isOnPhone && canShowInstallOfferHere && !wasInstallOffered

  return canOfferInstall ? 'install' : null
}

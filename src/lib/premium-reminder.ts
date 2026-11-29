import { PREMIUM_REMINDER_STORAGE_KEY } from '~/constants/plan'
import {
  readStorageTimestamp,
  writeStorageTimestamp
} from '~/lib/storage-timestamp'

export const snoozePremiumReminder = () => {
  writeStorageTimestamp(localStorage, PREMIUM_REMINDER_STORAGE_KEY)
}

export const readPremiumReminderSnoozedAt = () => {
  return readStorageTimestamp(localStorage, PREMIUM_REMINDER_STORAGE_KEY)
}

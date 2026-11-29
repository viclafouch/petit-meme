import type { Stripe } from 'stripe'
import { DAY, DAYS_PER_WEEK, MONTHS_IN_YEAR, SECOND } from '~/constants/time'
import { toUnixSeconds } from '~/helpers/date'

export const DAY_IN_SECONDS = DAY / SECOND

export const nowInSeconds = () => {
  return toUnixSeconds(new Date())
}

const addCalendarMonths = (date: Date, months: number) => {
  const target = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1)
  )
  const lastDayOfTargetMonth = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)
  ).getUTCDate()
  target.setUTCDate(Math.min(date.getUTCDate(), lastDayOfTargetMonth))
  target.setUTCHours(
    date.getUTCHours(),
    date.getUTCMinutes(),
    date.getUTCSeconds()
  )

  return target
}

export const addBillingInterval = (
  seconds: number,
  { interval, interval_count: count }: Stripe.Price.Recurring
) => {
  const start = new Date(seconds * SECOND)

  switch (interval) {
    case 'day': {
      return seconds + count * DAY_IN_SECONDS
    }

    case 'week': {
      return seconds + count * DAYS_PER_WEEK * DAY_IN_SECONDS
    }

    case 'month': {
      return toUnixSeconds(addCalendarMonths(start, count))
    }

    case 'year': {
      return toUnixSeconds(addCalendarMonths(start, count * MONTHS_IN_YEAR))
    }

    default: {
      throw new Error(`The Stripe emulator bills no ${interval} interval`)
    }
  }
}

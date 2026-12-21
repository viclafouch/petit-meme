import {
  DAY,
  DAYS_PER_WEEK,
  HOUR,
  MINUTE,
  ONE_YEAR_MS,
  SECOND,
  THIRTY_DAYS_MS
} from '~/constants/time'
import type { Locale } from '~/paraglide/runtime'

export type ChartGranularity = 'day' | 'week' | 'month'

const DEFAULT_FORMAT_OPTIONS: Intl.DateTimeFormatOptions = {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric'
}

export const DATE_WITH_TIME_OPTIONS: Intl.DateTimeFormatOptions = {
  ...DEFAULT_FORMAT_OPTIONS,
  hour: '2-digit',
  minute: '2-digit'
}

export const SITE_TIME_ZONE = 'Europe/Paris'

export function formatDate(
  date: Date,
  locale: Locale,
  options?: Intl.DateTimeFormatOptions
) {
  return new Intl.DateTimeFormat(locale, {
    timeZone: SITE_TIME_ZONE,
    ...(options ?? DEFAULT_FORMAT_OPTIONS)
  }).format(date)
}

const DAILY_GRANULARITY_MAX_DAYS = 30

const RELATIVE_TIME_THRESHOLDS = [
  { max: MINUTE, divisor: SECOND, unit: 'second' },
  { max: HOUR, divisor: MINUTE, unit: 'minute' },
  { max: DAY, divisor: HOUR, unit: 'hour' },
  { max: THIRTY_DAYS_MS, divisor: DAY, unit: 'day' },
  { max: ONE_YEAR_MS, divisor: THIRTY_DAYS_MS, unit: 'month' },
  { max: Number.POSITIVE_INFINITY, divisor: ONE_YEAR_MS, unit: 'year' }
] as const satisfies readonly {
  max: number
  divisor: number
  unit: Intl.RelativeTimeFormatUnit
}[]

export function formatRelativeTime(date: Date, locale: Locale, now: number) {
  const elapsed = Math.min(date.getTime() - now, 0)
  const absoluteElapsed = Math.abs(elapsed)

  const threshold = RELATIVE_TIME_THRESHOLDS.find((entry) => {
    return absoluteElapsed < entry.max
  })

  if (!threshold) {
    return formatDate(date, locale)
  }

  const value = Math.round(elapsed / threshold.divisor)

  return new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(
    value,
    threshold.unit
  )
}

const CLOCK_FORMAT_OPTIONS = {
  hourCycle: 'h23',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  second: 'numeric'
} as const satisfies Intl.DateTimeFormatOptions

const readLocalClockAsUtc = (time: number, timeZone: string) => {
  const parts = new Intl.DateTimeFormat('en', {
    ...CLOCK_FORMAT_OPTIONS,
    timeZone
  }).formatToParts(time)
  const read = (type: Intl.DateTimeFormatPartTypes) => {
    return Number(
      parts.find((part) => {
        return part.type === type
      })?.value
    )
  }

  return Date.UTC(
    read('year'),
    read('month') - 1,
    read('day'),
    read('hour'),
    read('minute'),
    read('second')
  )
}

const getUtcOffset = (time: number, timeZone: string) => {
  return (
    readLocalClockAsUtc(time, timeZone) - Math.floor(time / SECOND) * SECOND
  )
}

export const getDayStart = (date: Date, timeZone: string) => {
  const localClock = new Date(readLocalClockAsUtc(date.getTime(), timeZone))
  const localMidnight = truncateToUtcDay(localClock).getTime()
  const midnightWithCurrentOffset =
    localMidnight - getUtcOffset(date.getTime(), timeZone)

  return new Date(
    localMidnight - getUtcOffset(midnightWithCurrentOffset, timeZone)
  )
}

export function truncateToUtcDay(date: Date) {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
  )
}

export function truncateToUtcMonth(date: Date) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1))
}

export function getChartGranularity(days: number | null): ChartGranularity {
  if (days === null) {
    return 'month'
  }

  if (days <= DAILY_GRANULARITY_MAX_DAYS) {
    return 'day'
  }

  return 'week'
}

function formatUtcDateKey(year: number, month: number, day: number) {
  const mm = String(month).padStart(2, '0')
  const dd = String(day).padStart(2, '0')

  return `${year}-${mm}-${dd}T00:00:00.000Z`
}

export function truncateToGranularity(
  date: Date,
  granularity: ChartGranularity
) {
  const year = date.getUTCFullYear()
  const month = date.getUTCMonth()
  const day = date.getUTCDate()

  switch (granularity) {
    case 'day': {
      return formatUtcDateKey(year, month + 1, day)
    }

    case 'week': {
      const utcDate = new Date(Date.UTC(year, month, day))
      const dayOfWeek = utcDate.getUTCDay()
      const monday = new Date(
        utcDate.getTime() -
          ((dayOfWeek + DAYS_PER_WEEK - 1) % DAYS_PER_WEEK) * DAY
      )

      return formatUtcDateKey(
        monday.getUTCFullYear(),
        monday.getUTCMonth() + 1,
        monday.getUTCDate()
      )
    }

    case 'month': {
      return formatUtcDateKey(year, month + 1, 1)
    }

    default: {
      return formatUtcDateKey(year, month + 1, day)
    }
  }
}

type GenerateDateSeriesParams = {
  start: Date
  end: Date
  granularity: ChartGranularity
}

function advanceDate(timestamp: number, granularity: ChartGranularity) {
  const date = new Date(timestamp)

  switch (granularity) {
    case 'day': {
      return Date.UTC(
        date.getUTCFullYear(),
        date.getUTCMonth(),
        date.getUTCDate() + 1
      )
    }

    case 'week': {
      return Date.UTC(
        date.getUTCFullYear(),
        date.getUTCMonth(),
        date.getUTCDate() + DAYS_PER_WEEK
      )
    }

    case 'month': {
      return Date.UTC(
        date.getUTCFullYear(),
        date.getUTCMonth() + 1,
        date.getUTCDate()
      )
    }

    default: {
      return Date.UTC(
        date.getUTCFullYear(),
        date.getUTCMonth(),
        date.getUTCDate() + 1
      )
    }
  }
}

export function generateDateSeries({
  start,
  end,
  granularity
}: GenerateDateSeriesParams) {
  const series: string[] = []
  const endKey = truncateToGranularity(end, granularity)
  let currentMs = new Date(truncateToGranularity(start, granularity)).getTime()
  const endMs = new Date(endKey).getTime()

  while (currentMs <= endMs) {
    series.push(new Date(currentMs).toISOString())
    currentMs = advanceDate(currentMs, granularity)
  }

  return series
}

export const getCurrentYear = () => {
  return new Date().getFullYear()
}

export const toUnixSeconds = (date: Date) => {
  return Math.floor(date.getTime() / SECOND)
}

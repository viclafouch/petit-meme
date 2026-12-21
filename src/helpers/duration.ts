import { SECONDS_PER_MINUTE } from '~/constants/time'

type MinutesAndSeconds = {
  minutes: number
  seconds: number
}

const splitMinutesAndSeconds = (totalSeconds: number): MinutesAndSeconds => {
  return {
    minutes: Math.floor(totalSeconds / SECONDS_PER_MINUTE),
    seconds: Math.floor(totalSeconds % SECONDS_PER_MINUTE)
  }
}

const clockFormatterByLocale = new Map<string, Intl.DurationFormat>()

const getClockFormatter = (locale: string) => {
  const cached = clockFormatterByLocale.get(locale)

  if (cached) {
    return cached
  }

  const formatter = new Intl.DurationFormat(locale, {
    minutes: 'numeric',
    seconds: '2-digit'
  })
  clockFormatterByLocale.set(locale, formatter)

  return formatter
}

export const formatClockDuration = (totalSeconds: number, locale: string) => {
  const duration = splitMinutesAndSeconds(totalSeconds)

  if ('DurationFormat' in Intl) {
    return getClockFormatter(locale).format(duration)
  }

  return `${duration.minutes}:${String(duration.seconds).padStart(2, '0')}`
}

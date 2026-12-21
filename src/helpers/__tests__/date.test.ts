import { describe, expect, it } from 'vitest'
import { SECOND } from '~/constants/time'
import { formatRelativeTime, getDayStart } from '~/helpers/date'

const NOW = new Date('2026-11-16T12:00:00.000Z').getTime()
const ONE_SECOND_AHEAD = new Date(NOW + SECOND)
const THREE_SECONDS_AGO = new Date(NOW - SECOND - SECOND - SECOND)

describe('formatRelativeTime', () => {
  it('should read a date a second ahead of the clock as now', () => {
    expect(formatRelativeTime(ONE_SECOND_AHEAD, 'fr', NOW)).toBe('maintenant')
  })

  it('should read a past date relative to now', () => {
    expect(formatRelativeTime(THREE_SECONDS_AGO, 'en', NOW)).toBe(
      '3 seconds ago'
    )
  })
})

describe('getDayStart', () => {
  it.each([
    {
      name: 'Paris, in winter',
      timeZone: 'Europe/Paris',
      now: '2026-12-21T15:00:00.000Z',
      dayStart: '2026-12-20T23:00:00.000Z'
    },
    {
      name: 'Paris, in summer',
      timeZone: 'Europe/Paris',
      now: '2026-07-14T15:00:00.000Z',
      dayStart: '2026-07-13T22:00:00.000Z'
    },
    {
      name: 'Paris, one second before midnight',
      timeZone: 'Europe/Paris',
      now: '2026-12-21T22:59:59.000Z',
      dayStart: '2026-12-20T23:00:00.000Z'
    },
    {
      name: 'Paris, at midnight',
      timeZone: 'Europe/Paris',
      now: '2026-12-21T23:00:00.000Z',
      dayStart: '2026-12-21T23:00:00.000Z'
    },
    {
      name: 'Montreal, still on the day before Paris',
      timeZone: 'America/Toronto',
      now: '2026-12-21T23:00:00.000Z',
      dayStart: '2026-12-21T05:00:00.000Z'
    },
    {
      name: 'Mumbai, half an hour off the full hours',
      timeZone: 'Asia/Kolkata',
      now: '2026-12-21T23:00:00.000Z',
      dayStart: '2026-12-21T18:30:00.000Z'
    },
    {
      name: 'Paris, the evening the clocks went forward',
      timeZone: 'Europe/Paris',
      now: '2027-03-28T20:00:00.000Z',
      dayStart: '2027-03-27T23:00:00.000Z'
    },
    {
      name: 'Paris, the evening the clocks went back',
      timeZone: 'Europe/Paris',
      now: '2026-10-25T20:00:00.000Z',
      dayStart: '2026-10-24T22:00:00.000Z'
    },
    {
      name: 'Cairo, where the clocks go forward at midnight',
      timeZone: 'Africa/Cairo',
      now: '2026-04-24T12:00:00.000Z',
      dayStart: '2026-04-23T22:00:00.000Z'
    }
  ])('should start the day at local midnight in $name', (example) => {
    expect(
      getDayStart(new Date(example.now), example.timeZone).toISOString()
    ).toBe(example.dayStart)
  })
})

import { DAY, DAYS_PER_WEEK, SECOND, THIRTY_DAYS_MS } from '~/constants/time'
import { db } from '~/db/client.server'
import type { MemeExportFormat } from '~/db/enums'
import type { NewRow } from '~/db/types'
import { truncateToUtcDay } from '~/helpers/date'
import type { SeededPerson } from './people'
import {
  randomChance,
  randomHex,
  randomInteger,
  randomPick,
  randomSample
} from './random'

const WINDOW_DAYS = THIRTY_DAYS_MS / DAY
const WINDOW_SHARE_OF_LIFETIME = 0.3
const DAILY_SPREAD_MIN = 0.4
const DAILY_SPREAD_RANGE = 1.2
const HOT_MEME_COUNT = 8
const HOT_MULTIPLIER = 3
const SIGNED_IN_SHARE = 0.12
const PREMIUM_SOUND_SHARE = 0.3
const MIN_WATCH_MS = 1500
const VIEWER_KEY_BYTES = 32
const LAST_IP_OCTET = 254

const COUNTRIES = ['FR', 'FR', 'FR', 'FR', 'FR', 'BE', 'CH', 'CA', 'US', 'GB']

const USER_AGENTS = [
  'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1',
  'Mozilla/5.0 (Linux; Android 16; Pixel 10) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Mobile Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36 Edg/142.0.0.0',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15'
]

const DOCUMENTATION_IP_PREFIXES = ['192.0.2', '198.51.100', '203.0.113']

const EXPORT_ACTIONS = [
  { action: 'download', type: 'DOWNLOAD', counter: 'downloadCount' },
  { action: 'share', type: 'SHARE', counter: 'shareCount' }
] as const

export const findPublishedMemes = () => {
  return db.orm.public.Meme.where({ status: 'PUBLISHED' })
    .select(
      'id',
      'title',
      'tweetUrl',
      'viewCount',
      'downloadCount',
      'shareCount',
      'publishedAt'
    )
    .include('video')
    .all()
    .toArray()
}

export type ActivityMeme = Awaited<
  ReturnType<typeof findPublishedMemes>
>[number]

type WindowDay = {
  day: Date
  isHot: boolean
}

type Traffic = {
  views: NewRow<'MemeViewDaily'>[]
  actions: NewRow<'MemeActionDaily'>[]
  events: NewRow<'ActivityEvent'>[]
}

type TrafficContext = {
  traffic: Traffic
  visitors: SeededPerson[]
  premiumIds: Set<string>
}

type MemeDay = {
  meme: ActivityMeme
  day: Date
  boost: number
}

const buildDailyCount = (lifetime: number, boost: number) => {
  const perDay = (lifetime * WINDOW_SHARE_OF_LIFETIME * boost) / WINDOW_DAYS

  return Math.round(
    perDay * (DAILY_SPREAD_MIN + Math.random() * DAILY_SPREAD_RANGE)
  )
}

const listWindowDays = (): WindowDay[] => {
  const today = truncateToUtcDay(new Date()).getTime()

  return Array.from({ length: WINDOW_DAYS }, (_, index) => {
    return { day: new Date(today - index * DAY), isHot: index < DAYS_PER_WEEK }
  })
}

const buildVisit = (day: Date, visitors: SeededPerson[]) => {
  const visitor = randomChance(SIGNED_IN_SHARE)
    ? randomPick(visitors)
    : undefined

  return {
    createdAt: new Date(
      Math.min(Date.now(), day.getTime() + randomInteger(0, DAY - SECOND))
    ),
    ipAddress: `${randomPick(DOCUMENTATION_IP_PREFIXES)}.${randomInteger(1, LAST_IP_OCTET)}`,
    country: randomPick(COUNTRIES),
    userAgent: randomPick(USER_AGENTS),
    userId: visitor?.id
  }
}

const addViews = (
  { traffic, visitors }: TrafficContext,
  { meme, day, boost }: MemeDay
) => {
  const maxWatchMs = Math.max(MIN_WATCH_MS, meme.video.duration * SECOND * 2)
  const viewTotal = buildDailyCount(meme.viewCount, boost)

  for (let index = 0; index < viewTotal; index += 1) {
    const viewerKey = randomHex(VIEWER_KEY_BYTES)

    traffic.views.push({
      memeId: meme.id,
      viewerKey,
      day,
      watchMs: randomInteger(MIN_WATCH_MS, maxWatchMs)
    })
    traffic.events.push({
      type: 'VIEW',
      memeId: meme.id,
      dedupKey: `${meme.id}:${viewerKey}`,
      ...buildVisit(day, visitors)
    })
  }
}

const addExports = (
  { traffic, visitors, premiumIds }: TrafficContext,
  { meme, day, boost }: MemeDay
) => {
  for (const { action, type, counter } of EXPORT_ACTIONS) {
    const count = buildDailyCount(meme[counter], boost)

    if (count > 0) {
      traffic.actions.push({ memeId: meme.id, day, action, count })
    }

    for (let index = 0; index < count; index += 1) {
      const visit = buildVisit(day, visitors)
      const isSound =
        visit.userId !== undefined &&
        premiumIds.has(visit.userId) &&
        randomChance(PREMIUM_SOUND_SHARE)
      const format: MemeExportFormat = isSound ? 'mp3' : 'mp4'

      traffic.events.push({ type, memeId: meme.id, format, ...visit })
    }
  }
}

export const buildTraffic = (people: SeededPerson[], memes: ActivityMeme[]) => {
  const context: TrafficContext = {
    traffic: { views: [], actions: [], events: [] },
    visitors: people.filter(({ isAdmin }) => {
      return !isAdmin
    }),
    premiumIds: new Set(
      people
        .filter(({ isPremium, isAdmin }) => {
          return isPremium && !isAdmin
        })
        .map(({ id }) => {
          return id
        })
    )
  }
  const hotIds = new Set(
    randomSample(memes, HOT_MEME_COUNT).map(({ id }) => {
      return id
    })
  )

  for (const meme of memes) {
    const publishedDay = truncateToUtcDay(meme.publishedAt ?? new Date(0))
    const activeDays = listWindowDays().filter(({ day }) => {
      return day >= publishedDay
    })

    for (const { day, isHot } of activeDays) {
      const boost = isHot && hotIds.has(meme.id) ? HOT_MULTIPLIER : 1
      const memeDay = { meme, day, boost }
      addViews(context, memeDay)
      addExports(context, memeDay)
    }
  }

  return context.traffic
}

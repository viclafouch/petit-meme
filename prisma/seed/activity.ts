import { prismaClient } from '~/db/client.server'
import type { Prisma } from '~/db/generated/prisma/client'
import type { MemeProposalStatus } from '~/db/generated/prisma/enums'
import type { SeededPerson } from './people'
import {
  randomChance,
  randomDateBetween,
  randomInteger,
  randomPick,
  randomSample
} from './random'
import {
  ACTIVITY_MEME_SELECT,
  type ActivityMeme,
  buildTraffic
} from './traffic'

const INSERT_CHUNK_SIZE = 1000
const MAX_BOOKMARKS_PER_PERSON = 8
const STUDIO_USER_SHARE = 0.4
const MAX_GENERATIONS_PER_PERSON = 4
const AI_SEARCH_USER_SHARE = 0.3
const MAX_AI_SEARCHES_PER_PERSON = 3
const MAX_AI_SEARCH_RESULTS = 6

const AI_SEARCH_PROMPTS = [
  { prompt: 'quelqu’un qui pleure de rire', keywords: ['rire', 'pleurer'] },
  { prompt: 'un mec énervé au travail', keywords: ['énervé', 'travail'] },
  { prompt: 'réaction gênante à la télé', keywords: ['gênant', 'télé'] },
  { prompt: 'someone saying no', keywords: ['no', 'refuse'] },
  { prompt: 'un politicien qui dit non', keywords: ['politique', 'non'] },
  { prompt: 'célébrer une victoire', keywords: ['célébrer', 'victoire'] }
]

const PROPOSAL_STATUSES = [
  'APPROVED',
  'APPROVED',
  'REJECTED',
  'PENDING'
] as const satisfies readonly MemeProposalStatus[]

const insertInChunks = async <TRow>(
  rows: TRow[],
  insert: (chunk: TRow[]) => Promise<Prisma.BatchPayload>
) => {
  for (let start = 0; start < rows.length; start += INSERT_CHUNK_SIZE) {
    // oxlint-disable-next-line no-await-in-loop -- chunks land one after the other
    await insert(rows.slice(start, start + INSERT_CHUNK_SIZE))
  }
}

type PersonActivity = {
  events: Prisma.ActivityEventCreateManyInput[]
  bookmarks: Prisma.BookmarkCreateManyInput[]
  generations: Prisma.StudioGenerationCreateManyInput[]
  aiSearches: Prisma.AiSearchLogCreateManyInput[]
}

const addPersonActivity = (
  activity: PersonActivity,
  person: SeededPerson,
  memes: ActivityMeme[]
) => {
  const now = new Date()
  const userId = person.id

  for (const meme of randomSample(
    memes,
    randomInteger(0, MAX_BOOKMARKS_PER_PERSON)
  )) {
    const createdAt = randomDateBetween(person.createdAt, now)
    activity.bookmarks.push({ userId, memeId: meme.id, createdAt })
    activity.events.push({
      type: 'BOOKMARK_ADDED',
      userId,
      memeId: meme.id,
      createdAt
    })
  }

  const generationCount = randomChance(STUDIO_USER_SHARE)
    ? randomInteger(1, MAX_GENERATIONS_PER_PERSON)
    : 0

  for (let index = 0; index < generationCount; index += 1) {
    const memeId = randomPick(memes).id
    const createdAt = randomDateBetween(person.createdAt, now)
    activity.generations.push({ userId, memeId, createdAt })
    activity.events.push({ type: 'GENERATION', userId, memeId, createdAt })
  }

  const searchCount = randomChance(AI_SEARCH_USER_SHARE)
    ? randomInteger(1, MAX_AI_SEARCHES_PER_PERSON)
    : 0

  for (let index = 0; index < searchCount; index += 1) {
    const { prompt, keywords } = randomPick(AI_SEARCH_PROMPTS)
    const memeIds = randomSample(
      memes,
      randomInteger(0, MAX_AI_SEARCH_RESULTS)
    ).map(({ id }) => {
      return id
    })
    const createdAt = randomDateBetween(person.createdAt, now)
    activity.aiSearches.push({
      userId,
      prompt,
      keywords,
      memeIds,
      locale: person.locale,
      resultCount: memeIds.length,
      createdAt
    })
    activity.events.push({ type: 'AI_SEARCH', userId, createdAt })
  }
}

const buildPeopleActivity = async (
  people: SeededPerson[],
  memes: ActivityMeme[]
) => {
  const activity: PersonActivity = {
    events: [],
    bookmarks: [],
    generations: [],
    aiSearches: []
  }

  for (const person of people) {
    activity.events.push({
      type: 'SIGNUP',
      userId: person.id,
      createdAt: person.createdAt
    })

    if (!person.isAdmin) {
      addPersonActivity(activity, person, memes)
    }
  }

  const subscriptions = await prismaClient.subscription.findMany({
    select: {
      referenceId: true,
      plan: true,
      billingInterval: true,
      periodStart: true
    }
  })

  for (const {
    referenceId,
    plan,
    billingInterval,
    periodStart
  } of subscriptions) {
    activity.events.push({
      type: 'SUBSCRIPTION',
      userId: referenceId,
      metadata: { plan, billingInterval },
      createdAt: periodStart ?? new Date()
    })
  }

  return activity
}

const createProposals = async (
  people: SeededPerson[],
  memes: ActivityMeme[]
) => {
  const proposers = people.filter(({ isAdmin }) => {
    return !isAdmin
  })
  const tweetedMemes = memes.filter(({ tweetUrl }) => {
    return tweetUrl !== null
  })

  for (const [index, status] of PROPOSAL_STATUSES.entries()) {
    const meme = tweetedMemes[index]

    if (!meme?.tweetUrl) {
      continue
    }

    // oxlint-disable-next-line no-await-in-loop -- proposals land one after the other
    await prismaClient.memeProposal.create({
      data: {
        userId: randomPick(proposers).id,
        title: meme.title,
        url: meme.tweetUrl,
        urlType: 'TWEET',
        contentLocale: 'FR',
        status,
        memeId: status === 'APPROVED' ? meme.id : null
      }
    })
  }
}

const recordArchivesInAuditLog = async (adminId: string) => {
  const archivedMemes = await prismaClient.meme.findMany({
    where: { status: 'ARCHIVED' },
    select: { id: true, title: true }
  })

  await prismaClient.adminAuditLog.createMany({
    data: archivedMemes.map(({ id, title }) => {
      return {
        action: 'status_change',
        actingAdminId: adminId,
        targetId: id,
        targetType: 'meme',
        metadata: { title, from: 'PUBLISHED', to: 'ARCHIVED' }
      }
    })
  })
}

export const createActivity = async (people: SeededPerson[]) => {
  const memes = await prismaClient.meme.findMany({
    where: { status: 'PUBLISHED' },
    select: ACTIVITY_MEME_SELECT
  })
  const traffic = buildTraffic(people, memes)
  const activity = await buildPeopleActivity(people, memes)
  const events = [...traffic.events, ...activity.events]

  await insertInChunks(traffic.views, (data) => {
    return prismaClient.memeViewDaily.createMany({ data })
  })
  await insertInChunks(traffic.actions, (data) => {
    return prismaClient.memeActionDaily.createMany({ data })
  })
  await insertInChunks(events, (data) => {
    return prismaClient.activityEvent.createMany({ data })
  })
  await prismaClient.bookmark.createMany({ data: activity.bookmarks })
  await prismaClient.studioGeneration.createMany({
    data: activity.generations
  })
  await prismaClient.aiSearchLog.createMany({ data: activity.aiSearches })

  for (const person of people) {
    // oxlint-disable-next-line no-await-in-loop -- updates land one after the other
    await prismaClient.user.update({
      where: { id: person.id },
      data: {
        generationCount: activity.generations.filter(({ userId }) => {
          return userId === person.id
        }).length
      }
    })
  }

  await createProposals(people, memes)

  const admin = people.find(({ isAdmin }) => {
    return isAdmin
  })

  if (admin) {
    await recordArchivesInAuditLog(admin.id)
  }

  return { views: traffic.views.length, events: events.length }
}

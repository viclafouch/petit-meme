import { waitUntil } from '@vercel/functions'
import { PLAYABLE_BUNNY_STATUSES } from '~/constants/bunny'
import { DEFAULT_MEME_TITLE, MEME_BUNNY_ID_SELECT } from '~/constants/meme'
import {
  MEME_FILL_MAX_ATTEMPTS,
  MEME_FILL_MAX_DURATION_MS
} from '~/constants/meme-fill'
import { prismaClient } from '~/db/client.server'
import { Prisma } from '~/db/generated/prisma/client'
import { MemeFillStatus, MemeStatus } from '~/db/generated/prisma/enums'
import { toErrorText } from '~/helpers/error'
import { matchIsFillInFlight } from '~/helpers/meme-fill'
import { withTimeout } from '~/helpers/promise'
import { aiLogger } from '~/lib/logger'
import { captureWithFeature } from '~/lib/sentry'
import {
  fetchMemeVideo,
  MEME_DRAFT_LOCALE,
  writeMemeDraft
} from '~/server/admin/ai-assist/meme-draft.server'
import {
  DRAFT_CATEGORY_SELECT,
  keepNewDraftKeywords,
  storeSuggestion,
  translateDraft,
  writeFilledDraft
} from '~/server/admin/ai-assist/meme-fill-record.server'
import { syncMemeToAllIndices } from '~/server/meme/meme-index-sync.server'
import { safeAlgoliaOp } from '~/server/platforms/algolia.server'

const FILL_RUN_TIMEOUT_MS = 740_000
const FILL_VIDEO_TIMEOUT_MS = 540_000

export const READY_MEME_DRAFT_WHERE = {
  status: MemeStatus.PENDING,
  fillStatus: MemeFillStatus.FILLED
} as const satisfies Prisma.MemeWhereInput

const UNFILLED_DRAFT_WHERE = {
  status: MemeStatus.PENDING,
  title: DEFAULT_MEME_TITLE
} as const satisfies Prisma.MemeWhereInput

const buildStaleRunWhere = (checkedAt: Date) => {
  return {
    fillStatus: MemeFillStatus.RUNNING,
    updatedAt: {
      lt: new Date(checkedAt.getTime() - MEME_FILL_MAX_DURATION_MS)
    }
  } satisfies Prisma.MemeWhereInput
}

type MatchIsFillStalledParams = {
  status: MemeFillStatus
  updatedAt: Date
  checkedAt: Date
}

export const matchIsFillStalled = ({
  status,
  updatedAt,
  checkedAt
}: MatchIsFillStalledParams) => {
  return (
    matchIsFillInFlight(status) &&
    checkedAt.getTime() - updatedAt.getTime() > MEME_FILL_MAX_DURATION_MS
  )
}

const claimMemeFill = async (
  memeId: string,
  claimableFillStatus: Prisma.MemeWhereInput['fillStatus'],
  scope: Prisma.MemeWhereInput = {}
) => {
  const claimedAt = new Date()
  const { count } = await prismaClient.meme.updateMany({
    where: {
      id: memeId,
      ...scope,
      OR: [{ fillStatus: claimableFillStatus }, buildStaleRunWhere(claimedAt)]
    },
    data: {
      fillStatus: MemeFillStatus.RUNNING,
      fillAttempts: { increment: 1 },
      fillSuggestion: Prisma.DbNull,
      updatedAt: claimedAt
    }
  })

  return count === 1 ? claimedAt : null
}

const releaseMemeDraft = async (memeId: string, fillStatus: MemeFillStatus) => {
  await prismaClient.meme.updateMany({
    where: { id: memeId, fillStatus: MemeFillStatus.RUNNING },
    data: { fillStatus }
  })
}

type ClaimedFill = {
  memeId: string
  claimedAt: Date
  customPrompt: string
}

const runClaimedFill = async ({
  memeId,
  claimedAt,
  customPrompt
}: ClaimedFill) => {
  const meme = await prismaClient.meme.findUnique({
    where: { id: memeId },
    select: MEME_BUNNY_ID_SELECT
  })

  if (!meme) {
    aiLogger.info({ memeId }, 'Meme draft fill ended: the Meme is gone')

    return
  }

  const video = await fetchMemeVideo(meme.video.bunnyId)

  if (!video) {
    throw new Error(`Bunny has no original for the finished video of ${memeId}`)
  }

  const categories = await prismaClient.category.findMany({
    select: DRAFT_CATEGORY_SELECT
  })
  const draft = await writeMemeDraft({
    video,
    customPrompt,
    targetLocale: MEME_DRAFT_LOCALE,
    categories,
    timeoutMs: FILL_VIDEO_TIMEOUT_MS
  })
  const chosenCategories = categories.filter(({ slug }) => {
    return draft.categorySlugs.includes(slug)
  })
  const translations = keepNewDraftKeywords({
    translations: await translateDraft(draft),
    chosenCategories
  })
  const categoryIds = chosenCategories.map(({ id }) => {
    return id
  })

  const filledMeme = await writeFilledDraft({
    memeId,
    claimedAt,
    draft,
    translations,
    categoryIds
  })

  if (!filledMeme) {
    const isSuggested = await storeSuggestion({ memeId, draft, translations })

    aiLogger.info(
      { memeId },
      isSuggested
        ? 'Meme fill kept as a suggestion: the Creator changed the Meme'
        : 'Meme fill ended: the Meme is gone'
    )

    return
  }

  await safeAlgoliaOp(syncMemeToAllIndices(filledMeme))

  aiLogger.info({ memeId }, 'Meme draft filled')
}

const releaseAfterFailure = async (memeId: string) => {
  try {
    await releaseMemeDraft(memeId, MemeFillStatus.FAILED)
  } catch (error) {
    aiLogger.error({ error, memeId }, 'Failed to release the Meme draft')
  }
}

const runClaimedFillWithinLimit = async (
  claimedFill: ClaimedFill,
  timeoutMs = FILL_RUN_TIMEOUT_MS
) => {
  await withTimeout(
    () => {
      return runClaimedFill(claimedFill)
    },
    timeoutMs,
    `Meme draft fill ran out of time: ${claimedFill.memeId}`
  )
}

const settleFill = async (memeId: string, run: () => Promise<void>) => {
  try {
    await run()

    return null
  } catch (error) {
    aiLogger.error({ error, memeId }, 'Meme draft fill gave up')
    captureWithFeature(error, 'meme-draft-fill')
    await releaseAfterFailure(memeId)

    return toErrorText(error)
  }
}

export const fillMemeDraft = async (memeId: string) => {
  await settleFill(memeId, async () => {
    const claimedAt = await claimMemeFill(memeId, MemeFillStatus.WAITING)

    if (claimedAt) {
      await runClaimedFillWithinLimit({ memeId, claimedAt, customPrompt: '' })
    }
  })
}

export const buildNightQueueWhere = (checkedAt: Date) => {
  return {
    ...UNFILLED_DRAFT_WHERE,
    fillAttempts: { lt: MEME_FILL_MAX_ATTEMPTS },
    OR: [
      {
        fillStatus: MemeFillStatus.WAITING,
        video: { bunnyStatus: { in: [...PLAYABLE_BUNNY_STATUSES] } }
      },
      { fillStatus: MemeFillStatus.FAILED },
      buildStaleRunWhere(checkedAt)
    ]
  } satisfies Prisma.MemeWhereInput
}

export const findUnfilledMemeDrafts = (checkedAt: Date) => {
  return prismaClient.meme.findMany({
    where: {
      OR: [
        buildNightQueueWhere(checkedAt),
        {
          ...UNFILLED_DRAFT_WHERE,
          ...buildStaleRunWhere(checkedAt),
          fillAttempts: { gte: MEME_FILL_MAX_ATTEMPTS }
        }
      ]
    },
    select: { id: true, fillStatus: true, fillAttempts: true },
    orderBy: { createdAt: 'asc' }
  })
}

export type UnfilledMemeDraft = Awaited<
  ReturnType<typeof findUnfilledMemeDrafts>
>[number]

export type MemeFillFailure = {
  memeId: string
  attempts: number
  reason: string
}

const abandonStaleMemeFill = async (memeId: string) => {
  await prismaClient.meme.updateMany({
    where: {
      id: memeId,
      ...buildStaleRunWhere(new Date())
    },
    data: { fillStatus: MemeFillStatus.FAILED }
  })
}

const retryMemeFill = async (memeId: string, timeoutMs: number) => {
  return settleFill(memeId, async () => {
    const claimedAt = await claimMemeFill(
      memeId,
      { in: [MemeFillStatus.WAITING, MemeFillStatus.FAILED] },
      { ...UNFILLED_DRAFT_WHERE, fillAttempts: { lt: MEME_FILL_MAX_ATTEMPTS } }
    )

    if (claimedAt) {
      await runClaimedFillWithinLimit(
        { memeId, claimedAt, customPrompt: '' },
        Math.min(FILL_RUN_TIMEOUT_MS, timeoutMs)
      )
    }
  })
}

type RetryUnfilledMemeDraftParams = {
  draft: UnfilledMemeDraft
  timeoutMs: number
}

export const retryUnfilledMemeDraft = async ({
  draft,
  timeoutMs
}: RetryUnfilledMemeDraftParams): Promise<MemeFillFailure | null> => {
  if (draft.fillStatus === MemeFillStatus.RUNNING) {
    const stopError = new Error(`Meme draft fill stopped mid-run: ${draft.id}`)
    captureWithFeature(stopError, 'meme-draft-fill')

    if (draft.fillAttempts >= MEME_FILL_MAX_ATTEMPTS) {
      await abandonStaleMemeFill(draft.id)

      return {
        memeId: draft.id,
        attempts: draft.fillAttempts,
        reason: stopError.message
      }
    }
  }

  const reason = await retryMemeFill(draft.id, timeoutMs)

  return reason === null
    ? null
    : { memeId: draft.id, attempts: draft.fillAttempts + 1, reason }
}

type StartMemeFillParams = {
  memeId: string
  customPrompt: string
}

export const startMemeFill = async ({
  memeId,
  customPrompt
}: StartMemeFillParams) => {
  const claimedAt = await claimMemeFill(memeId, {
    not: MemeFillStatus.RUNNING
  })

  if (!claimedAt) {
    return false
  }

  waitUntil(
    settleFill(memeId, () => {
      return runClaimedFillWithinLimit({ memeId, claimedAt, customPrompt })
    })
  )

  return true
}

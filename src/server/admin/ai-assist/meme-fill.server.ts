import type { ResultType } from '@prisma/orm-postgres/components/runtime'
import { and, or } from '@prisma/orm-postgres/orm-client'
import { waitUntil } from '@vercel/functions'
import { PLAYABLE_BUNNY_STATUSES } from '~/constants/bunny'
import { DEFAULT_MEME_TITLE } from '~/constants/meme'
import {
  MEME_FILL_MAX_ATTEMPTS,
  MEME_FILL_MAX_DURATION_MS
} from '~/constants/meme-fill'
import { db } from '~/db/client.server'
import { MemeFillStatus, MemeStatus } from '~/db/enums'
import type { Filter, FilterFields, Meme } from '~/db/types'
import { toErrorText } from '~/helpers/error'
import {
  CONTENT_LOCALE_TO_LOCALE,
  REQUIRED_TRANSLATION_LOCALES,
  resolveCategoryTranslation
} from '~/helpers/i18n-content'
import { keepNewKeywords } from '~/helpers/keywords'
import { matchIsFillInFlight } from '~/helpers/meme-fill'
import { withTimeout } from '~/helpers/promise'
import { aiLogger } from '~/lib/logger'
import { captureWithFeature } from '~/lib/sentry'
import { type Locale, locales } from '~/paraglide/runtime'
import {
  fetchMemeVideo,
  MEME_DRAFT_LOCALE,
  type MemeDraft,
  type MemeDraftTranslation,
  translateMemeDraft,
  writeMemeDraft
} from '~/server/admin/ai-assist/meme-draft.server'
import { syncMemeToAllIndices } from '~/server/meme/meme-index.server'
import { toMemeRecordRow, withRecord } from '~/server/meme/meme-rows.server'
import { safeAlgoliaOp } from '~/server/platforms/algolia.server'

const FILL_RUN_TIMEOUT_MS = 740_000
const FILL_VIDEO_TIMEOUT_MS = 540_000
const FILL_TRANSLATION_TIMEOUT_MS = 120_000

type DraftTranslations = Partial<Record<Locale, MemeDraftTranslation>>

const translateDraft = async (draft: MemeDraft) => {
  const requiredLocales = REQUIRED_TRANSLATION_LOCALES[draft.contentLocale]
  const targetLocales = requiredLocales.filter((locale) => {
    return locale !== MEME_DRAFT_LOCALE
  })
  const translations: DraftTranslations = { [MEME_DRAFT_LOCALE]: draft }

  if (targetLocales.length === 0) {
    return translations
  }

  const translated = await translateMemeDraft({
    sourceLocale: MEME_DRAFT_LOCALE,
    targetLocales,
    title: draft.title,
    description: draft.description,
    keywords: draft.keywords,
    timeoutMs: FILL_TRANSLATION_TIMEOUT_MS
  })

  return { ...translations, ...translated }
}

const buildDraftCategories = () => {
  return db.orm.public.Category.select(
    'id',
    'slug',
    'title',
    'keywords'
  ).include('translations', (translations) => {
    return translations.select('locale', 'title', 'keywords')
  })
}

type DraftCategory = ResultType<ReturnType<typeof buildDraftCategories>>

type KeepNewDraftKeywordsParams = {
  translations: DraftTranslations
  chosenCategories: DraftCategory[]
}

const keepNewDraftKeywords = ({
  translations,
  chosenCategories
}: KeepNewDraftKeywordsParams): DraftTranslations => {
  return Object.fromEntries(
    locales.flatMap((locale) => {
      const translation = translations[locale]

      if (!translation) {
        return []
      }

      const categoryTexts = chosenCategories.flatMap((category) => {
        const { title, keywords } = resolveCategoryTranslation({
          translations: category.translations,
          requestedLocale: locale,
          fallback: category
        })

        return [title, ...keywords]
      })
      const keywords = keepNewKeywords({
        keywords: translation.keywords,
        knownTexts: [
          translation.title,
          translation.description,
          ...categoryTexts
        ]
      })

      return [[locale, { ...translation, keywords }]]
    })
  )
}

const resolveTranslation = (
  translations: DraftTranslations,
  locale: Locale
) => {
  const translation = translations[locale]

  if (!translation) {
    throw new Error(`Missing the ${locale} record of the draft`)
  }

  return {
    title: translation.title,
    description: translation.description,
    keywords: translation.keywords
  }
}

type WriteFilledDraftParams = {
  memeId: string
  claimedAt: Date
  draft: MemeDraft
  translations: DraftTranslations
  categoryIds: string[]
}

const writeFilledDraft = async ({
  memeId,
  claimedAt,
  draft,
  translations,
  categoryIds
}: WriteFilledDraftParams) => {
  const requiredLocales = REQUIRED_TRANSLATION_LOCALES[draft.contentLocale]
  const source = resolveTranslation(
    translations,
    CONTENT_LOCALE_TO_LOCALE[draft.contentLocale]
  )
  const records = requiredLocales.map((locale) => {
    return { locale, ...resolveTranslation(translations, locale) }
  })

  return db.transaction(async (transaction) => {
    const {
      Meme: memes,
      MemeCategory,
      MemeTranslation
    } = transaction.orm.public
    const writtenCount = await memes
      .where({
        id: memeId,
        status: MemeStatus.PENDING,
        title: DEFAULT_MEME_TITLE,
        fillStatus: MemeFillStatus.RUNNING,
        updatedAt: claimedAt
      })
      .updateAndCount({
        ...source,
        contentLocale: draft.contentLocale,
        fillStatus: MemeFillStatus.FILLED,
        fillDoubt: draft.doubt
      })

    if (writtenCount === 0) {
      return null
    }

    await MemeTranslation.where({ memeId })
      .where((translation) => {
        return translation.locale.notIn(requiredLocales)
      })
      .deleteAndCount()

    for (const { locale, ...record } of records) {
      // oxlint-disable-next-line no-await-in-loop -- writes in one transaction run one after the other
      await MemeTranslation.upsert({
        create: { memeId, locale, ...record },
        update: record,
        conflictOn: ['memeId', 'locale']
      })
    }

    await MemeCategory.createAndCount(
      categoryIds.map((categoryId) => {
        return { memeId, categoryId }
      }),
      { onConflict: 'skip' }
    )

    return toMemeRecordRow(
      await memes.with(withRecord).where({ id: memeId }).firstOrThrow()
    )
  })
}

type StoreSuggestionParams = {
  memeId: string
  draft: MemeDraft
  translations: DraftTranslations
}

const storeSuggestion = async ({
  memeId,
  draft,
  translations
}: StoreSuggestionParams) => {
  const fillSuggestion = Object.fromEntries(
    REQUIRED_TRANSLATION_LOCALES[draft.contentLocale].map((locale) => {
      return [locale, resolveTranslation(translations, locale)]
    })
  )
  const storedCount = await db.orm.public.Meme.where({
    id: memeId,
    fillStatus: MemeFillStatus.RUNNING
  }).updateAndCount({
    fillStatus: MemeFillStatus.FILLED,
    fillDoubt: draft.doubt,
    fillSuggestion
  })

  return storedCount === 1
}

export const READY_MEME_DRAFT = {
  status: MemeStatus.PENDING,
  fillStatus: MemeFillStatus.FILLED
} as const satisfies Partial<Meme>

const unfilledDraftFilter = (meme: FilterFields<'Meme'>) => {
  return and(
    meme.status.eq(MemeStatus.PENDING),
    meme.title.eq(DEFAULT_MEME_TITLE)
  )
}

const buildStaleRunFilter = (checkedAt: Date): Filter<'Meme'> => {
  return (meme) => {
    return and(
      meme.fillStatus.eq(MemeFillStatus.RUNNING),
      meme.updatedAt.lt(
        new Date(checkedAt.getTime() - MEME_FILL_MAX_DURATION_MS)
      )
    )
  }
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
  claimableFilter: Filter<'Meme'>,
  scopeFilter?: Filter<'Meme'>
) => {
  const claimedAt = new Date()
  const claimedCount = await db.orm.public.Meme.where({ id: memeId })
    .where((meme) => {
      return or(claimableFilter(meme), buildStaleRunFilter(claimedAt)(meme))
    })
    .with((memes) => {
      return scopeFilter && memes.where(scopeFilter)
    })
    .updateAndCount((meme, { fns }) => {
      return {
        fillStatus: MemeFillStatus.RUNNING,
        fillAttempts: fns.add(meme.fillAttempts, 1),
        fillSuggestion: null,
        updatedAt: claimedAt
      }
    })

  return claimedCount === 1 ? claimedAt : null
}

const releaseMemeDraft = async (memeId: string, fillStatus: MemeFillStatus) => {
  await db.orm.public.Meme.where({
    id: memeId,
    fillStatus: MemeFillStatus.RUNNING
  }).updateAndCount({ fillStatus })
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
  const meme = await db.orm.public.Meme.whereUnique({ id: memeId })
    .select('id')
    .include('video')
    .first()

  if (!meme) {
    aiLogger.info({ memeId }, 'Meme draft fill ended: the Meme is gone')

    return
  }

  const video = await fetchMemeVideo(meme.video.bunnyId)

  if (!video) {
    throw new Error(`Bunny has no original for the finished video of ${memeId}`)
  }

  const categories = await buildDraftCategories().all()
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
    const claimedAt = await claimMemeFill(memeId, (meme) => {
      return meme.fillStatus.eq(MemeFillStatus.WAITING)
    })

    if (claimedAt) {
      await runClaimedFillWithinLimit({ memeId, claimedAt, customPrompt: '' })
    }
  })
}

const retryableDraftFilter = (meme: FilterFields<'Meme'>) => {
  return and(
    unfilledDraftFilter(meme),
    meme.fillAttempts.lt(MEME_FILL_MAX_ATTEMPTS)
  )
}

export const buildNightQueueFilter = (checkedAt: Date): Filter<'Meme'> => {
  return (meme) => {
    return and(
      retryableDraftFilter(meme),
      or(
        and(
          meme.fillStatus.eq(MemeFillStatus.WAITING),
          meme.video.some((video) => {
            return video.bunnyStatus.in(PLAYABLE_BUNNY_STATUSES)
          })
        ),
        meme.fillStatus.eq(MemeFillStatus.FAILED),
        buildStaleRunFilter(checkedAt)(meme)
      )
    )
  }
}

export const findUnfilledMemeDrafts = (checkedAt: Date) => {
  return db.orm.public.Meme.where((meme) => {
    return or(
      buildNightQueueFilter(checkedAt)(meme),
      and(
        unfilledDraftFilter(meme),
        buildStaleRunFilter(checkedAt)(meme),
        meme.fillAttempts.gte(MEME_FILL_MAX_ATTEMPTS)
      )
    )
  })
    .select('id', 'fillStatus', 'fillAttempts')
    .orderBy((meme) => {
      return meme.createdAt.asc()
    })
    .all()
    .toArray()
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
  await db.orm.public.Meme.where({ id: memeId })
    .where(buildStaleRunFilter(new Date()))
    .updateAndCount({ fillStatus: MemeFillStatus.FAILED })
}

const retryMemeFill = async (memeId: string, timeoutMs: number) => {
  return settleFill(memeId, async () => {
    const claimedAt = await claimMemeFill(
      memeId,
      (meme) => {
        return meme.fillStatus.in([
          MemeFillStatus.WAITING,
          MemeFillStatus.FAILED
        ])
      },
      retryableDraftFilter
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
  const claimedAt = await claimMemeFill(memeId, (meme) => {
    return meme.fillStatus.neq(MemeFillStatus.RUNNING)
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

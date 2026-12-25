import { z } from 'zod'
import { notFound } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { HTTP_STATUS } from '~/constants/http'
import { MEME_FILL_SUGGESTION_SCHEMA } from '~/constants/meme-fill-suggestion'
import { db } from '~/db/client.server'
import { countRows } from '~/db/count-rows.server'
import { MemeFillStatus } from '~/db/enums'
import { getErrorMessage } from '~/helpers/error'
import { adminLogger } from '~/lib/logger'
import { locales } from '~/paraglide/runtime'
import { translateMemeDraft } from '~/server/admin/ai-assist/meme-draft.server'
import {
  buildNightQueueFilter,
  matchIsFillStalled
} from '~/server/admin/ai-assist/meme-fill.server'
import { adminRequiredMiddleware } from '~/server/auth/auth.middleware'
import { throwWithStatus } from '~/server/http/http.server'

const GEMINI_TRANSLATION_TIMEOUT_MS = 60_000

const MEME_RECORD_TRANSLATION_SCHEMA = z.object({
  sourceLocale: z.enum(locales),
  targetLocales: z.array(z.enum(locales)).min(1),
  title: z.string().min(1),
  description: z.string().min(1),
  keywords: z.array(z.string()).min(1)
})

export const translateMemeRecord = createServerFn({ method: 'POST' })
  .middleware([adminRequiredMiddleware])
  .validator((data) => {
    return MEME_RECORD_TRANSLATION_SCHEMA.parse(data)
  })
  .handler(async ({ data }) => {
    try {
      const translated = await translateMemeDraft({
        ...data,
        timeoutMs: GEMINI_TRANSLATION_TIMEOUT_MS
      })

      adminLogger.info(
        { sourceLocale: data.sourceLocale, targetLocales: data.targetLocales },
        'AI translation completed'
      )

      return translated
    } catch (error) {
      adminLogger.error(
        { error, sourceLocale: data.sourceLocale },
        'AI translation failed'
      )

      return throwWithStatus(
        HTTP_STATUS.BAD_GATEWAY,
        new Error(`La traduction AI a échoué : ${getErrorMessage(error)}`, {
          cause: error
        })
      )
    }
  })

export const getAdminMemeFill = createServerFn({ method: 'GET' })
  .validator(z.string())
  .middleware([adminRequiredMiddleware])
  .handler(async ({ data: memeId }) => {
    const checkedAt = new Date()
    const [meme, queuedTonightCount] = await Promise.all([
      db.orm.public.Meme.whereUnique({ id: memeId })
        .select('fillStatus', 'fillDoubt', 'fillSuggestion', 'updatedAt')
        .first(),
      countRows(
        db.orm.public.Meme.where({ id: memeId }).where(
          buildNightQueueFilter(checkedAt)
        )
      )
    ])

    if (!meme) {
      throw notFound()
    }

    const suggestion = MEME_FILL_SUGGESTION_SCHEMA.safeParse(
      meme.fillSuggestion
    )

    return {
      status: meme.fillStatus,
      doubt: meme.fillDoubt,
      suggestion: suggestion.success ? suggestion.data : null,
      isStalled: matchIsFillStalled({
        status: meme.fillStatus,
        updatedAt: meme.updatedAt,
        checkedAt
      }),
      isQueuedTonight: queuedTonightCount > 0
    }
  })

export const keepMemeFillSuggestion = createServerFn({ method: 'POST' })
  .validator((data) => {
    return z
      .object({ memeId: z.string(), suggestion: MEME_FILL_SUGGESTION_SCHEMA })
      .parse(data)
  })
  .middleware([adminRequiredMiddleware])
  .handler(async ({ data }) => {
    await db.orm.public.Meme.where({
      id: data.memeId,
      fillStatus: MemeFillStatus.FILLED
    }).updateAndCount({ fillSuggestion: data.suggestion })
  })

export const settleMemeFillSuggestion = createServerFn({ method: 'POST' })
  .validator((data) => {
    return z.object({ memeId: z.string(), isApplied: z.boolean() }).parse(data)
  })
  .middleware([adminRequiredMiddleware])
  .handler(async ({ data }) => {
    await db.orm.public.Meme.where({
      id: data.memeId,
      fillStatus: MemeFillStatus.FILLED
    }).updateAndCount(
      data.isApplied
        ? { fillSuggestion: null }
        : {
            fillSuggestion: null,
            fillStatus: MemeFillStatus.NONE,
            fillDoubt: ''
          }
    )
  })

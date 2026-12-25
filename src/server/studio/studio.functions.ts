import { z } from 'zod'
import { notFound } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import { db } from '~/db/client.server'
import { ActivityEventType } from '~/db/enums'
import { FREE_CAPS } from '~/helpers/cap'
import { matchCanViewMeme } from '~/helpers/role'
import { authLogger } from '~/lib/logger'
import { recordActivityEvent } from '~/server/activity/activity.server'
import { userRequiredMiddleware } from '~/server/auth/auth.middleware'
import { findCapState, throwCapReached } from '~/server/cap/cap.server'
import { matchIsUserPremium } from '~/server/subscription/subscription.server'

export const getGenerationQuota = createServerFn({ method: 'GET' })
  .middleware([userRequiredMiddleware])
  .handler(({ context }) => {
    return findCapState({ user: context.user, kind: 'generation' })
  })

export const createGeneration = createServerFn({ method: 'POST' })
  .validator((data) => {
    return z.object({ memeId: z.string() }).parse(data)
  })
  .middleware([userRequiredMiddleware])
  .handler(async ({ data, context }) => {
    const userId = context.user.id
    const [meme, isPremium] = await Promise.all([
      db.orm.public.Meme.whereUnique({ id: data.memeId })
        .select('id', 'status')
        .first(),
      matchIsUserPremium(context.user)
    ])

    if (
      !meme ||
      !matchCanViewMeme({ user: context.user, status: meme.status })
    ) {
      throw notFound()
    }

    await db.transaction(async (transaction) => {
      const claimedCount = await transaction.orm.public.User.where({
        id: userId
      })
        .with((users) => {
          return (
            !isPremium &&
            users.where((user) => {
              return user.generationCount.lt(FREE_CAPS.generation)
            })
          )
        })
        .updateAndCount((user, { fns }) => {
          return { generationCount: fns.add(user.generationCount, 1) }
        })

      if (claimedCount === 0) {
        authLogger.warn({ userId }, 'Generation limit reached')

        return throwCapReached('generation')
      }

      await transaction.orm.public.StudioGeneration.create({
        userId,
        memeId: meme.id
      })
    })

    recordActivityEvent({
      type: ActivityEventType.GENERATION,
      actor: context.user,
      headers: getRequest().headers,
      memeId: meme.id
    })
  })

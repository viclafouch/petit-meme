import { readFileSync } from 'node:fs'
import dotenv from 'dotenv'
import { z } from 'zod'
import postgres from '@prisma/orm-postgres/runtime'
import { contract } from '~/db/client.server'
import { requireRelated } from '~/db/require-related.server'
import type { Transaction } from '~/db/types'
import { serverEnv } from '~/env/server.server'
import { fetchSignedOriginal } from '~/server/platforms/bunny.server'

const PRODUCTION_ENV_FILE = '.env.production'
const READ_TIMEOUT_MS = 60_000
const DOWNLOAD_TIMEOUT_MS = 60_000

const PRODUCTION_SOURCE_SCHEMA = z.object({
  DATABASE_URL: z.url(),
  VITE_BUNNY_ORIGIN: z.url(),
  BUNNY_TOKEN_AUTH_KEY: z.string().min(1),
  BUNNY_ORIGINAL_ACCESS_KEY: z.string().min(1)
})

export type ProductionSource = z.infer<typeof PRODUCTION_SOURCE_SCHEMA>

export const loadProductionSource = () => {
  return PRODUCTION_SOURCE_SCHEMA.parse(
    dotenv.parse(readFileSync(PRODUCTION_ENV_FILE))
  )
}

const getHost = (url: string) => {
  return new URL(url).hostname
}

export const assertSeedTargetIsNotProduction = (source: ProductionSource) => {
  const violations = [
    getHost(serverEnv.DATABASE_URL) === getHost(source.DATABASE_URL) &&
      'the target database is the production database',
    serverEnv.VITE_BUNNY_ORIGIN === source.VITE_BUNNY_ORIGIN &&
      'the target Bunny origin is the production one',
    !serverEnv.STRIPE_SECRET_KEY.startsWith('sk_test_') &&
      'the target Stripe key is not a test key',
    !serverEnv.EMAIL_OVERRIDE_TO && 'the target sends emails to real recipients'
  ].filter(Boolean)

  if (violations.length > 0) {
    throw new Error(`Refusing to seed: ${violations.join(', ')}`)
  }
}

const findProductionMemes = async (
  transaction: Transaction,
  memeIds: string[]
) => {
  const memes = await transaction.orm.public.Meme.where({ status: 'PUBLISHED' })
    .where((meme) => {
      return meme.id.in(memeIds)
    })
    .select(
      'id',
      'title',
      'description',
      'keywords',
      'contentLocale',
      'tweetUrl',
      'viewCount',
      'shareCount',
      'downloadCount',
      'createdAt',
      'publishedAt'
    )
    .include('video')
    .include('translations', (translations) => {
      return translations.select('locale', 'title', 'description', 'keywords')
    })
    .include('categories', (memeCategories) => {
      return memeCategories.include('category', (category) => {
        return category.select('slug')
      })
    })
    .all()

  return memes.map(({ categories, ...meme }) => {
    return {
      ...meme,
      categorySlugs: categories.map((memeCategory) => {
        return requireRelated(memeCategory, 'category').category.slug
      })
    }
  })
}

export type ProductionMeme = Awaited<
  ReturnType<typeof findProductionMemes>
>[number]

const findProductionCategories = (transaction: Transaction) => {
  return transaction.orm.public.Category.select('title', 'slug', 'keywords')
    .include('translations', (translations) => {
      return translations.select('locale', 'title', 'keywords')
    })
    .orderBy((category) => {
      return category.createdAt.asc()
    })
    .all()
    .toArray()
}

export type ProductionCategory = Awaited<
  ReturnType<typeof findProductionCategories>
>[number]

export const readProductionLibrary = async (
  source: ProductionSource,
  memeIds: string[]
) => {
  await using production = postgres({
    contract,
    url: source.DATABASE_URL,
    poolOptions: { max: 1 }
  })

  return await production.transaction(
    async (transaction) => {
      await transaction.execute(
        transaction.raw.sql`SET TRANSACTION READ ONLY`.affectedCount().build()
      )

      return {
        categories: await findProductionCategories(transaction),
        memes: await findProductionMemes(transaction, memeIds)
      }
    },
    { timeout: READ_TIMEOUT_MS }
  )
}

export const downloadProductionOriginal = async (
  source: ProductionSource,
  bunnyId: string
) => {
  const response = await fetchSignedOriginal({
    origin: source.VITE_BUNNY_ORIGIN,
    securityKey: source.BUNNY_TOKEN_AUTH_KEY,
    originalAccessKey: source.BUNNY_ORIGINAL_ACCESS_KEY,
    videoId: bunnyId,
    init: { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS) }
  })

  if (!response.ok) {
    throw new Error(`Production original ${bunnyId}: HTTP ${response.status}`)
  }

  return Buffer.from(await response.arrayBuffer())
}

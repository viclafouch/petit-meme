import { hashPassword } from 'better-auth/crypto'
import { BUNNY_STATUS } from '~/constants/bunny'
import { DAY } from '~/constants/time'
import { db } from '~/db/client.server'
import { MemeStatus } from '~/db/enums'
import { clearDatabase } from '../e2e/clear-database'
import { insertInChunks } from '../prisma/seed/insert-in-chunks'
import {
  PERF_CATEGORIES,
  PERF_MEMES,
  PERF_PASSWORD,
  PERF_USERS,
  PERF_VIEW_DAYS,
  pickBookmarkedMemeIds,
  readTodayUtcMidnight
} from './dataset'

const SEED_DAY = readTodayUtcMidnight()
const CATEGORIES_AGE_DAYS = 900
const USERS_AGE_DAYS = 200
const BOOKMARKS_AGE_DAYS = 30
const VIEW_WATCH_MS = 3000

const daysAgo = (days: number) => {
  return new Date(SEED_DAY - days * DAY)
}

const seedCategories = async () => {
  await db.orm.public.Category.createAndCount(
    PERF_CATEGORIES.map(({ translations: _translations, ...category }) => {
      return {
        ...category,
        createdAt: daysAgo(CATEGORIES_AGE_DAYS),
        updatedAt: daysAgo(CATEGORIES_AGE_DAYS)
      }
    })
  )
  await db.orm.public.CategoryTranslation.createAndCount(
    PERF_CATEGORIES.flatMap((category) => {
      return category.translations.map((translation) => {
        return {
          id: `${category.id}-${translation.locale}`,
          categoryId: category.id,
          ...translation,
          createdAt: daysAgo(CATEGORIES_AGE_DAYS),
          updatedAt: daysAgo(CATEGORIES_AGE_DAYS)
        }
      })
    })
  )
}

const seedMemes = async () => {
  await db.orm.public.Video.createAndCount(
    PERF_MEMES.map((meme, index) => {
      return {
        id: index + 1,
        bunnyId: meme.bunnyId,
        duration: meme.duration,
        width: meme.width,
        height: meme.height,
        bunnyStatus: BUNNY_STATUS.RESOLUTION_FINISHED
      }
    })
  )
  await db.orm.public.Meme.createAndCount(
    PERF_MEMES.map((meme, index) => {
      return {
        id: meme.id,
        title: meme.title,
        description: meme.description,
        keywords: meme.keywords,
        contentLocale: meme.contentLocale,
        status: meme.status,
        viewCount: meme.viewCount,
        shareCount: meme.shareCount,
        downloadCount: meme.downloadCount,
        videoId: index + 1,
        createdAt: daysAgo(meme.ageDays),
        updatedAt: daysAgo(meme.ageDays),
        publishedAt: meme.isPublished ? daysAgo(meme.ageDays) : null
      }
    })
  )
  await db.orm.public.MemeTranslation.createAndCount(
    PERF_MEMES.flatMap((meme) => {
      return meme.translations.map((translation) => {
        return {
          id: `${meme.id}-${translation.locale}`,
          memeId: meme.id,
          ...translation,
          createdAt: daysAgo(meme.ageDays),
          updatedAt: daysAgo(meme.ageDays)
        }
      })
    })
  )
  await db.orm.public.MemeCategory.createAndCount(
    PERF_MEMES.flatMap((meme) => {
      return meme.categorySlugs.map((slug) => {
        return {
          memeId: meme.id,
          categoryId: `perf-category-${slug}`,
          createdAt: daysAgo(meme.ageDays)
        }
      })
    })
  )
}

const seedRecentViews = async () => {
  const views = PERF_MEMES.filter((meme) => {
    return meme.status === MemeStatus.PUBLISHED
  }).flatMap((meme) => {
    return Array.from(
      { length: meme.recentViewersOverTrendingWindow },
      (_, viewer) => {
        return {
          id: `${meme.id}-view-${viewer}`,
          memeId: meme.id,
          viewerKey: `perf-viewer-${viewer}`,
          day: daysAgo(viewer % PERF_VIEW_DAYS),
          watchMs: VIEW_WATCH_MS
        }
      }
    )
  })

  await insertInChunks(views, (chunk) => {
    return db.orm.public.MemeViewDaily.createAndCount(chunk)
  })
}

const seedUsers = async () => {
  const password = await hashPassword(PERF_PASSWORD)
  const createdAt = daysAgo(USERS_AGE_DAYS)

  await db.orm.public.User.createAndCount(
    PERF_USERS.map((user) => {
      return {
        id: user.id,
        name: user.name,
        email: user.email,
        emailVerified: true,
        createdAt,
        updatedAt: createdAt,
        termsAcceptedAt: createdAt,
        privacyAcceptedAt: createdAt
      }
    })
  )
  await db.orm.public.Account.createAndCount(
    PERF_USERS.map((user) => {
      return {
        id: `${user.id}-account`,
        accountId: user.id,
        providerId: 'credential',
        userId: user.id,
        password,
        createdAt,
        updatedAt: createdAt
      }
    })
  )
  await db.orm.public.Bookmark.createAndCount(
    PERF_USERS.flatMap((user) => {
      return pickBookmarkedMemeIds(user.bookmarkCount).map((memeId) => {
        return {
          id: `${user.id}-${memeId}`,
          userId: user.id,
          memeId,
          createdAt: daysAgo(BOOKMARKS_AGE_DAYS)
        }
      })
    })
  )
}

export const seedPerfDatabase = async () => {
  await clearDatabase()
  await seedCategories()
  await seedMemes()
  await seedRecentViews()
  await seedUsers()
  await db.execute(db.raw.sql`ANALYZE`.affectedCount().build())
  await db.close()

  console.log(
    `Seeded ${PERF_MEMES.length} Memes, ${PERF_CATEGORIES.length} Categories, ${PERF_USERS.length} Users, anchored on ${new Date(SEED_DAY).toISOString()}`
  )
}

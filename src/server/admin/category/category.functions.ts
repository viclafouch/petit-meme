import { z } from 'zod'
import { createServerFn } from '@tanstack/react-start'
import { CATEGORY_FORM_SCHEMA } from '~/constants/category-form'
import { prismaClient } from '~/db/client.server'
import type { Category } from '~/db/generated/prisma/client'
import { MemeStatus } from '~/db/generated/prisma/enums'
import { adminLogger } from '~/lib/logger'
import { baseLocale, locales } from '~/paraglide/runtime'
import {
  logAuditAction,
  type AuditAction
} from '~/server/admin/audit/audit.server'
import { adminRequiredMiddleware } from '~/server/auth/auth.middleware'
import {
  findCategories,
  invalidateCategoriesCache
} from '~/server/category/category.server'
import { refreshMemesInBackground } from '~/server/meme/cached-meme.server'

type CategoryFormTranslations = z.infer<
  typeof CATEGORY_FORM_SCHEMA
>['translations']

type RecordCategoryChangeParams = {
  action: AuditAction
  adminId: string
  category: Pick<Category, 'id' | 'title' | 'slug'>
  publishedMemeIds: string[]
}

const UPDATE_CATEGORY_SCHEMA = CATEGORY_FORM_SCHEMA.extend({ id: z.string() })

const buildCategoryTranslations = (translations: CategoryFormTranslations) => {
  return locales.map((locale) => {
    return {
      locale,
      title: translations[locale].title,
      keywords: translations[locale].keywords
    }
  })
}

const findPublishedMemeIds = async (categoryId: string) => {
  const memes = await prismaClient.meme.findMany({
    where: {
      status: MemeStatus.PUBLISHED,
      categories: { some: { categoryId } }
    },
    select: { id: true }
  })

  return memes.map(({ id }) => {
    return id
  })
}

const recordCategoryChange = async ({
  action,
  adminId,
  category,
  publishedMemeIds
}: RecordCategoryChangeParams) => {
  await invalidateCategoriesCache()
  refreshMemesInBackground(publishedMemeIds)

  void logAuditAction({
    action,
    actingAdminId: adminId,
    targetId: category.id,
    targetType: 'category',
    metadata: { title: category.title, slug: category.slug }
  })

  adminLogger.info(
    { categoryId: category.id, slug: category.slug, action },
    'Category changed'
  )
}

export const listAdminCategories = createServerFn({ method: 'GET' })
  .middleware([adminRequiredMiddleware])
  .handler(() => {
    return findCategories()
  })

export const createCategory = createServerFn({ method: 'POST' })
  .middleware([adminRequiredMiddleware])
  .validator((data) => {
    return CATEGORY_FORM_SCHEMA.parse(data)
  })
  .handler(async ({ data, context }) => {
    const sourceTranslation = data.translations[baseLocale]

    const category = await prismaClient.category.create({
      data: {
        title: sourceTranslation.title,
        slug: data.slug,
        family: data.family,
        emoji: data.emoji,
        keywords: sourceTranslation.keywords,
        translations: {
          create: buildCategoryTranslations(data.translations)
        }
      }
    })

    await recordCategoryChange({
      action: 'create',
      adminId: context.user.id,
      category,
      publishedMemeIds: []
    })

    return category
  })

export const updateCategory = createServerFn({ method: 'POST' })
  .middleware([adminRequiredMiddleware])
  .validator((data) => {
    return UPDATE_CATEGORY_SCHEMA.parse(data)
  })
  .handler(async ({ data, context }) => {
    const { id, slug, family, emoji, translations } = data
    const sourceTranslation = translations[baseLocale]

    const category = await prismaClient.category.update({
      where: { id },
      data: {
        title: sourceTranslation.title,
        slug,
        family,
        emoji,
        keywords: sourceTranslation.keywords,
        translations: {
          upsert: buildCategoryTranslations(translations).map((translation) => {
            return {
              where: {
                categoryId_locale: {
                  categoryId: id,
                  locale: translation.locale
                }
              },
              update: {
                title: translation.title,
                keywords: translation.keywords
              },
              create: translation
            }
          })
        }
      }
    })

    await recordCategoryChange({
      action: 'edit',
      adminId: context.user.id,
      category,
      publishedMemeIds: await findPublishedMemeIds(id)
    })

    return category
  })

export const deleteCategory = createServerFn({ method: 'POST' })
  .middleware([adminRequiredMiddleware])
  .validator(z.string())
  .handler(async ({ data: categoryId, context }) => {
    const publishedMemeIds = await findPublishedMemeIds(categoryId)
    const category = await prismaClient.category.delete({
      where: { id: categoryId }
    })

    await recordCategoryChange({
      action: 'delete',
      adminId: context.user.id,
      category,
      publishedMemeIds
    })

    return category
  })

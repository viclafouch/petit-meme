import { createServerFn } from '@tanstack/react-start'
import { LOCALE_SCHEMA } from '~/constants/locale'
import { localizeCategory } from '~/helpers/i18n-content'
import {
  readCachedCategories,
  readCachedCategoryMemeCounts
} from '~/server/category/category.server'

export const listCategories = createServerFn({ method: 'GET' })
  .validator((data: unknown) => {
    return LOCALE_SCHEMA.parse(data)
  })
  .handler(async ({ data }) => {
    const [categories, memeCounts] = await Promise.all([
      readCachedCategories(),
      readCachedCategoryMemeCounts(data.locale)
    ])

    return categories.map((category) => {
      const { id, title, slug, keywords, family, emoji } = localizeCategory(
        category,
        data.locale
      )

      return {
        id,
        title,
        slug,
        keywords,
        family,
        emoji,
        memeCount: memeCounts.byCategory.get(id) ?? 0
      }
    })
  })

export const countLibraryMemes = createServerFn({ method: 'GET' })
  .validator((data: unknown) => {
    return LOCALE_SCHEMA.parse(data)
  })
  .handler(async ({ data }) => {
    const memeCounts = await readCachedCategoryMemeCounts(data.locale)

    return memeCounts.total
  })

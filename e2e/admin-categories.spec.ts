import { expect } from '@playwright/test'
import { db } from '~/db/client.server'
import { countRows } from '~/db/count-rows.server'
import { E2E_CATEGORIES } from './content'
import { resolveStorageStatePath } from './env'
import { test } from './fixtures'
import { repeatUntilVisible } from './hydration'

const CATEGORY = E2E_CATEGORIES.politique

const readCategory = () => {
  return db.orm.public.Category.whereUnique({ id: CATEGORY.id })
    .select('title', 'slug', 'keywords', 'family', 'emoji')
    .include('translations', (translations) => {
      return translations
        .select('locale', 'title', 'keywords')
        .orderBy(({ locale }) => {
          return locale.asc()
        })
    })
    .firstOrThrow()
}

const countCategoryEdits = () => {
  return countRows(
    db.orm.public.AdminAuditLog.where({
      action: 'edit',
      targetType: 'category',
      targetId: CATEGORY.id
    })
  )
}

test.describe('the Creator', () => {
  test.use({ storageState: resolveStorageStatePath('creator') })

  test('saves a Category without losing either language', async ({ page }) => {
    const [before, editsBefore] = await Promise.all([
      readCategory(),
      countCategoryEdits()
    ])
    const dialog = page.getByRole('dialog', { name: 'Modifier une catégorie' })
    const editItem = page.getByRole('menuitem', { name: 'Modifier' })

    await page.goto('/admin/categories')
    await repeatUntilVisible(async () => {
      await page
        .getByRole('row', { name: CATEGORY.title })
        .getByRole('button', { name: 'Actions' })
        .click()
    }, editItem)
    await editItem.click()

    await Promise.all(
      CATEGORY.translations.map((translation) => {
        return expect(
          dialog.locator(`[name="translations.${translation.locale}.title"]`)
        ).toHaveValue(translation.title)
      })
    )

    await dialog.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(dialog).toBeHidden()
    await expect.poll(countCategoryEdits).toBe(editsBefore + 1)
    expect(await readCategory()).toStrictEqual(before)
  })
})

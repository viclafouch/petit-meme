import type { z } from 'zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useAppForm } from '~/components/form/use-app-form'
import { FLAG_ICON_CLASS, LOCALE_FLAGS } from '~/components/icon/flags'
import { matchIsCategoryEmoji } from '~/constants/category'
import { CATEGORY_FORM_SCHEMA } from '~/constants/category-form'
import {
  buildLocaleRecord,
  findTranslationByLocale,
  LOCALE_META
} from '~/helpers/i18n-content'
import { focusFirstInvalidField } from '~/lib/form'
import { captureWithFeature } from '~/lib/sentry'
import { toastPromise } from '~/lib/toast'
import { locales, type Locale } from '~/paraglide/runtime'
import { invalidateCategories } from '~/queries/category'
import { KeywordsField } from '~/routes/admin/-components/keywords-field'
import { useKeywordsField } from '~/routes/admin/-components/use-keywords-field'
import {
  CategoryEmojiField,
  CategoryFamilyField
} from '~/routes/admin/categories/-components/category-identity-fields'
import {
  createCategory,
  updateCategory
} from '~/server/admin/category/category.functions'
import type { CategoryListItem } from '~/server/category/category.server'

export type CategoryFormProps =
  | {
      type: 'edit'
      onClose?: () => void
      category: CategoryListItem
      onSuccess?: () => void
    }
  | {
      type: 'add'
      onClose?: () => void
      category?: never
      onSuccess?: () => void
    }

const toLowerCase = (value: string) => {
  return value.toLowerCase()
}

export const CategoryForm = ({
  type,
  category,
  onSuccess,
  onClose
}: CategoryFormProps) => {
  const queryClient = useQueryClient()
  const manageCategoryMutation = useMutation({
    mutationFn: async (body: z.infer<typeof CATEGORY_FORM_SCHEMA>) => {
      if (type === 'edit') {
        return toastPromise(
          updateCategory({
            data: {
              ...body,
              id: category.id
            }
          }),
          {
            loading: 'Modification en cours...',
            success: 'Catégorie modifiée avec succès !'
          }
        )
      }

      return toastPromise(createCategory({ data: body }), {
        loading: 'Ajout en cours...',
        success: 'Catégorie ajoutée avec succès !'
      })
    },
    onSuccess: () => {
      onSuccess?.()

      return invalidateCategories(queryClient)
    },
    onError: (error) => {
      captureWithFeature(error, 'admin-category')
    }
  })

  const form = useAppForm({
    defaultValues:
      type === 'edit'
        ? {
            slug: category.slug,
            family: category.family,
            emoji: matchIsCategoryEmoji(category.emoji) ? category.emoji : null,
            translations: buildLocaleRecord((locale) => {
              const translation = findTranslationByLocale(
                category.translations,
                locale
              )

              return {
                title: translation?.title ?? '',
                keywords: (translation?.keywords ?? []) satisfies string[]
              }
            })
          }
        : {
            slug: '',
            family: null,
            emoji: null,
            translations: buildLocaleRecord(() => {
              return {
                title: '',
                keywords: [] satisfies string[]
              }
            })
          },
    validators: {
      onChange: CATEGORY_FORM_SCHEMA
    },
    onSubmitInvalid: focusFirstInvalidField,
    onSubmit: ({ value }) => {
      if (manageCategoryMutation.isPending) {
        return
      }

      manageCategoryMutation.mutate(value)
    }
  })

  const frKeywordsField = useKeywordsField({
    setKeywordsValue: (updater) => {
      form.setFieldValue('translations.fr.keywords', updater)
    }
  })

  const enKeywordsField = useKeywordsField({
    setKeywordsValue: (updater) => {
      form.setFieldValue('translations.en.keywords', updater)
    }
  })

  const keywordsFields = {
    fr: frKeywordsField,
    en: enKeywordsField
  } satisfies Record<Locale, ReturnType<typeof useKeywordsField>>

  return (
    <form.AppForm>
      <form.Form
        id={`${type}-category-form`}
        className="w-full flex flex-col gap-6"
        onBeforeSubmit={() => {
          for (const locale of locales) {
            keywordsFields[locale].handleAddKeyword()
          }
        }}
      >
        <div className="flex flex-col gap-6">
          <form.AppField
            name="slug"
            children={(field) => {
              return (
                <field.TextField
                  label="Slug"
                  required
                  type="text"
                  transform={toLowerCase}
                />
              )
            }}
          />
          <form.Field
            name="family"
            children={(field) => {
              return (
                <CategoryFamilyField
                  value={field.state.value}
                  onValueChange={field.handleChange}
                />
              )
            }}
          />
          <form.Field
            name="emoji"
            children={(field) => {
              return (
                <CategoryEmojiField
                  value={field.state.value}
                  onValueChange={field.handleChange}
                />
              )
            }}
          />
          {locales.map((locale) => {
            const meta = LOCALE_META[locale]
            const Flag = LOCALE_FLAGS[locale]

            return (
              <fieldset
                key={locale}
                className="flex flex-col gap-4 rounded-lg border p-4"
              >
                <legend className="flex items-center gap-1.5 px-2 text-sm font-medium">
                  <Flag className={FLAG_ICON_CLASS} />
                  {meta.label}
                </legend>
                <form.AppField
                  name={`translations.${locale}.title`}
                  children={(field) => {
                    return (
                      <field.TextField
                        label={meta.label}
                        required
                        type="text"
                      />
                    )
                  }}
                />
                <form.AppField
                  name={`translations.${locale}.keywords`}
                  children={() => {
                    return <KeywordsField {...keywordsFields[locale]} />
                  }}
                />
              </fieldset>
            )
          })}
        </div>
        <form.FormFooter
          onCancel={() => {
            return onClose?.()
          }}
          submitLabel="Enregistrer"
          isLoadingButton
          isPending={manageCategoryMutation.isPending}
        />
      </form.Form>
    </form.AppForm>
  )
}

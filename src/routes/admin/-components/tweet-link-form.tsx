import type React from 'react'
import { z } from 'zod'
import { ClipboardPasteInput } from '~/components/form/clipboard-paste-input'
import { useAppForm } from '~/components/form/use-app-form'
import {
  FormDescription,
  FormItem,
  FormLabel,
  FormMessage
} from '~/components/ui/form'
import { TWEET_LINK_SCHEMA } from '~/constants/url'
import { getErrorMessage } from '~/helpers/error'
import { focusFirstInvalidField, matchIsFieldInvalid } from '~/lib/form'
import { ImportFormFooter } from '~/routes/admin/-components/import-form-footer'
import type { TweetLookup } from '~/routes/admin/-components/use-tweet-lookup'

const TWEET_FORM_SCHEMA = z.object({ url: TWEET_LINK_SCHEMA })

type TweetLinkFormProps = {
  lookup: TweetLookup
  defaultUrl?: string
  cancelAction?: React.ReactNode
}

export const TweetLinkForm = ({
  lookup,
  defaultUrl = '',
  cancelAction
}: TweetLinkFormProps) => {
  const form = useAppForm({
    defaultValues: { url: defaultUrl },
    validators: { onChange: TWEET_FORM_SCHEMA },
    onSubmitInvalid: focusFirstInvalidField,
    onSubmit: ({ value }) => {
      lookup.findVideos(value.url)
    }
  })

  const submitLink = (link: string) => {
    if (lookup.isFinding) {
      return
    }

    form.setFieldValue('url', link)
    void form.handleSubmit()
  }

  const handlePaste = (event: React.ClipboardEvent<HTMLInputElement>) => {
    const link = event.clipboardData.getData('text').trim()

    if (TWEET_LINK_SCHEMA.validate(link)) {
      event.preventDefault()
      submitLink(link)
    }
  }

  return (
    <form.AppForm>
      <form.Form className="flex flex-col gap-6">
        <form.Field
          name="url"
          children={(field) => {
            return (
              <FormItem
                error={
                  matchIsFieldInvalid(field)
                    ? 'Ce lien ne mène pas à un tweet'
                    : undefined
                }
              >
                <FormLabel>Lien du tweet</FormLabel>
                <ClipboardPasteInput
                  name={field.name}
                  type="url"
                  inputMode="url"
                  autoComplete="off"
                  spellCheck={false}
                  autoCapitalize="none"
                  placeholder="https://x.com/compte/status/..."
                  readOnly={lookup.isFinding}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onPaste={handlePaste}
                  onChange={(event) => {
                    field.handleChange(event.target.value)
                  }}
                  onClipboardPaste={submitLink}
                />
                <FormDescription>
                  Colle le lien : les vidéos du tweet s&apos;affichent, tu
                  choisis lesquelles garder.
                </FormDescription>
                <FormMessage />
              </FormItem>
            )
          }}
        />
        <ImportFormFooter
          error={lookup.error ? getErrorMessage(lookup.error) : null}
          errorTitle="Tweet illisible"
          isSubmitting={lookup.isFinding}
          submitLabel="Voir les vidéos"
          loadingText="Lecture du tweet..."
          cancelAction={cancelAction}
        />
      </form.Form>
    </form.AppForm>
  )
}

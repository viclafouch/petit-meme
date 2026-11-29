import { ClipboardPaste } from 'lucide-react'
import { z } from 'zod'
import { useAppForm } from '~/components/form/use-app-form'
import { useClipboardPaste } from '~/components/form/use-clipboard-paste'
import { Field, FieldDescription, FieldLabel } from '~/components/ui/field'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput
} from '~/components/ui/input-group'
import { TWEET_LINK_SCHEMA } from '~/constants/url'
import { focusFirstInvalidField } from '~/lib/form'
import { ImportFormFooter } from '~/routes/admin/-components/import-form-footer'
import { InvalidFieldError } from '~/routes/admin/-components/invalid-field-error'
import {
  useImportMeme,
  type ImportFormProps
} from '~/routes/admin/-components/use-import-meme'
import { getFieldA11y } from '~/routes/admin/-lib/field-a11y'
import { createMemeFromTweet } from '~/server/admin/import/import.functions'

const TWEET_FORM_SCHEMA = z.object({ url: TWEET_LINK_SCHEMA })

type TwitterFormProps = ImportFormProps

export const TwitterForm = ({ onImported }: TwitterFormProps) => {
  const importMutation = useImportMeme({
    mutationKey: 'import-meme-from-tweet',
    mutationFn: (url: string) => {
      return createMemeFromTweet({ data: url })
    },
    onImported
  })

  const form = useAppForm({
    defaultValues: { url: '' },
    validators: { onChange: TWEET_FORM_SCHEMA },
    onSubmitInvalid: focusFirstInvalidField,
    onSubmit: ({ value }) => {
      importMutation.mutate(value.url)
    }
  })

  const clipboard = useClipboardPaste({
    onPaste: (text) => {
      form.setFieldValue('url', text)
    }
  })

  return (
    <form.AppForm>
      <form.Form className="flex flex-col gap-6">
        <form.Field
          name="url"
          children={(field) => {
            const { isInvalid, descriptionId, controlProps } = getFieldA11y(
              field,
              {
                hasDescription: true
              }
            )

            return (
              <Field data-invalid={isInvalid}>
                <FieldLabel htmlFor="import-tweet-url">
                  Lien du tweet
                </FieldLabel>
                <InputGroup>
                  <InputGroupInput
                    id="import-tweet-url"
                    name={field.name}
                    type="url"
                    inputMode="url"
                    autoComplete="off"
                    spellCheck={false}
                    autoCapitalize="none"
                    placeholder="https://x.com/compte/status/..."
                    {...controlProps}
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => {
                      field.handleChange(event.target.value)
                    }}
                  />
                  <InputGroupAddon align="inline-end">
                    <InputGroupButton
                      type="button"
                      size="icon-xs"
                      aria-label="Coller depuis le presse-papiers"
                      onClick={clipboard.handlePaste}
                    >
                      <ClipboardPaste aria-hidden />
                    </InputGroupButton>
                  </InputGroupAddon>
                </InputGroup>
                <FieldDescription id={descriptionId}>
                  La vidéo du tweet part sur Bunny, puis la page du Meme
                  s&apos;ouvre.
                </FieldDescription>
                <InvalidFieldError field={field} />
              </Field>
            )
          }}
        />
        <ImportFormFooter
          error={importMutation.error}
          isSubmitting={importMutation.isPending}
        />
      </form.Form>
    </form.AppForm>
  )
}

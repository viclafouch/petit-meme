import { FilePlay, X } from 'lucide-react'
import { toast } from 'sonner'
import { useMutation } from '@tanstack/react-query'
import { useAppForm } from '~/components/form/use-app-form'
import { Button } from '~/components/ui/button'
import { Field, FieldDescription, FieldError } from '~/components/ui/field'
import {
  FileUpload,
  FileUploadDropzone,
  FileUploadList,
  FileUploadTrigger
} from '~/components/ui/file-upload'
import {
  FileUploadItem,
  FileUploadItemDelete,
  FileUploadItemMetadata,
  FileUploadItemPreview
} from '~/components/ui/file-upload-item'
import { MEME_FILE_IMPORT_SCHEMA } from '~/constants/meme-form'
import { getErrorMessage } from '~/helpers/error'
import { focusFirstInvalidField, matchIsFieldInvalid } from '~/lib/form'
import { captureWithFeature } from '~/lib/sentry'
import { DialogCancelButton } from '~/routes/admin/-components/dialog-cancel-button'
import { ImportFormFooter } from '~/routes/admin/-components/import-form-footer'
import { createMemeFromFile } from '~/server/admin/import/import.functions'

type FileFormValues = {
  video: File | undefined
}

const DEFAULT_VALUES: FileFormValues = {
  video: undefined
}

const handleFileReject = (file: File, message: string) => {
  toast.error(message, { description: file.name })
}

type FileFormProps = {
  onImported: (memeIds: string[]) => Promise<void>
}

export const FileForm = ({ onImported }: FileFormProps) => {
  const importMutation = useMutation({
    mutationKey: ['import-meme-from-file'],
    mutationFn: (video: File) => {
      const formData = new FormData()
      formData.append('video', video)

      return createMemeFromFile({ data: formData })
    },
    onSuccess: (memeId) => {
      return onImported([memeId])
    },
    onError: (error) => {
      captureWithFeature(error, 'admin-meme-import')
    }
  })

  const form = useAppForm({
    defaultValues: DEFAULT_VALUES,
    validators: { onChange: MEME_FILE_IMPORT_SCHEMA },
    onSubmitInvalid: focusFirstInvalidField,
    onSubmit: ({ value }) => {
      const { video } = MEME_FILE_IMPORT_SCHEMA.parse(value)
      importMutation.mutate(video)
    }
  })

  return (
    <form.AppForm>
      <form.Form className="flex flex-col gap-6">
        <form.Field
          name="video"
          children={(field) => {
            const isInvalid = matchIsFieldInvalid(field)

            return (
              <Field data-invalid={isInvalid}>
                <FileUpload
                  value={
                    field.state.value === undefined ? [] : [field.state.value]
                  }
                  accept="video/mp4"
                  maxFiles={1}
                  invalid={isInvalid}
                  className="w-full"
                  onValueChange={(files) => {
                    field.handleChange(files[0])
                  }}
                  onFileReject={handleFileReject}
                >
                  <FileUploadDropzone>
                    <div className="flex flex-col items-center gap-1 text-center">
                      <div className="flex items-center justify-center rounded-full border p-2.5">
                        <FilePlay className="size-6 text-muted-foreground" />
                      </div>
                      <p className="text-sm font-medium">
                        Glisser une vidéo MP4 ici
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Un seul fichier
                      </p>
                    </div>
                    <FileUploadTrigger
                      render={
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="mt-2 w-fit"
                        />
                      }
                    >
                      Choisir un fichier
                    </FileUploadTrigger>
                  </FileUploadDropzone>
                  <FileUploadList>
                    {field.state.value === undefined ? null : (
                      <FileUploadItem value={field.state.value}>
                        <FileUploadItemPreview />
                        <FileUploadItemMetadata />
                        <FileUploadItemDelete
                          aria-label="Retirer le fichier"
                          render={
                            <Button type="button" variant="ghost" size="icon" />
                          }
                        >
                          <X />
                        </FileUploadItemDelete>
                      </FileUploadItem>
                    )}
                  </FileUploadList>
                </FileUpload>
                <FieldDescription>
                  La vidéo part sur Bunny, puis la page du Meme s&apos;ouvre.
                </FieldDescription>
                {isInvalid ? (
                  <FieldError errors={field.state.meta.errors} />
                ) : null}
              </Field>
            )
          }}
        />
        <ImportFormFooter
          error={
            importMutation.error ? getErrorMessage(importMutation.error) : null
          }
          isSubmitting={importMutation.isPending}
          cancelAction={<DialogCancelButton />}
        />
      </form.Form>
    </form.AppForm>
  )
}

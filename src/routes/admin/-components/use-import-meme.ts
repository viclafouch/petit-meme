import { useMutation } from '@tanstack/react-query'
import { captureWithFeature } from '~/lib/sentry'
import type { ImportedMeme } from '~/server/admin/import/import.functions'

export type ImportFormProps = {
  onImported: (meme: ImportedMeme) => Promise<void>
}

type ImportMemeMutationKey = 'import-meme-from-tweet' | 'import-meme-from-file'

type UseImportMemeParams<TVariables> = ImportFormProps & {
  mutationKey: ImportMemeMutationKey
  mutationFn: (variables: TVariables) => Promise<ImportedMeme>
}

export const useImportMeme = <TVariables>({
  mutationKey,
  mutationFn,
  onImported
}: UseImportMemeParams<TVariables>) => {
  return useMutation({
    mutationKey: [mutationKey],
    mutationFn,
    onSuccess: onImported,
    onError: (error) => {
      captureWithFeature(error, 'admin-meme-import')
    }
  })
}

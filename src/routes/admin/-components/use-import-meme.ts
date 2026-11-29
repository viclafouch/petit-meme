import { useMutation } from '@tanstack/react-query'
import { captureWithFeature } from '~/lib/sentry'

export type ImportFormProps = {
  onImported: (memeId: string) => Promise<void>
}

type ImportMemeMutationKey = 'import-meme-from-tweet' | 'import-meme-from-file'

type UseImportMemeParams<TVariables> = ImportFormProps & {
  mutationKey: ImportMemeMutationKey
  mutationFn: (variables: TVariables) => Promise<{ id: string }>
}

export const useImportMeme = <TVariables>({
  mutationKey,
  mutationFn,
  onImported
}: UseImportMemeParams<TVariables>) => {
  return useMutation({
    mutationKey: [mutationKey],
    mutationFn,
    onSuccess: ({ id }) => {
      return onImported(id)
    },
    onError: (error) => {
      captureWithFeature(error, 'admin-meme-import')
    }
  })
}

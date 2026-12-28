import type React from 'react'
import { Alert, AlertDescription, AlertTitle } from '~/components/ui/alert'
import { LoadingButton } from '~/components/ui/loading-button'

type ImportFormFooterProps = {
  error: React.ReactNode
  isSubmitting: boolean
  errorTitle?: string
  isDisabled?: boolean
  submitLabel?: string
  loadingText?: string
  cancelAction?: React.ReactNode
}

export const ImportFormFooter = ({
  error,
  errorTitle = 'Import impossible',
  isSubmitting,
  isDisabled = false,
  submitLabel = 'Importer',
  loadingText = 'Import en cours...',
  cancelAction
}: ImportFormFooterProps) => {
  return (
    <>
      {error ? (
        <Alert variant="destructive">
          <AlertTitle>{errorTitle}</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        {cancelAction}
        <LoadingButton
          type="submit"
          isLoading={isSubmitting}
          disabled={isDisabled}
          loadingText={loadingText}
        >
          {submitLabel}
        </LoadingButton>
      </div>
    </>
  )
}

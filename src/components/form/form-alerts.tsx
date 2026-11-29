import { CircleAlert, CircleCheckBig } from 'lucide-react'
import { useErrorFocus } from '~/components/form/use-error-focus'
import { Alert, AlertDescription, AlertTitle } from '~/components/ui/alert'

type FormErrorAlertProps = {
  error: Error | null
  getMessage: (error: Error) => string
}

export const FormErrorAlert = ({ error, getMessage }: FormErrorAlertProps) => {
  const errorRef = useErrorFocus(error)

  if (!error) {
    return null
  }

  return (
    <Alert ref={errorRef} variant="destructive" role="alert" tabIndex={-1}>
      <CircleAlert aria-hidden="true" />
      <AlertDescription>{getMessage(error)}</AlertDescription>
    </Alert>
  )
}

type FormSuccessAlertProps = {
  title: string
  description: string
}

export const FormSuccessAlert = ({
  title,
  description
}: FormSuccessAlertProps) => {
  return (
    <Alert variant="success" className="mt-4">
      <CircleCheckBig aria-hidden="true" />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>{description}</AlertDescription>
    </Alert>
  )
}

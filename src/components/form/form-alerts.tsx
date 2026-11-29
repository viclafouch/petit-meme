import type React from 'react'
import { CircleAlert } from 'lucide-react'
import { useErrorFocus } from '~/components/form/use-error-focus'
import { Alert, AlertDescription, AlertTitle } from '~/components/ui/alert'

type FormErrorAlertProps = {
  error: Error | null
  getMessage: (error: Error) => string
  descriptionClassName?: string
}

export const FormErrorAlert = ({
  error,
  getMessage,
  descriptionClassName = 'text-destructive-foreground'
}: FormErrorAlertProps) => {
  const errorRef = useErrorFocus(error)

  if (!error) {
    return null
  }

  return (
    <Alert ref={errorRef} variant="destructive" role="alert" tabIndex={-1}>
      <CircleAlert aria-hidden="true" />
      <AlertDescription className={descriptionClassName}>
        {getMessage(error)}
      </AlertDescription>
    </Alert>
  )
}

type FormSuccessAlertProps = {
  icon: React.ComponentType<{ 'aria-hidden': 'true' }>
  title: string
  description: string
}

export const FormSuccessAlert = ({
  icon: Icon,
  title,
  description
}: FormSuccessAlertProps) => {
  return (
    <Alert variant="success" className="mt-4">
      <Icon aria-hidden="true" />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>{description}</AlertDescription>
    </Alert>
  )
}

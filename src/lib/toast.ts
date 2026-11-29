import { toast } from 'sonner'
import { getErrorMessage } from '~/helpers/error'

type ToastPromiseMessages = {
  loading: string
  success?: string
}

export const toastPromise = <TResult>(
  promise: Promise<TResult>,
  { loading, success }: ToastPromiseMessages
) => {
  toast.promise(promise, { loading, success, error: getErrorMessage })

  return promise
}

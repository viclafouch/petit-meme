import { toast } from 'sonner'
import { getErrorMessage } from '~/helpers/error'

type ToastPromiseMessages<TResult> = {
  loading: string
  success?: string | ((result: TResult) => string)
}

export const toastPromise = <TResult>(
  promise: Promise<TResult>,
  { loading, success }: ToastPromiseMessages<TResult>
) => {
  toast.promise(promise, { loading, success, error: getErrorMessage })

  return promise
}

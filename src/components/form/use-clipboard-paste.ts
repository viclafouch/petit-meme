import { toast } from 'sonner'
import { useMutation } from '@tanstack/react-query'
import { useTimeoutCallback } from '~/hooks/use-timeout-callback'
import { m } from '~/paraglide/messages'

const RESET_DELAY_MS = 3000

type ClipboardPasteParams = {
  onPaste: (text: string) => void
}

export const useClipboardPaste = ({ onPaste }: ClipboardPasteParams) => {
  const resetTimer = useTimeoutCallback()
  const pasteMutation = useMutation({
    mutationFn: () => {
      return navigator.clipboard.readText()
    },
    onSuccess: (text) => {
      onPaste(text.trim())
    },
    onError: () => {
      toast.error(m.clipboard_error_read())
    },
    onSettled: () => {
      resetTimer.schedule(() => {
        pasteMutation.reset()
      }, RESET_DELAY_MS)
    }
  })

  const handlePaste = () => {
    pasteMutation.mutate()
  }

  return {
    handlePaste,
    isActive: pasteMutation.isPending || pasteMutation.isSuccess
  }
}

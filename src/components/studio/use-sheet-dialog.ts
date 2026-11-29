import React from 'react'
import { useEventListener } from '~/hooks/use-event-listener'
import { useInertOutside } from '~/hooks/use-inert-outside'

const STAYS_INTERACTIVE = [
  'script',
  'style',
  '[aria-live]',
  ':has([data-sonner-toaster])'
].join(',')

const pauseMediaOutside = (dialog: HTMLElement) => {
  for (const media of document.querySelectorAll<HTMLMediaElement>(
    'video, audio'
  )) {
    if (!dialog.contains(media)) {
      media.pause()
    }
  }
}

const matchIsFocusInside = (dialog: HTMLElement) => {
  const { activeElement } = document

  return (
    activeElement === null ||
    activeElement === document.body ||
    dialog.contains(activeElement)
  )
}

type UseSheetDialogParams = {
  dialog: HTMLDialogElement | null
  onClose: () => void
}

export const useSheetDialog = ({ dialog, onClose }: UseSheetDialogParams) => {
  useInertOutside(dialog, { keepInteractive: STAYS_INTERACTIVE })

  React.useEffect(() => {
    if (dialog !== null) {
      pauseMediaOutside(dialog)
    }
  }, [dialog])

  useEventListener({
    target: globalThis.document,
    types: 'keydown',
    onEvent: (event) => {
      if (
        dialog !== null &&
        event.key === 'Escape' &&
        !event.defaultPrevented &&
        matchIsFocusInside(dialog)
      ) {
        onClose()
      }
    }
  })
}

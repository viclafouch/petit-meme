import type React from 'react'
import { useHotkeys } from '@tanstack/react-hotkeys'

const FEED_HOTKEYS = [
  { hotkey: 'ArrowDown', step: 1 },
  { hotkey: 'PageDown', step: 1 },
  { hotkey: 'ArrowUp', step: -1 },
  { hotkey: 'PageUp', step: -1 }
] as const

type ReelsHotkeysProps = {
  feedRef: React.RefObject<HTMLElement | null>
  onStep: (step: number) => void
}

export const ReelsHotkeys = ({ feedRef, onStep }: ReelsHotkeysProps) => {
  const matchIsFeedFocused = () => {
    return (
      document.activeElement === document.body ||
      Boolean(feedRef.current?.contains(document.activeElement))
    )
  }

  useHotkeys(
    FEED_HOTKEYS.map(({ hotkey, step }) => {
      return {
        hotkey,
        callback: () => {
          onStep(step)
        }
      }
    }),
    { enabled: matchIsFeedFocused }
  )

  return null
}

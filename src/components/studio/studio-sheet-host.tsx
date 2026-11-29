import React from 'react'
import { LazyStudioSheet } from '~/components/studio/lazy-studio-sheet'
import {
  useCloseStudio,
  useStudioSheetMeme
} from '~/components/studio/use-studio-history'

export const StudioSheetHost = () => {
  const meme = useStudioSheetMeme()
  const closeStudio = useCloseStudio()

  if (meme === null) {
    return null
  }

  return (
    <React.Suspense fallback={null}>
      <LazyStudioSheet key={meme.id} meme={meme} onClose={closeStudio} />
    </React.Suspense>
  )
}

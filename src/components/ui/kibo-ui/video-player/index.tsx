import { use, type ComponentProps, type CSSProperties } from 'react'
import {
  MediaContext,
  MediaProvider
} from 'media-chrome/dist/react/media-store.js'
import 'media-chrome/dist/lang/fr.js'
import { MediaController } from 'media-chrome/react'
import { getLocale } from '~/paraglide/runtime'

export type VideoPlayerProps = ComponentProps<typeof MediaController>

const variables = {
  '--media-primary-color': 'var(--primary)',
  '--media-secondary-color': 'var(--background)',
  '--media-text-color': 'var(--foreground)',
  '--media-background-color': 'var(--background)',
  '--media-control-hover-background': 'var(--accent)',
  '--media-font-family': 'var(--font-sans)',
  '--media-live-button-icon-color': 'var(--muted-foreground)',
  '--media-live-button-indicator-color': 'var(--destructive)',
  '--media-range-track-background': 'var(--border)'
} as CSSProperties

export const VideoPlayer = ({ style, ...props }: VideoPlayerProps) => {
  const outerMediaStore = use(MediaContext)

  return (
    <MediaProvider mediaStore={outerMediaStore ?? undefined}>
      <MediaController
        lang={getLocale()}
        style={{
          ...variables,
          ...style
        }}
        {...props}
      />
    </MediaProvider>
  )
}

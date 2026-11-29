import React from 'react'
// oxlint-disable-next-line import/no-unassigned-import -- the module registers media-chrome's French labels as it loads
import 'media-chrome/lang/fr'
import { MediaController } from 'media-chrome/react'
import { MediaContext, MediaProvider } from 'media-chrome/react/media-store'
import { getLocale } from '~/paraglide/runtime'

export type VideoPlayerProps = React.ComponentProps<typeof MediaController>

const variables: React.CSSProperties = {
  '--media-primary-color': 'var(--primary)',
  '--media-secondary-color': 'var(--background)',
  '--media-text-color': 'var(--foreground)',
  '--media-background-color': 'var(--background)',
  '--media-control-hover-background': 'var(--accent)',
  '--media-font-family': 'var(--font-sans)',
  '--media-live-button-icon-color': 'var(--muted-foreground)',
  '--media-live-button-indicator-color': 'var(--destructive)',
  '--media-range-track-background': 'var(--border)'
}

export const VideoPlayer = ({ style, ...props }: VideoPlayerProps) => {
  const outerMediaStore = React.use(MediaContext)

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

import React from 'react'
// oxlint-disable-next-line import/no-unassigned-import -- the module registers media-chrome's French labels as it loads, before the element reads them
import 'media-chrome/lang/fr'
import { MediaController } from 'media-chrome/media-controller'
import { MediaContext, MediaProvider } from 'media-chrome/react/media-store'
import { createIsomorphicFn } from '@tanstack/react-start'
import { getLocale } from '~/paraglide/runtime'

export type VideoPlayerProps = React.ComponentProps<'media-controller'>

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

const readServerShadowRootHtml = createIsomorphicFn()
  .server(() => {
    return MediaController.getTemplateHTML({})
  })
  .client(() => {
    return null
  })

const MediaControllerServerShadowRoot = () => {
  const shadowRootHtml = readServerShadowRootHtml()

  if (shadowRootHtml === null) {
    return null
  }

  return React.createElement('template', {
    shadowrootmode: MediaController.shadowRootOptions.mode,
    // oxlint-disable-next-line react/no-danger -- media-chrome's own static template, the declarative shadow root its React wrapper used to server-render
    dangerouslySetInnerHTML: { __html: shadowRootHtml }
  })
}

export const VideoPlayer = ({
  style,
  children,
  ...props
}: VideoPlayerProps) => {
  const outerMediaStore = React.use(MediaContext)

  return (
    <MediaProvider mediaStore={outerMediaStore ?? undefined}>
      <media-controller
        lang={getLocale()}
        style={{
          ...variables,
          ...style
        }}
        suppressHydrationWarning
        {...props}
      >
        <MediaControllerServerShadowRoot />
        {children}
      </media-controller>
    </MediaProvider>
  )
}

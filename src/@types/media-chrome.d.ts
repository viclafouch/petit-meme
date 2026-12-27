import type React from 'react'

type MediaControllerAttributes = React.HTMLAttributes<HTMLElement> & {
  ref?: React.Ref<HTMLElement>
  hotkeys?: string
}

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'media-controller': MediaControllerAttributes
    }
  }
}

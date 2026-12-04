import type React from 'react'

type MediaControllerAttributes = React.HTMLAttributes<HTMLElement> & {
  ref?: React.Ref<HTMLElement>
  hotkeys?: string
}

declare module 'react' {
  namespace JSX {
    // oxlint-disable-next-line typescript/consistent-type-definitions -- only an interface merges into React's JSX element map
    interface IntrinsicElements {
      'media-controller': MediaControllerAttributes
    }
  }
}

import type React from 'react'
import { SvgIcon } from '~/components/icon/svg-icon'

type YoutubeIconProps = React.ComponentProps<'svg'>

export const YoutubeIcon = (props: YoutubeIconProps) => {
  return (
    <SvgIcon variant="stroke" {...props}>
      <path d="M2.5 17a24.12 24.12 0 0 1 0-10 2 2 0 0 1 1.4-1.4 49.56 49.56 0 0 1 16.2 0A2 2 0 0 1 21.5 7a24.12 24.12 0 0 1 0 10 2 2 0 0 1-1.4 1.4 49.55 49.55 0 0 1-16.2 0A2 2 0 0 1 2.5 17" />
      <path d="m10 15 5-3-5-3z" />
    </SvgIcon>
  )
}

import type React from 'react'
import { FlagSvg } from '~/components/icon/svg-icon'

type FlagFrProps = React.ComponentProps<'svg'>

export const FlagFr = (props: FlagFrProps) => {
  return (
    <FlagSvg {...props}>
      <path fill="#000091" d="M0 0h213.3v480H0z" />
      <path fill="#fff" d="M213.3 0h213.4v480H213.3z" />
      <path fill="#e1000f" d="M426.7 0H640v480H426.7z" />
    </FlagSvg>
  )
}

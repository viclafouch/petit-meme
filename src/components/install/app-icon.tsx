import { APP_ICON_SIZE } from '~/constants/pwa'
import { buildAppIconPathname } from '~/helpers/app-icon'
import { cn } from '~/lib/utils'

type AppIconProps = {
  size: number
  className?: string
}

export const AppIcon = ({ size, className }: AppIconProps) => {
  return (
    <img
      src={buildAppIconPathname(APP_ICON_SIZE.small, 'any')}
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      loading="lazy"
      className={cn('rounded-[22%] bg-black ring-1 ring-white/10', className)}
    />
  )
}

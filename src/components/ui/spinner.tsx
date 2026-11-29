import { SvgIcon } from '~/components/icon/svg-icon'
import { cn } from '~/lib/utils'

type LoadingSpinnerProps = React.ComponentProps<'svg'>

export const LoadingSpinner = ({
  className,
  'aria-label': ariaLabel,
  ...props
}: LoadingSpinnerProps) => {
  return (
    <SvgIcon
      variant="stroke"
      aria-hidden={ariaLabel ? undefined : true}
      aria-label={ariaLabel}
      {...props}
      className={cn('animate-spin', className)}
    >
      <path d="M21 12a9 9 0 1 1-6.219-8.56" />
    </SvgIcon>
  )
}

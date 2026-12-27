import { LoadingSpinner } from '~/components/ui/spinner'
import { cn } from '~/lib/utils'
import { m } from '~/paraglide/messages'

type DefaultLoadingProps = React.ComponentProps<'div'>

export const DefaultLoading = ({
  className,
  ...restProps
}: DefaultLoadingProps) => {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-3',
        className
      )}
      {...restProps}
    >
      <LoadingSpinner className="size-6 text-muted-foreground" />
      <p className="text-sm text-muted-foreground">{m.common_loading()}</p>
    </div>
  )
}

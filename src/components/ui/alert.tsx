import type React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '~/lib/utils'
import { STATUS_TONE_CLASS } from './control-classes'

const alertVariants = cva(
  'relative grid w-full grid-cols-[0_1fr] items-start gap-y-0.5 rounded-lg border px-4 py-3 text-sm has-[>svg]:grid-cols-[calc(var(--spacing)*4)_1fr] has-[>svg]:gap-x-3 [&>svg]:size-4 [&>svg]:translate-y-0.5 [&>svg]:text-current',
  {
    variants: {
      variant: {
        default: 'bg-card text-card-foreground',
        destructive:
          'bg-card text-destructive *:data-[slot=alert-description]:text-destructive/90',
        success: `${STATUS_TONE_CLASS.success} *:data-[slot=alert-description]:text-success-foreground/90`,
        warning: `${STATUS_TONE_CLASS.warning} *:data-[slot=alert-description]:text-warning-foreground/90`,
        info: `${STATUS_TONE_CLASS.info} *:data-[slot=alert-description]:text-info-foreground/90`
      }
    },
    defaultVariants: {
      variant: 'default'
    }
  }
)

type AlertProps = React.ComponentProps<'div'> &
  VariantProps<typeof alertVariants>

const Alert = ({ className, variant, ...props }: AlertProps) => {
  return (
    <div
      data-slot="alert"
      role="alert"
      className={cn(alertVariants({ variant }), className)}
      {...props}
    />
  )
}

type AlertTitleProps = React.ComponentProps<'div'>

const AlertTitle = ({ className, ...props }: AlertTitleProps) => {
  return (
    <div
      data-slot="alert-title"
      className={cn(
        'col-start-2 line-clamp-1 min-h-4 font-medium tracking-tight',
        className
      )}
      {...props}
    />
  )
}

type AlertDescriptionProps = React.ComponentProps<'div'>

const AlertDescription = ({ className, ...props }: AlertDescriptionProps) => {
  return (
    <div
      data-slot="alert-description"
      className={cn(
        'col-start-2 grid justify-items-start gap-1 text-sm text-muted-foreground [&_p]:leading-relaxed',
        className
      )}
      {...props}
    />
  )
}

export { Alert, AlertTitle, AlertDescription }

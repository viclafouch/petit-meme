import type { VariantProps } from 'class-variance-authority'
import { Button as ButtonPrimitive } from '@base-ui/react/button'
import { buttonVariants } from '~/components/ui/button-variants'
import { cn } from '~/lib/utils'

type ButtonProps = ButtonPrimitive.Props & VariantProps<typeof buttonVariants>

const Button = ({
  className,
  variant,
  size,
  active,
  ...props
}: ButtonProps) => {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, active, className }))}
      {...props}
    />
  )
}

export { Button }

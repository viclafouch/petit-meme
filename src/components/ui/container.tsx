import type React from 'react'
import { cn } from '~/lib/utils'

type ContainerProps = React.ComponentPropsWithoutRef<'div'>

export const Container = ({ className, ...restDivProps }: ContainerProps) => {
  return <div className={cn('container', className)} {...restDivProps} />
}

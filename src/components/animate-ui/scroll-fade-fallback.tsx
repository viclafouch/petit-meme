import type React from 'react'
import { useScroll, useTransform } from 'motion/react'
import * as motion from 'motion/react-m'

type ScrollFadeFallbackProps = React.PropsWithChildren<{
  className: string
  toOpacity: (scrollY: number) => number
}>

export const ScrollFadeFallback = ({
  className,
  toOpacity,
  children
}: ScrollFadeFallbackProps) => {
  const { scrollY } = useScroll()
  const opacity = useTransform(scrollY, toOpacity)

  return (
    <motion.div className={className} style={{ opacity }} aria-hidden="true">
      {children}
    </motion.div>
  )
}

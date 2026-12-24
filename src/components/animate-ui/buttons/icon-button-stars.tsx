import type React from 'react'
import { AnimatePresence } from 'motion/react'
import * as motion from 'motion/react-m'
import { Button } from '~/components/ui/button'
import { cn } from '~/lib/utils'

const STAR_COUNT = 6

const STAR_DISTANCE_PX = 30

const STAR_STAGGER_SECONDS = 0.05

const STARS = Array.from({ length: STAR_COUNT }, (_, index) => {
  return {
    angle: (index * Math.PI) / (STAR_COUNT / 2),
    delay: index * STAR_STAGGER_SECONDS
  }
})

type IconButtonStarsProps = React.ComponentProps<typeof Button> & {
  active?: boolean
  className?: string
  onlyStars?: boolean
}

const IconButtonStars = ({
  className,
  active = false,
  onlyStars = false,
  children,
  ...props
}: IconButtonStarsProps) => {
  return (
    <Button
      data-slot="icon-button"
      className={cn(
        `group/icon-button relative [&>svg]:text-black dark:[&>svg]:text-white`,
        className,
        active && !onlyStars
          ? '[&>svg]:fill-black dark:[&>svg]:fill-white'
          : '[&>svg]:fill-transparent'
      )}
      size="icon"
      variant="ghost"
      {...props}
    >
      {children}
      <AnimatePresence initial={false}>
        {active ? (
          <>
            {STARS.map((star) => {
              return (
                <motion.div
                  key={star.angle}
                  className="absolute w-1 h-1 rounded-full dark:bg-white bg-black"
                  initial={{ x: '50%', y: '50%', scale: 0, opacity: 0 }}
                  animate={{
                    x: `calc(50% + ${Math.cos(star.angle) * STAR_DISTANCE_PX}px)`,
                    y: `calc(50% + ${Math.sin(star.angle) * STAR_DISTANCE_PX}px)`,
                    scale: [0, 1, 0],
                    opacity: [0, 1, 0]
                  }}
                  transition={{
                    duration: 0.8,
                    delay: star.delay,
                    ease: 'easeOut'
                  }}
                />
              )
            })}
          </>
        ) : null}
      </AnimatePresence>
    </Button>
  )
}

export { IconButtonStars, type IconButtonStarsProps }

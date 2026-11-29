import type React from 'react'
import { useScroll, useTransform } from 'motion/react'
import * as motion from 'motion/react-m'
import { SCROLL_TIMELINE_SUPPORT } from '~/constants/media-query'
import { useNeedsCssFallback } from '~/hooks/use-needs-css-fallback'
import { cn } from '~/lib/utils'
import { AuroraGlow } from './aurora-glow'
import starsCss from './stars.css?url'

const RANDOM_SUPPORT = '(top: random(0px, 1px))'

const STAR_COUNTS = {
  far: 48,
  small: 160,
  medium: 64,
  large: 32
} as const

type StarLayer = keyof typeof STAR_COUNTS

const VIEWPORT_UNITS = 100

const DRIFT_FADE_START_IN_VIEWPORTS = 0.5

const DRIFT_FADE_END_IN_VIEWPORTS = 2

const randomStarShadows = (count: number) => {
  return Array.from({ length: count }, () => {
    const left = (Math.random() * VIEWPORT_UNITS).toFixed(2)
    const top = (Math.random() * VIEWPORT_UNITS).toFixed(2)

    return `${left}vw ${top}vh`
  }).join(', ')
}

let fallbackStarShadows: Record<StarLayer, string> | null = null

const getFallbackStarShadows = () => {
  fallbackStarShadows ??= {
    far: randomStarShadows(STAR_COUNTS.far),
    small: randomStarShadows(STAR_COUNTS.small),
    medium: randomStarShadows(STAR_COUNTS.medium),
    large: randomStarShadows(STAR_COUNTS.large)
  }

  return fallbackStarShadows
}

const toDriftOpacity = (scrollY: number) => {
  const depthInViewports = scrollY / window.innerHeight
  const fadeProgress =
    (depthInViewports - DRIFT_FADE_START_IN_VIEWPORTS) /
    (DRIFT_FADE_END_IN_VIEWPORTS - DRIFT_FADE_START_IN_VIEWPORTS)

  return 1 - Math.min(Math.max(fadeProgress, 0), 1)
}

type DriftScrollFadeFallbackProps = React.PropsWithChildren

const DriftScrollFadeFallback = ({
  children
}: DriftScrollFadeFallbackProps) => {
  const { scrollY } = useScroll()
  const opacity = useTransform(scrollY, toDriftOpacity)

  return (
    <motion.div className="stars-drift" style={{ opacity }}>
      {children}
    </motion.div>
  )
}

type DriftProps = React.PropsWithChildren

const Drift = ({ children }: DriftProps) => {
  const needsScrollFadeFallback = useNeedsCssFallback(SCROLL_TIMELINE_SUPPORT)

  if (needsScrollFadeFallback) {
    return <DriftScrollFadeFallback>{children}</DriftScrollFadeFallback>
  }

  return <div className="stars-drift">{children}</div>
}

export type AuroraScene = 'home' | 'app' | 'library' | 'meme' | 'page'

type StarsBackgroundProps = React.ComponentProps<'div'> & {
  auroraScene: AuroraScene
}

export const StarsBackground = ({
  children,
  className,
  auroraScene,
  ...props
}: StarsBackgroundProps) => {
  const needsRandomFallback = useNeedsCssFallback(RANDOM_SUPPORT)
  const fallbackShadows = needsRandomFallback ? getFallbackStarShadows() : null

  const dotsStyle = (layer: StarLayer) => {
    return fallbackShadows
      ? { '--stars-fallback': fallbackShadows[layer] }
      : undefined
  }

  return (
    <div
      data-slot="stars-background"
      data-aurora-scene={auroraScene}
      className={cn('relative size-full overflow-clip', className)}
      {...props}
    >
      <link rel="stylesheet" href={starsCss} precedence="default" />
      <div className="stars hidden dark:block" aria-hidden="true">
        <div className="stars-dots stars-far" style={dotsStyle('far')} />
        <Drift>
          <div
            className="stars-dots stars-layer stars-layer-small"
            style={dotsStyle('small')}
          />
          <div
            className="stars-dots stars-layer stars-layer-medium"
            style={dotsStyle('medium')}
          />
          <div
            className="stars-dots stars-layer stars-layer-large"
            style={dotsStyle('large')}
          />
          <div className="stars-meteor stars-meteor-early" />
          <div className="stars-meteor stars-meteor-late" />
        </Drift>
      </div>
      <div className="stars-sky" aria-hidden="true">
        <div className="stars-aurora hidden dark:max-md:block" />
        <AuroraGlow
          preset="sky"
          className="inset-x-(--inset-aurora-bleed) top-0 z-0 hidden h-(--height-aurora-sky) md:dark:block"
        />
      </div>
      <div className="stars-sky-app" aria-hidden="true">
        <AuroraGlow preset="app" className="inset-0" />
      </div>
      {children}
    </div>
  )
}

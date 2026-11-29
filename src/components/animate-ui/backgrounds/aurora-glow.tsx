import type React from 'react'
import { cn } from '~/lib/utils'
import auroraGlowCss from './aurora-glow.css?url'

type Orb = {
  centerX: string
  centerY: string
  radiusX: string
  radiusY: string
}

type Preset = {
  colours: readonly [string, string, string]
  orbs: readonly [Orb, Orb, Orb]
  className?: string
}

const PRESETS = {
  app: {
    colours: ['--aurora-yellow', '--aurora-teal', '--aurora-green'],
    orbs: [
      {
        centerX: '70%',
        centerY: '45%',
        radiusX: 'min(34rem, 66vw)',
        radiusY: 'min(26rem, 50vw)'
      },
      {
        centerX: '30%',
        centerY: '55%',
        radiusX: 'min(28rem, 55vw)',
        radiusY: 'min(22rem, 44vw)'
      },
      {
        centerX: '60%',
        centerY: '78%',
        radiusX: 'min(24rem, 48vw)',
        radiusY: 'min(16rem, 32vw)'
      }
    ]
  },
  studio: {
    colours: ['--aurora-violet', '--aurora-pink', '--aurora-teal'],
    orbs: [
      {
        centerX: '70%',
        centerY: '45%',
        radiusX: 'min(36rem, 70vw)',
        radiusY: 'min(26rem, 50vw)'
      },
      {
        centerX: '78%',
        centerY: '70%',
        radiusX: 'min(26rem, 55vw)',
        radiusY: 'min(20rem, 42vw)'
      },
      {
        centerX: '22%',
        centerY: '35%',
        radiusX: 'min(26rem, 55vw)',
        radiusY: 'min(20rem, 42vw)'
      }
    ]
  },
  platforms: {
    colours: ['--aurora-violet', '--aurora-teal', '--aurora-pink'],
    orbs: [
      { centerX: '36%', centerY: '52%', radiusX: '42%', radiusY: '46%' },
      { centerX: '66%', centerY: '42%', radiusX: '40%', radiusY: '44%' },
      { centerX: '52%', centerY: '80%', radiusX: '30%', radiusY: '26%' }
    ]
  },
  sky: {
    colours: ['--aurora-green', '--aurora-teal', '--aurora-violet'],
    orbs: [
      { centerX: '15%', centerY: '22%', radiusX: '32%', radiusY: '55%' },
      { centerX: '50%', centerY: '30%', radiusX: '30%', radiusY: '50%' },
      { centerX: '85%', centerY: '20%', radiusX: '32%', radiusY: '58%' }
    ],
    className: 'aurora-glow-sky'
  }
} as const satisfies Record<string, Preset>

const toOrbStyle = (
  { centerX, centerY, radiusX, radiusY }: Orb,
  colours: Preset['colours'],
  index: number
): React.CSSProperties => {
  const colourAt = (offset: number) => {
    return `var(${colours[(index + offset) % colours.length]})`
  }

  return {
    '--orb-center-x': centerX,
    '--orb-center-y': centerY,
    '--orb-radius-x': radiusX,
    '--orb-radius-y': radiusY,
    '--orb-main': colourAt(0),
    '--orb-second': colourAt(1),
    '--orb-third': colourAt(2)
  }
}

type AuroraGlowProps = {
  preset: keyof typeof PRESETS
  className?: string
}

export const AuroraGlow = ({ preset, className }: AuroraGlowProps) => {
  const { colours, orbs, ...rest } = PRESETS[preset] as Preset

  return (
    <>
      <link rel="stylesheet" href={auroraGlowCss} precedence="default" />
      <span
        aria-hidden="true"
        className={cn(
          'aurora-glow pointer-events-none absolute -z-10',
          rest.className,
          className
        )}
      >
        {orbs.map((orb, index) => {
          return (
            <span key={orb.centerX + orb.centerY} className="aurora-glow-depth">
              <span
                className="aurora-glow-orb"
                style={toOrbStyle(orb, colours, index)}
              >
                <span className="aurora-glow-swirl" />
              </span>
            </span>
          )
        })}
      </span>
    </>
  )
}

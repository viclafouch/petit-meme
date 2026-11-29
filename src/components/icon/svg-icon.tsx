import type React from 'react'

const SVG_ICON_VARIANTS = {
  stroke: {
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: '2',
    strokeLinecap: 'round',
    strokeLinejoin: 'round'
  },
  fill: {
    fill: 'currentColor'
  }
} as const satisfies Record<string, React.SVGProps<SVGSVGElement>>

type SvgIconProps = React.ComponentProps<'svg'> & {
  variant: keyof typeof SVG_ICON_VARIANTS
}

export const SvgIcon = ({ variant, ...props }: SvgIconProps) => {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      {...SVG_ICON_VARIANTS[variant]}
      aria-hidden
      {...props}
    />
  )
}

type FlagSvgProps = React.ComponentProps<'svg'>

export const FlagSvg = ({
  'aria-label': ariaLabel,
  ...props
}: FlagSvgProps) => {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 640 480"
      role={ariaLabel ? 'img' : undefined}
      aria-label={ariaLabel}
      aria-hidden={ariaLabel ? undefined : true}
      {...props}
    />
  )
}

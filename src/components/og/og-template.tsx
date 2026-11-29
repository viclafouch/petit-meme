import { OG_BACKGROUND_COLOR, OG_FONT_FAMILY } from '~/constants/og'
import ogLogo from './assets/og-logo.png?inline'
import willSmithFlipped from './assets/will-smith-flipped.png?inline'
import { OgBackdrop } from './og-backdrop'

type OgTemplateProps = {
  title: string
  hostname: string
  subtitle?: string
}

export const OgTemplate = ({ title, subtitle, hostname }: OgTemplateProps) => {
  return (
    <div
      tw="flex flex-col w-full h-full p-[60px] relative"
      style={{
        backgroundColor: OG_BACKGROUND_COLOR,
        fontFamily: OG_FONT_FAMILY
      }}
    >
      <OgBackdrop />
      <div tw="flex items-center">
        <img src={ogLogo} alt="" height={50} style={{ objectFit: 'contain' }} />
      </div>
      <div tw="flex flex-1 items-center">
        <div tw="flex flex-col flex-1 justify-center gap-4">
          <div
            tw="flex text-white font-bold"
            style={{
              fontSize: '64px',
              lineHeight: 1.1,
              letterSpacing: '-0.02em',
              lineClamp: 2
            }}
          >
            {title}
          </div>
          {subtitle ? (
            <div
              tw="flex text-neutral-400"
              style={{
                fontSize: '28px',
                lineHeight: 1.4,
                lineClamp: 3
              }}
            >
              {subtitle}
            </div>
          ) : null}
        </div>
        <img
          src={willSmithFlipped}
          alt=""
          width={300}
          height={300}
          tw="ml-8"
          style={{ objectFit: 'contain' }}
        />
      </div>
      <div tw="flex justify-end">
        <span tw="text-xl text-neutral-500">{hostname}</span>
      </div>
    </div>
  )
}

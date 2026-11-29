import {
  type DeviceViewport,
  SCREENSHOT_VIEWPORTS,
  type ScreenshotFormFactor,
  type ScreenshotName
} from '~/constants/pwa'

export const buildScreenshotSizes = (formFactor: ScreenshotFormFactor) => {
  const { width, height, pixelRatio } = SCREENSHOT_VIEWPORTS[formFactor]

  return `${width * pixelRatio}x${height * pixelRatio}`
}

type BuildScreenshotPathParams = {
  locale: string
  formFactor: ScreenshotFormFactor
  name: ScreenshotName
}

export const buildScreenshotPath = ({
  locale,
  formFactor,
  name
}: BuildScreenshotPathParams) => {
  return `/images/screenshots/${locale}/${formFactor}-${name}.webp`
}

export const buildSplashScreenSize = (
  { width, height, pixelRatio }: DeviceViewport,
  orientation: 'portrait' | 'landscape'
) => {
  const shortSide = width * pixelRatio
  const longSide = height * pixelRatio

  return orientation === 'portrait'
    ? `${shortSide}x${longSide}`
    : `${longSide}x${shortSide}`
}

export const buildAppQrCodePath = (locale: string) => {
  return `/images/app/qr-code-${locale}.svg`
}

export const APP_SCREEN_SIZE = { width: 393, height: 759 } as const

export type AppScreenName = 'meme' | 'home' | 'memes'

export const buildAppScreenPath = (locale: string, name: AppScreenName) => {
  return `/images/app/screens/${locale}/${name}.webp`
}

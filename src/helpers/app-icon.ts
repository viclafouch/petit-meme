import type { AppIconPurpose } from '~/constants/pwa.ts'

const APP_ICON_FILE_PREFIX = {
  any: 'android-chrome',
  maskable: 'maskable-icon'
} as const satisfies Record<AppIconPurpose, string>

export const buildAppIconSizes = (size: number) => {
  return `${size}x${size}`
}

export const buildAppIconFileName = (size: number, purpose: AppIconPurpose) => {
  return `${APP_ICON_FILE_PREFIX[purpose]}-${buildAppIconSizes(size)}.png`
}

export const buildAppIconPathname = (size: number, purpose: AppIconPurpose) => {
  return `/${buildAppIconFileName(size, purpose)}`
}

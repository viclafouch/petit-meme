import { SITE_NAME } from '~/constants/branding'

export const buildPageTitle = (title: string, siteName = SITE_NAME) => {
  return `${title} | ${siteName}`
}

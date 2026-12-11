import type { APIRequestContext } from '@playwright/test'
import { localizeUrl, type Locale } from '~/paraglide/runtime'
import { E2E_BASE_URL } from './env'

export const localizePathname = (pathname: string, locale: Locale) => {
  return localizeUrl(new URL(pathname, E2E_BASE_URL), { locale }).pathname
}

export const buildE2eUrl = (pathname: string, locale: Locale) => {
  return new URL(localizePathname(pathname, locale), E2E_BASE_URL).href
}

export const requestRedirect = async (
  request: APIRequestContext,
  pathname: string
) => {
  const response = await request.get(pathname, { maxRedirects: 0 })

  return {
    status: response.status(),
    location: new URL(response.headers().location ?? '', response.url())
  }
}

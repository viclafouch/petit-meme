import { assertIsLocale, overwriteGetLocale } from '~/paraglide/runtime'

export const documentLocale = assertIsLocale(document.documentElement.lang)

overwriteGetLocale(() => {
  return documentLocale
})

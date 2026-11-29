import { COOKIE_THEME_KEY } from '~/constants/cookie'
import { readCookie } from '~/lib/cookie'

export type Theme = 'light' | 'dark'

const DEFAULT_THEME: Theme = 'dark'

export const matchIsTheme = (value: unknown): value is Theme => {
  return value === 'light' || value === 'dark'
}

export const getStoredTheme = (): Theme => {
  const value = readCookie(COOKIE_THEME_KEY)

  return matchIsTheme(value) ? value : DEFAULT_THEME
}

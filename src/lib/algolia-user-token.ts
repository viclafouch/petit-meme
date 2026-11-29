import { createIsomorphicFn } from '@tanstack/react-start'
import { setCookie } from '@tanstack/react-start/server'
import {
  COOKIE_ALGOLIA_USER_TOKEN_KEY,
  COOKIE_ANON_ID_KEY
} from '~/constants/cookie'
import { ONE_YEAR_IN_SECONDS } from '~/constants/time'
import { createClientCookie, readCookie } from '~/lib/cookie'

const writeAlgoliaUserToken = createIsomorphicFn()
  .server((token: string) => {
    setCookie(COOKIE_ALGOLIA_USER_TOKEN_KEY, token, {
      httpOnly: false,
      secure: true,
      sameSite: 'lax',
      path: '/',
      maxAge: ONE_YEAR_IN_SECONDS
    })
  })
  .client((token: string) => {
    createClientCookie(COOKIE_ALGOLIA_USER_TOKEN_KEY, token, {
      maxAge: ONE_YEAR_IN_SECONDS
    })
  })

export const ensureAlgoliaUserToken = () => {
  const existingToken = readCookie(COOKIE_ALGOLIA_USER_TOKEN_KEY)

  if (existingToken) {
    return existingToken
  }

  const token = readCookie(COOKIE_ANON_ID_KEY) ?? crypto.randomUUID()

  writeAlgoliaUserToken(token)

  return token
}

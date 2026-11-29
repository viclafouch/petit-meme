import { createClientOnlyFn, createIsomorphicFn } from '@tanstack/react-start'
import { getCookie } from '@tanstack/react-start/server'

export const readClientCookie = createClientOnlyFn((name: string) => {
  const match = new RegExp(`(?:^|; )${name}=([^;]*)`, 'u').exec(document.cookie)

  return match?.[1]
})

export const readCookie = createIsomorphicFn()
  .server((name: string) => {
    return getCookie(name)
  })
  .client((name: string) => {
    return readClientCookie(name)
  })

type WriteClientCookieOptions = {
  maxAge: number
  sameSite?: 'Lax' | 'Strict' | 'None'
  path?: string
}

export const createClientCookie = createClientOnlyFn(
  (name: string, value: string, options: WriteClientCookieOptions) => {
    const parts = [
      `${name}=${value}`,
      `path=${options.path ?? '/'}`,
      `max-age=${options.maxAge}`,
      `SameSite=${options.sameSite ?? 'Lax'}`,
      'Secure'
    ]

    document.cookie = parts.join('; ')
  }
)

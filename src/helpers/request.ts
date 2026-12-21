import { COUNTRY_HEADER_NAME } from '@vercel/functions/headers'
import { SITE_TIME_ZONE } from '~/helpers/date'

const UNKNOWN_CLIENT_IP = 'unknown'

const TIME_ZONE_HEADER_NAME = 'x-vercel-ip-timezone'

export const extractClientIp = (headers: Headers) => {
  const realIp = headers.get('x-real-ip')

  if (realIp) {
    return realIp.trim()
  }

  const forwarded = headers.get('x-forwarded-for')

  if (forwarded) {
    const ips = forwarded.split(',')

    return ips.at(-1)?.trim() ?? UNKNOWN_CLIENT_IP
  }

  return UNKNOWN_CLIENT_IP
}

export const extractClientCountry = (headers: Headers) => {
  const country = headers.get(COUNTRY_HEADER_NAME)?.trim()

  return country ? country.toUpperCase() : undefined
}

export const extractClientTimeZone = (headers: Headers) => {
  return headers.get(TIME_ZONE_HEADER_NAME)?.trim() || SITE_TIME_ZONE
}

import { createHmac, timingSafeEqual } from 'node:crypto'
import { SECOND } from '~/constants/time'

const PATH_TOKEN_SEGMENT = /^\/bcdn_token=(?<parameters>[^/]+)(?<path>\/.*)$/u
const TOKEN_PREFIX = 'HS256-'

type SignedRequest = {
  path: string
  parameters: URLSearchParams
}

export const readSignedRequest = (url: URL): SignedRequest => {
  const pathToken = PATH_TOKEN_SEGMENT.exec(url.pathname)?.groups

  if (pathToken?.parameters === undefined || pathToken.path === undefined) {
    return { path: url.pathname, parameters: url.searchParams }
  }

  return {
    path: pathToken.path,
    parameters: new URLSearchParams(`token=${pathToken.parameters}`)
  }
}

const buildSigningData = (parameters: URLSearchParams) => {
  return [...parameters.entries()]
    .filter(([key]) => {
      return key !== 'token' && key !== 'expires'
    })
    .toSorted(([first], [second]) => {
      return first.localeCompare(second)
    })
    .map(([key, value]) => {
      return `${key}=${value}`
    })
    .join('&')
}

const matchIsSameDigest = (expected: string, received: string) => {
  const expectedBytes = Buffer.from(expected)
  const receivedBytes = Buffer.from(received)

  return (
    expectedBytes.length === receivedBytes.length &&
    timingSafeEqual(expectedBytes, receivedBytes)
  )
}

type MatchIsTokenValidParams = SignedRequest & {
  securityKey: string
}

export const matchIsTokenValid = ({
  path,
  parameters,
  securityKey
}: MatchIsTokenValidParams) => {
  const token = parameters.get('token')
  const expires = Number(parameters.get('expires'))
  const tokenPath = parameters.get('token_path')

  if (token === null || !token.startsWith(TOKEN_PREFIX)) {
    return false
  }

  if (!Number.isInteger(expires) || expires * SECOND <= Date.now()) {
    return false
  }

  if (tokenPath !== null && !path.startsWith(tokenPath)) {
    return false
  }

  const digest = createHmac('sha256', securityKey)
    .update(`${tokenPath ?? path}${expires}${buildSigningData(parameters)}`)
    .digest('base64url')

  return matchIsSameDigest(`${TOKEN_PREFIX}${digest}`, token)
}

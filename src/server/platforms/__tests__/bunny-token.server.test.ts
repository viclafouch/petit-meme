import { describe, expect, it } from 'vitest'
import { PLAYBACK_TOKEN_TTL_SECONDS } from '~/constants/bunny'
import { ONE_HOUR_IN_SECONDS } from '~/constants/time'
import {
  signVideoFileUrl,
  signVideoPlaybackUrl,
  toSharedExpiresAt
} from '~/server/platforms/bunny-token.server'

const SECURITY_KEY = 'SecurityKey'
const EXPIRES_AT = 1598024587
const TOKEN_TESTER_ORIGIN = 'https://token-tester.b-cdn.net'

describe('signVideoFileUrl', () => {
  it('should sign a single file with the Bunny advanced token', async () => {
    const signedUrl = await signVideoFileUrl({
      origin: TOKEN_TESTER_ORIGIN,
      videoId: 'abc',
      file: '300kb.jpg',
      securityKey: SECURITY_KEY,
      expiresAt: EXPIRES_AT
    })

    expect(signedUrl).toBe(
      'https://token-tester.b-cdn.net/abc/300kb.jpg?token=HS256-kHBGdFSuDoSXCrWpbKcoW7BJIyQ7UJRAS5-QJJYuAGE&expires=1598024587'
    )
  })
})

describe('signVideoPlaybackUrl', () => {
  it('should sign a directory in the path so HLS segments inherit the token', async () => {
    const signedUrl = await signVideoPlaybackUrl({
      origin: TOKEN_TESTER_ORIGIN,
      videoId: 'abc',
      file: 'playlist.m3u8',
      securityKey: SECURITY_KEY,
      expiresAt: EXPIRES_AT
    })

    expect(signedUrl).toBe(
      'https://token-tester.b-cdn.net/bcdn_token=HS256-IAfBLCYUODTlYvcX79PRxp3Wu5tNMexg1V4_XY8bgjs&token_path=%2Fabc%2F&expires=1598024587/abc/playlist.m3u8'
    )
  })
})

describe('toSharedExpiresAt', () => {
  const HOUR_START = 1_800_000_000

  it('should give every signature inside the same hour the same expiry', () => {
    expect(toSharedExpiresAt(HOUR_START + 1, PLAYBACK_TOKEN_TTL_SECONDS)).toBe(
      toSharedExpiresAt(
        HOUR_START + ONE_HOUR_IN_SECONDS - 1,
        PLAYBACK_TOKEN_TTL_SECONDS
      )
    )
  })

  it('should keep a signature valid for at least the TTL', () => {
    expect(toSharedExpiresAt(HOUR_START + 1, PLAYBACK_TOKEN_TTL_SECONDS)).toBe(
      HOUR_START + ONE_HOUR_IN_SECONDS + PLAYBACK_TOKEN_TTL_SECONDS
    )
    expect(toSharedExpiresAt(HOUR_START, PLAYBACK_TOKEN_TTL_SECONDS)).toBe(
      HOUR_START + PLAYBACK_TOKEN_TTL_SECONDS
    )
  })
})

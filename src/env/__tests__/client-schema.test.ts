import { describe, expect, it } from 'vitest'
import { clientEnvSchema } from '~/env/client-schema'

const matchIsAcceptedBunnyOrigin = (value: string) => {
  return clientEnvSchema.VITE_BUNNY_ORIGIN.safeParse(value).success
}

describe('clientEnvSchema.VITE_BUNNY_ORIGIN', () => {
  it('should accept an https origin under petit-meme.io', () => {
    expect(matchIsAcceptedBunnyOrigin('https://cdn.petit-meme.io')).toBe(true)
  })

  it('should accept the loopback e2e emulator over http', () => {
    expect(matchIsAcceptedBunnyOrigin('http://127.0.0.1:3111')).toBe(true)
  })

  it('should refuse the b-cdn.net origin of a pull zone', () => {
    expect(
      matchIsAcceptedBunnyOrigin('https://vz-56eb02b0-283.b-cdn.net')
    ).toBe(false)
  })

  it('should refuse an origin that only contains petit-meme.io', () => {
    expect(
      matchIsAcceptedBunnyOrigin('https://cdn.petit-meme.io.evil.com')
    ).toBe(false)
  })

  it('should refuse petit-meme.io over http', () => {
    expect(matchIsAcceptedBunnyOrigin('http://cdn.petit-meme.io')).toBe(false)
  })

  it('should refuse a bare hostname', () => {
    expect(matchIsAcceptedBunnyOrigin('cdn.petit-meme.io')).toBe(false)
  })

  it('should refuse an origin followed by a path', () => {
    expect(matchIsAcceptedBunnyOrigin('https://cdn.petit-meme.io/')).toBe(false)
  })
})

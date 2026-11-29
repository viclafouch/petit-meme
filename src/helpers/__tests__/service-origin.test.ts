import { describe, expect, it } from 'vitest'
import {
  toServiceHost,
  toStripeHostOptions,
  withAlgoliaOrigin
} from '~/helpers/service-origin'

describe('toServiceHost', () => {
  it('should split a loopback emulator origin', () => {
    expect(toServiceHost('http://127.0.0.1:3112')).toStrictEqual({
      protocol: 'http',
      hostname: '127.0.0.1',
      port: 3112
    })
  })

  it('should leave the port out of an https origin on its default port', () => {
    expect(toServiceHost('https://api.stripe.com')).toStrictEqual({
      protocol: 'https',
      hostname: 'api.stripe.com',
      port: undefined
    })
  })
})

describe('toStripeHostOptions', () => {
  it('should name the host the way the Stripe SDK reads it', () => {
    expect(toStripeHostOptions('http://127.0.0.1:3106')).toStrictEqual({
      protocol: 'http',
      host: '127.0.0.1',
      port: 3106
    })
  })
})

describe('withAlgoliaOrigin', () => {
  it('should leave the options alone without an origin', () => {
    expect(withAlgoliaOrigin({ maxRateLimitRetries: 0 })).toStrictEqual({
      maxRateLimitRetries: 0
    })
  })

  it('should send every Algolia API to the one origin', () => {
    expect(
      withAlgoliaOrigin({ maxRateLimitRetries: 0 }, 'http://127.0.0.1:3107')
    ).toStrictEqual({
      maxRateLimitRetries: 0,
      hosts: [
        { url: '127.0.0.1', port: 3107, protocol: 'http', accept: 'readWrite' }
      ]
    })
  })
})

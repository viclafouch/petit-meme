import { describe, expect, it } from 'vitest'
import {
  toStripeHostOptions,
  withAlgoliaOrigin
} from '~/helpers/service-origin'

describe('toStripeHostOptions', () => {
  it('should name the host the way the Stripe SDK reads it', () => {
    expect(toStripeHostOptions('http://127.0.0.1:3106')).toStrictEqual({
      protocol: 'http',
      host: '127.0.0.1',
      port: 3106
    })
  })

  it('should leave the port out of an https origin on its default port', () => {
    expect(toStripeHostOptions('https://api.stripe.com')).toStrictEqual({
      protocol: 'https',
      host: 'api.stripe.com',
      port: undefined
    })
  })
})

describe('withAlgoliaOrigin', () => {
  it('should leave the options alone without an origin', () => {
    expect(withAlgoliaOrigin({ maxRateLimitRetries: 0 })).toStrictEqual({
      maxRateLimitRetries: 0
    })
  })

  it('should keep https and drop the default port of a remote origin', () => {
    expect(
      withAlgoliaOrigin({ maxRateLimitRetries: 0 }, 'https://search.example')
    ).toStrictEqual({
      maxRateLimitRetries: 0,
      hosts: [
        {
          url: 'search.example',
          port: undefined,
          protocol: 'https',
          accept: 'readWrite'
        },
        {
          url: 'search.example',
          port: undefined,
          protocol: 'https',
          accept: 'readWrite'
        }
      ]
    })
  })

  it('should try the one origin twice, as Algolia retries a network error on its next host', () => {
    const emulatorHost = {
      url: '127.0.0.1',
      port: 3107,
      protocol: 'http',
      accept: 'readWrite'
    }

    expect(
      withAlgoliaOrigin({ maxRateLimitRetries: 0 }, 'http://127.0.0.1:3107')
    ).toStrictEqual({
      maxRateLimitRetries: 0,
      hosts: [emulatorHost, emulatorHost]
    })
  })
})

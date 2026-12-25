import { describe, expect, it } from 'vitest'
import { MEMES_SEARCH_SCHEMA } from '~/constants/meme'

describe('the search params of the library', () => {
  it('should keep a query of digits, which the router reads as a number', () => {
    const result = MEMES_SEARCH_SCHEMA.parse({ query: 67 })

    expect(result.query).toBe('67')
  })

  it('should drop a query that is neither text nor a number', () => {
    const result = MEMES_SEARCH_SCHEMA.parse({ query: ['chat', 'chien'] })

    expect(result.query).toBeUndefined()
  })
})

import { describe, expect, it } from 'vitest'
import { buildMemePathname, matchIsMemePathname } from '~/helpers/pathname'

describe('matchIsMemePathname', () => {
  it.each([buildMemePathname('meme-id'), `/en${buildMemePathname('meme-id')}`])(
    'should recognise the Meme page %s',
    (pathname) => {
      expect(matchIsMemePathname(pathname)).toBe(true)
    }
  )

  it.each([
    '/',
    '/en',
    '/reels',
    '/memes',
    '/memes/bookmarks',
    '/en/memes/ai-search',
    '/memes/search',
    '/memes/category/all',
    '/memes/meme-id/studio'
  ])('should leave out %s', (pathname) => {
    expect(matchIsMemePathname(pathname)).toBe(false)
  })
})

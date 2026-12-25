import { describe, expect, it } from 'vitest'
import { resolveLibraryFilters, resolveMemesSort } from '~/helpers/memes-sort'

describe('resolveMemesSort', () => {
  it('should keep the sort the Visitor picked', () => {
    expect(resolveMemesSort({ sort: 'new', query: 'chat' })).toBe('new')
  })

  it('should rank a searched library by relevance rather than by trend', () => {
    expect(resolveMemesSort({ sort: 'trending', query: 'chat' })).toBe(
      'relevance'
    )
  })

  it('should fall back to the trend when relevance has nothing to rank', () => {
    expect(resolveMemesSort({ sort: 'relevance' })).toBe('trending')
  })

  it('should never sort a category by trend', () => {
    expect(resolveMemesSort({ sort: 'trending', category: 'chats' })).toBe(
      'popular'
    )
  })
})

describe('resolveLibraryFilters', () => {
  it('should read the whole library as no category', () => {
    expect(resolveLibraryFilters({ slug: 'all' })).toStrictEqual({
      query: undefined,
      category: undefined,
      sort: 'trending'
    })
  })

  it('should filter on the category of the page', () => {
    expect(
      resolveLibraryFilters({ slug: 'chats', query: 'cookie' })
    ).toStrictEqual({ query: 'cookie', category: 'chats', sort: 'relevance' })
  })
})

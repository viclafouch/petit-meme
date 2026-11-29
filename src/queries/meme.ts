import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'
import type { MemesFilters } from '~/constants/meme'
import type { ReelsCursor } from '~/constants/reels'
import {
  FIVE_MINUTES_MS,
  HOUR,
  TEN_MINUTES_MS,
  THIRTY_MINUTES_MS
} from '~/constants/time'
import type { Meme } from '~/db/generated/prisma/client'
import { resolveLibraryFilters } from '~/helpers/memes-sort'
import { lowPriorityServerFnFetch } from '~/lib/server-fn-fetch'
import {
  countRecentMemes,
  listMemes,
  listRelatedMemes,
  listTrendingMemes
} from '~/server/meme/meme-list.functions'
import {
  getMeme,
  getMemePlaybackUrl,
  getMemeWithPlaybackUrl
} from '~/server/meme/meme.functions'
import { listReels } from '~/server/meme/reels.functions'

type GetRelatedMemesQueryOptsParams = {
  memeId: Meme['id']
  title: string
}

export const listMemesQueryOpts = (filters: MemesFilters) => {
  return queryOptions({
    queryKey: [...listMemesQueryOpts.all, filters],
    queryFn: () => {
      return listMemes({ data: filters })
    },
    staleTime: FIVE_MINUTES_MS
  })
}

listMemesQueryOpts.all = ['memes-list'] as const

const listMemesPagesQueryOpts = (
  filters: Omit<MemesFilters, 'page'>,
  firstPage: number
) => {
  return infiniteQueryOptions({
    queryKey: [...listMemesPagesQueryOpts.all, filters, firstPage],
    queryFn: ({ pageParam }) => {
      return listMemes({ data: { ...filters, page: pageParam } })
    },
    initialPageParam: firstPage,
    getNextPageParam: (lastPage) => {
      return lastPage.hasNextPage ? lastPage.page + 1 : undefined
    },
    staleTime: THIRTY_MINUTES_MS,
    refetchOnWindowFocus: false
  })
}

listMemesPagesQueryOpts.all = ['memes-pages'] as const

type LibraryPagesParams = Parameters<typeof resolveLibraryFilters>[0] & {
  page?: number | undefined
}

export const listLibraryPagesQueryOpts = ({
  page,
  ...filters
}: LibraryPagesParams) => {
  return listMemesPagesQueryOpts(resolveLibraryFilters(filters), page ?? 1)
}

export const getMemePlaybackUrlQueryOpts = (memeId: Meme['id']) => {
  return queryOptions({
    queryKey: [...getMemePlaybackUrlQueryOpts.all, memeId],
    queryFn: () => {
      return getMemePlaybackUrl({ data: memeId })
    },
    staleTime: HOUR,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false
  })
}

getMemePlaybackUrlQueryOpts.all = ['meme-playback-url'] as const

export const listTrendingMemesQueryOpts = () => {
  return queryOptions({
    queryKey: [...listTrendingMemesQueryOpts.all],
    queryFn: () => {
      return listTrendingMemes()
    },
    staleTime: THIRTY_MINUTES_MS
  })
}

listTrendingMemesQueryOpts.all = ['memes', 'trending'] as const

export const getMemeQueryOpts = (memeId: Meme['id']) => {
  return queryOptions({
    queryKey: [...getMemeQueryOpts.all, memeId],
    queryFn: () => {
      return getMeme({ data: memeId })
    },
    staleTime: FIVE_MINUTES_MS
  })
}

getMemeQueryOpts.all = ['meme'] as const

export const getMemeWithPlaybackUrlQueryOpts = (memeId: Meme['id']) => {
  return queryOptions({
    ...getMemeQueryOpts(memeId),
    queryFn: async ({ client }) => {
      const { meme, playbackUrl } = await getMemeWithPlaybackUrl({
        data: memeId
      })

      client.setQueryData(
        getMemePlaybackUrlQueryOpts(memeId).queryKey,
        playbackUrl
      )

      return meme
    }
  })
}

export const countRecentMemesQueryOpts = () => {
  return queryOptions({
    queryKey: [...countRecentMemesQueryOpts.all],
    queryFn: () => {
      return countRecentMemes()
    },
    staleTime: TEN_MINUTES_MS
  })
}

countRecentMemesQueryOpts.all = ['recent-count-memes'] as const

export const listReelsQueryOpts = () => {
  return infiniteQueryOptions({
    queryKey: [...listReelsQueryOpts.all],
    queryFn: ({ pageParam }) => {
      return listReels({
        data: pageParam,
        fetch: pageParam === null ? undefined : lowPriorityServerFnFetch
      })
    },
    initialPageParam: null as ReelsCursor,
    getNextPageParam: (lastPage) => {
      return lastPage.nextCursor ?? undefined
    },
    staleTime: 'static',
    gcTime: THIRTY_MINUTES_MS,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false
  })
}

listReelsQueryOpts.all = ['reels'] as const

export const listRelatedMemesQueryOpts = ({
  memeId,
  title
}: GetRelatedMemesQueryOptsParams) => {
  return queryOptions({
    queryKey: [...listRelatedMemesQueryOpts.all, memeId, title],
    queryFn: () => {
      return listRelatedMemes({ data: { memeId, title } })
    },
    staleTime: TEN_MINUTES_MS
  })
}

listRelatedMemesQueryOpts.all = ['related-memes'] as const

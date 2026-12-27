import { preload as preloadResource } from 'react-dom'
import type { QueryClient } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { createIsomorphicFn } from '@tanstack/react-start'
import { MemeStatus } from '~/db/generated/prisma/enums'
import {
  BUNNY_IMAGES_ORIGIN,
  BUNNY_ORIGIN,
  buildVideoFirstFrameUrl
} from '~/lib/bunny-public-urls'
import { buildMemeSeo, withLinks } from '~/lib/seo/meta'
import { renderJsonLdScripts } from '~/lib/seo/page-json-ld'
import { warmVideoStream } from '~/lib/video'
import {
  getMemePlaybackUrlQueryOpts,
  getMemeQueryOpts,
  getMemeWithPlaybackUrlQueryOpts,
  listRelatedMemesQueryOpts
} from '~/queries/meme'
import { getMemeJsonLd } from '~/routes/_public__root/memes/-lib/meme-json-ld'
import { readSeenMemeIds } from '~/routes/_public__root/memes/-lib/seen-memes'
import { markdownMiddleware } from '~/server/seo/markdown.middleware'
import { MemePage } from './-components/meme-page'
import memePageCss from './-components/meme-page.css?url'

type MemeLoaderParams = {
  queryClient: QueryClient
  memeId: string
  isPreload: boolean
}

const warmPlayback = async ({
  queryClient,
  memeId,
  isPreload
}: MemeLoaderParams) => {
  const playbackUrl = await queryClient.query(
    getMemePlaybackUrlQueryOpts(memeId)
  )

  if (isPreload) {
    warmVideoStream(playbackUrl)
  }
}

const queryMeme = createIsomorphicFn()
  .server(({ queryClient, memeId }: MemeLoaderParams) => {
    return queryClient.query({
      ...getMemeQueryOpts(memeId),
      staleTime: 'static'
    })
  })
  .client(async ({ queryClient, memeId, isPreload }: MemeLoaderParams) => {
    const meme = await queryClient.query({
      ...getMemeWithPlaybackUrlQueryOpts(memeId),
      staleTime: 'static'
    })

    preloadResource(buildVideoFirstFrameUrl(meme.video.bunnyId), {
      as: 'image',
      fetchPriority: 'high'
    })

    void Promise.allSettled([warmPlayback({ queryClient, memeId, isPreload })])

    return meme
  })

const buildMemePageLinks = () => {
  return [
    { rel: 'stylesheet', href: memePageCss },
    {
      rel: 'preconnect',
      href: BUNNY_IMAGES_ORIGIN
    },
    {
      rel: 'preconnect',
      href: BUNNY_ORIGIN,
      crossOrigin: 'anonymous' as const
    }
  ]
}

export const Route = createFileRoute('/_public__root/memes/$memeId')({
  server: { middleware: [markdownMiddleware] },
  staticData: { auroraScene: 'meme' },
  component: MemePage,
  pendingMs: 1000,
  loader: async ({ params, context, preload, location }) => {
    const meme = await queryMeme({
      queryClient: context.queryClient,
      memeId: params.memeId,
      isPreload: preload
    })

    if (!preload) {
      void Promise.allSettled([
        context.queryClient.query(listRelatedMemesQueryOpts(meme.id))
      ])
    }

    const jsonLd =
      meme.status === MemeStatus.PUBLISHED ? await getMemeJsonLd(meme) : null

    return {
      meme,
      jsonLd,
      seenMemeIds: readSeenMemeIds(location.state)
    }
  },
  scripts: renderJsonLdScripts,
  head: ({ loaderData, match }) => {
    if (loaderData?.meme) {
      return withLinks(
        buildMemeSeo(loaderData.meme, {
          pathname: match.pathname,
          noindex: loaderData.meme.status !== MemeStatus.PUBLISHED
        }),
        ...buildMemePageLinks()
      )
    }

    return { links: buildMemePageLinks() }
  }
})

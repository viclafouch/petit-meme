import { z } from 'zod'
import { HTTP_STATUS } from '~/constants/http'
import { MAX_SIZE_MEME_IN_BYTES } from '~/constants/meme'
import { MINUTE, ONE_DAY_IN_SECONDS } from '~/constants/time'
import { serverEnv } from '~/env/server.server'
import { formatMegabytes } from '~/helpers/number'
import {
  buildAccountlessTweetUrl,
  extractTweetIdFromUrl
} from '~/helpers/tweet-url'
import {
  TWEET_VIDEO_SCHEMA,
  type TweetVideo,
  type TweetVideoOrigin
} from '~/helpers/tweet-videos'
import { logger } from '~/lib/logger'
import { baseLocale } from '~/paraglide/runtime'
import {
  fetchThroughRuntimeCache,
  openRuntimeCache
} from '~/server/platforms/vercel-runtime-cache.server'

const X_API_URL = 'https://api.x.com/2'

const X_REQUEST_TIMEOUT_MS = 15_000

const X_VIDEO_TYPES = new Set(['video', 'animated_gif'])
const X_PHOTO_KEY_PREFIX = '3_'
const X_MAX_TWEETS_PER_READ = 3

const X_MEDIA_QUERY = {
  expansions: 'attachments.media_keys,article.media_entities',
  'media.fields': 'type,duration_ms,preview_image_url,variants'
}

const X_TWEET_QUERY = {
  expansions: 'referenced_tweets.id',
  'tweet.fields': 'attachments,article,referenced_tweets'
}

const X_POST_SCHEMA = z.object({
  id: z.string(),
  attachments: z
    .object({
      media_keys: z.array(z.string()).nullish(),
      media_source_tweet_id: z.array(z.string()).nullish()
    })
    .optional(),
  article: z
    .object({ media_entities: z.array(z.string()).nullish() })
    .optional(),
  referenced_tweets: z
    .array(z.object({ id: z.string(), type: z.string() }))
    .optional()
})

const X_MEDIA_SCHEMA = z.object({
  media_key: z.string(),
  type: z.string(),
  duration_ms: z.number().optional(),
  preview_image_url: z.url().optional(),
  variants: z
    .array(
      z.object({
        url: z.url().nullish(),
        content_type: z.string().nullish(),
        bit_rate: z.number().nullish()
      })
    )
    .optional()
})

const X_POST_RESPONSE_SCHEMA = z.object({
  data: X_POST_SCHEMA.optional(),
  includes: z
    .object({
      media: z.array(X_MEDIA_SCHEMA).optional(),
      tweets: z.array(X_POST_SCHEMA).optional()
    })
    .optional()
})

type XPost = z.infer<typeof X_POST_SCHEMA>
type XMedia = z.infer<typeof X_MEDIA_SCHEMA>

const TWEET_ERROR_MESSAGES = {
  'not-found': 'Ce tweet est supprimé, ou son compte est privé ou suspendu',
  'no-video':
    'Aucune vidéo dans ce tweet, ni dans celui qu’il cite ou auquel il répond',
  'over-budget':
    'Le budget X du mois est atteint. Passe par un fichier en attendant',
  'no-credit': 'Le crédit de l’API X est épuisé, recharge-le sur console.x.com',
  refused: 'X refuse la clé de l’API, vérifie-la sur console.x.com',
  'rate-limited': 'X reçoit trop de demandes, réessaie dans quelques minutes',
  unavailable: 'X ne répond pas, réessaie dans un instant',
  'video-too-large': `Toutes les versions de cette vidéo dépassent ${formatMegabytes(MAX_SIZE_MEME_IN_BYTES, baseLocale)}`,
  'video-unavailable': 'X ne donne pas le fichier de cette vidéo',
  'already-imported': 'Cette vidéo est déjà dans la librairie'
} as const satisfies Record<string, string>

type TweetErrorReason = keyof typeof TWEET_ERROR_MESSAGES

export class TweetError extends Error {
  override name = 'TweetError'
  reason: TweetErrorReason

  constructor(reason: TweetErrorReason, options?: ErrorOptions) {
    super(TWEET_ERROR_MESSAGES[reason], options)

    this.reason = reason
  }
}

const REASON_BY_STATUS = new Map<number, TweetErrorReason>([
  [HTTP_STATUS.UNAUTHORIZED, 'refused'],
  [HTTP_STATUS.PAYMENT_REQUIRED, 'no-credit'],
  [HTTP_STATUS.FORBIDDEN, 'refused'],
  [HTTP_STATUS.NOT_FOUND, 'not-found'],
  [HTTP_STATUS.TOO_MANY_REQUESTS, 'rate-limited']
])

const requestTweet = async (tweetId: string, query: Record<string, string>) => {
  const url = new URL(`${X_API_URL}/tweets/${tweetId}`)
  url.search = String(new URLSearchParams(query))

  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${serverEnv.X_API_BEARER_TOKEN}` },
    signal: AbortSignal.timeout(X_REQUEST_TIMEOUT_MS)
  })

  if (!response.ok) {
    logger.error(
      { tweetId, status: response.status, body: await response.text() },
      'The X API refused a request'
    )

    throw new TweetError(REASON_BY_STATUS.get(response.status) ?? 'unavailable')
  }

  return X_POST_RESPONSE_SCHEMA.parse(await response.json())
}

const fetchTweet = async (tweetId: string, query: Record<string, string>) => {
  try {
    return await requestTweet(tweetId, query)
  } catch (error) {
    throw error instanceof TweetError
      ? error
      : new TweetError('unavailable', { cause: error })
  }
}

const listMediaKeys = ({ attachments, article }: XPost) => {
  return [
    ...(attachments?.media_keys ?? []),
    ...(article?.media_entities ?? [])
  ]
}

const matchHoldsVideo = (post: XPost) => {
  return listMediaKeys(post).some((mediaKey) => {
    return !mediaKey.startsWith(X_PHOTO_KEY_PREFIX)
  })
}

type VideoSource = {
  post: XPost
  origin: TweetVideoOrigin
}

const findVideoSources = (
  post: XPost,
  referencedPosts: readonly XPost[]
): VideoSource[] => {
  const listReferenced = (
    types: readonly string[],
    origin: TweetVideoOrigin
  ): VideoSource[] => {
    return (post.referenced_tweets ?? []).flatMap(({ id, type }) => {
      const referencedPost = referencedPosts.find((candidate) => {
        return candidate.id === id
      })
      const isReused = post.attachments?.media_source_tweet_id?.includes(id)

      return types.includes(type) &&
        referencedPost !== undefined &&
        !isReused &&
        matchHoldsVideo(referencedPost)
        ? [{ post: referencedPost, origin }]
        : []
    })
  }

  const sources = [
    ...(matchHoldsVideo(post) ? [{ post, origin: 'own' as const }] : []),
    ...listReferenced(['quoted', 'retweeted'], 'quoted')
  ]

  return sources.length > 0 ? sources : listReferenced(['replied_to'], 'parent')
}

type ToTweetVideosParams = VideoSource & {
  mediaByKey: Map<string, XMedia>
}

const toTweetVideos = ({
  post,
  mediaByKey,
  origin
}: ToTweetVideosParams): TweetVideo[] => {
  const media = listMediaKeys(post).flatMap((mediaKey, index) => {
    const item = mediaByKey.get(mediaKey)

    return item !== undefined && X_VIDEO_TYPES.has(item.type)
      ? [{ ...item, position: index + 1 }]
      : []
  })
  const isAlone = media.length === 1
  const tweetUrl = buildAccountlessTweetUrl(post.id)

  return media.map((item) => {
    return {
      url: isAlone ? tweetUrl : `${tweetUrl}/video/${item.position}`,
      tweetId: post.id,
      position: item.position,
      origin,
      sourceTweetId: isAlone
        ? (post.attachments?.media_source_tweet_id?.[0] ?? null)
        : null,
      posterUrl: item.preview_image_url ?? null,
      durationMs: item.duration_ms ?? null,
      files: (item.variants ?? []).flatMap((variant) => {
        return variant.url && variant.content_type === 'video/mp4'
          ? [{ url: variant.url, bitRate: variant.bit_rate ?? 0 }]
          : []
      })
    }
  })
}

type PayForObjects = (count: number) => Promise<void>

const readTweetVideos = async (
  tweetId: string,
  payForObjects: PayForObjects
): Promise<TweetVideo[]> => {
  await payForObjects(X_MAX_TWEETS_PER_READ)
  const { data: post, includes } = await fetchTweet(tweetId, X_TWEET_QUERY)

  if (post === undefined) {
    throw new TweetError('not-found')
  }

  const sources = findVideoSources(post, includes?.tweets ?? [])

  if (sources.length === 0) {
    return []
  }

  const mediaCount = sources.reduce((count, source) => {
    return count + listMediaKeys(source.post).length
  }, 0)
  const readTweetsCount = 1 + (includes?.tweets?.length ?? 0)
  const prepaidCount = X_MAX_TWEETS_PER_READ - readTweetsCount

  await payForObjects(Math.max(sources.length + mediaCount - prepaidCount, 0))
  const expansions = await Promise.all(
    sources.map((source) => {
      return fetchTweet(source.post.id, X_MEDIA_QUERY)
    })
  )

  if (
    expansions.some(({ data }) => {
      return data === undefined
    })
  ) {
    throw new TweetError('not-found')
  }

  const mediaByKey = new Map(
    expansions
      .flatMap((expansion) => {
        return expansion.includes?.media ?? []
      })
      .map((media) => {
        return [media.media_key, media]
      })
  )

  return sources.flatMap((source) => {
    return toTweetVideos({ ...source, mediaByKey })
  })
}

type ListTweetVideosParams = {
  tweetUrl: string
  payForObjects: PayForObjects
}

export const listTweetVideos = async ({
  tweetUrl,
  payForObjects
}: ListTweetVideosParams) => {
  const tweetId = extractTweetIdFromUrl(tweetUrl)

  if (tweetId === null) {
    throw new TweetError('not-found')
  }

  const videos = await fetchThroughRuntimeCache({
    cache: openRuntimeCache('x-tweet-videos'),
    key: tweetId,
    schema: z.array(TWEET_VIDEO_SCHEMA),
    fetchFresh: () => {
      return readTweetVideos(tweetId, payForObjects)
    },
    toOptions: () => {
      return { ttl: ONE_DAY_IN_SECONDS }
    }
  })

  if (videos.length === 0) {
    throw new TweetError('no-video')
  }

  return videos
}

const VIDEO_DOWNLOAD_TIMEOUT_MS = MINUTE

const readFileSize = async (url: string) => {
  const response = await fetch(url, {
    method: 'HEAD',
    signal: AbortSignal.timeout(X_REQUEST_TIMEOUT_MS)
  })
  const size = Number(response.headers.get('Content-Length'))

  return response.ok && size > 0 ? size : null
}

const findBestFile = async ({ files }: Pick<TweetVideo, 'files'>) => {
  const sizedFiles = await Promise.all(
    files.map(async (file) => {
      return { ...file, size: await readFileSize(file.url) }
    })
  )
  const knownFiles = sizedFiles.filter(({ size }) => {
    return size !== null
  })

  if (knownFiles.length === 0) {
    throw new TweetError('video-unavailable')
  }

  const [bestFile] = knownFiles
    .filter(({ size }) => {
      return size !== null && size <= MAX_SIZE_MEME_IN_BYTES
    })
    .toSorted((fileA, fileB) => {
      return fileB.bitRate - fileA.bitRate
    })

  if (bestFile === undefined) {
    throw new TweetError('video-too-large')
  }

  return bestFile
}

export const fetchTweetVideo = async (video: Pick<TweetVideo, 'files'>) => {
  try {
    const { url } = await findBestFile(video)
    const response = await fetch(url, {
      signal: AbortSignal.timeout(VIDEO_DOWNLOAD_TIMEOUT_MS)
    })

    if (!response.ok) {
      throw new TweetError('video-unavailable')
    }

    return await response.blob()
  } catch (error) {
    throw error instanceof TweetError
      ? error
      : new TweetError('video-unavailable', { cause: error })
  }
}

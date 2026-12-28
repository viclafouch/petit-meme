import { randomInt } from 'node:crypto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { HTTP_STATUS } from '~/constants/http'
import { MAX_SIZE_MEME_IN_BYTES } from '~/constants/meme'
import { extractTweetIdFromUrl } from '~/helpers/tweet-url'
import {
  fetchTweetVideo,
  listTweetVideos,
  TweetError
} from '~/server/platforms/twitter.server'

vi.mock(import('~/lib/logger'), async (importOriginal) => {
  const original = await importOriginal()
  original.logger.level = 'silent'

  return original
})

const PHOTO = { media_key: '3_1', type: 'photo' }
const VIDEO = buildMedia('13_1')
const OTHER_VIDEO = buildMedia('13_2')
const GIF = {
  ...buildMedia('16_1'),
  type: 'animated_gif',
  duration_ms: undefined
}

function buildMedia(mediaKey: string) {
  return {
    media_key: mediaKey,
    type: 'video',
    duration_ms: 22_221,
    preview_image_url: `https://pbs.twimg.com/${mediaKey}.jpg`,
    variants: [
      {
        bit_rate: 288_000,
        content_type: 'video/mp4',
        url: `https://video.twimg.com/${mediaKey}/small.mp4`
      },
      {
        bit_rate: 2_176_000,
        content_type: 'video/mp4',
        url: `https://video.twimg.com/${mediaKey}/large.mp4`
      },
      {
        content_type: 'application/x-mpegURL',
        url: `https://video.twimg.com/${mediaKey}/list.m3u8`
      }
    ]
  }
}

const readUrl = (input: Parameters<typeof fetch>[0]) => {
  return new Request(input).url
}

type StubXParams = {
  post: object
  status?: number
}

const stubX = ({ post, status = HTTP_STATUS.OK }: StubXParams) => {
  const fetchX = vi.fn<typeof fetch>(async () => {
    return Response.json(post, { status })
  })
  vi.stubGlobal('fetch', fetchX)

  return fetchX
}

const PREPAID_TWEETS = 3
const HIGHEST_TWEET_ID = 1_000_000_000

const buildTweetUrl = () => {
  return `https://x.com/i/status/${randomInt(HIGHEST_TWEET_ID)}`
}

const stubFileSizes = (sizes: Record<string, number>) => {
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (input, init) => {
      const url = readUrl(input)

      return new Response(init?.method === 'HEAD' ? null : url, {
        headers: { 'Content-Length': String(sizes[url]) }
      })
    })
  )
}

describe('listTweetVideos', () => {
  let tweetUrl: string

  const buildPost = (fields: object) => {
    return { id: extractTweetIdFromUrl(tweetUrl), ...fields }
  }

  const payForObjects = vi.fn<(count: number) => Promise<void>>()

  const listVideos = (url: string) => {
    return listTweetVideos({ tweetUrl: url, payForObjects })
  }

  const readVideos = async () => {
    const videos = await listVideos(tweetUrl)

    return videos.map(({ url, origin }) => {
      return [origin, url]
    })
  }

  beforeEach(() => {
    payForObjects.mockReset().mockResolvedValue()
    tweetUrl = buildTweetUrl()
  })

  it('should keep the address of the tweet for its only video', async () => {
    stubX({
      post: {
        data: buildPost({ attachments: { media_keys: ['3_1', '13_1'] } }),
        includes: { media: [PHOTO, VIDEO] }
      }
    })

    expect(await readVideos()).toStrictEqual([['own', tweetUrl]])
  })

  it('should number several videos by their place among the media', async () => {
    stubX({
      post: {
        data: buildPost({
          attachments: { media_keys: ['3_1', '13_1', '13_2'] }
        }),
        includes: { media: [OTHER_VIDEO, PHOTO, VIDEO] }
      }
    })

    expect(await readVideos()).toStrictEqual([
      ['own', `${tweetUrl}/video/2`],
      ['own', `${tweetUrl}/video/3`]
    ])
  })

  it('should add the video of the quoted tweet, under its own address', async () => {
    stubX({
      post: {
        data: buildPost({
          attachments: { media_keys: ['13_1'] },
          referenced_tweets: [{ id: '7', type: 'quoted' }]
        }),
        includes: {
          media: [VIDEO, OTHER_VIDEO],
          tweets: [{ id: '7', attachments: { media_keys: ['13_2'] } }]
        }
      }
    })

    expect(await readVideos()).toStrictEqual([
      ['own', tweetUrl],
      ['quoted', 'https://x.com/i/status/7']
    ])
  })

  it('should give the same address to a video, whatever the account in the link', async () => {
    stubX({
      post: {
        data: buildPost({ attachments: { media_keys: ['13_1'] } }),
        includes: { media: [VIDEO] }
      }
    })
    const [video] = await listVideos(
      tweetUrl.replace('/i/', '/renamed_account/')
    )

    expect(video?.url).toBe(tweetUrl)
  })

  it('should not give twice a video reused from the tweet it quotes', async () => {
    stubX({
      post: {
        data: buildPost({
          attachments: { media_keys: ['13_1'], media_source_tweet_id: ['7'] },
          referenced_tweets: [{ id: '7', type: 'quoted' }]
        }),
        includes: {
          media: [VIDEO],
          tweets: [{ id: '7', attachments: { media_keys: ['13_1'] } }]
        }
      }
    })

    expect(await readVideos()).toStrictEqual([['own', tweetUrl]])
  })

  it('should fall back on the tweet it answers only without a video of its own', async () => {
    const parent = { id: '7', attachments: { media_keys: ['13_2'] } }
    const reply = { referenced_tweets: [{ id: '7', type: 'replied_to' }] }
    const includes = { media: [VIDEO, OTHER_VIDEO], tweets: [parent] }

    stubX({ post: { data: buildPost(reply), includes } })
    const withoutVideo = await readVideos()

    tweetUrl = buildTweetUrl()
    stubX({
      post: {
        data: buildPost({ ...reply, attachments: { media_keys: ['13_1'] } }),
        includes
      }
    })

    expect(withoutVideo).toStrictEqual([['parent', 'https://x.com/i/status/7']])
    expect(await readVideos()).toStrictEqual([['own', tweetUrl]])
  })

  it('should find the video inside an article', async () => {
    stubX({
      post: {
        data: buildPost({ article: { media_entities: ['3_1', '13_1'] } }),
        includes: { media: [PHOTO, VIDEO] }
      }
    })

    expect(await readVideos()).toStrictEqual([['own', tweetUrl]])
  })

  it('should take a GIF, which has no duration', async () => {
    stubX({
      post: {
        data: buildPost({ attachments: { media_keys: ['16_1'] } }),
        includes: { media: [GIF] }
      }
    })

    expect(await listVideos(tweetUrl)).toMatchObject([
      { url: tweetUrl, durationMs: null }
    ])
  })

  it('should refuse a tweet without any video', async () => {
    stubX({
      post: {
        data: buildPost({
          attachments: { media_keys: ['3_1'] },
          referenced_tweets: [{ id: '7', type: 'quoted' }]
        }),
        includes: { media: [PHOTO] }
      }
    })

    await expect(listVideos(tweetUrl)).rejects.toMatchObject({
      reason: 'no-video'
    })
  })

  it('should tell a deleted or private tweet, which X answers with a 200', async () => {
    stubX({ post: { errors: [{ title: 'Not Found Error' }] } })

    await expect(listVideos(tweetUrl)).rejects.toMatchObject({
      reason: 'not-found'
    })
  })

  it.each([
    [HTTP_STATUS.UNAUTHORIZED, 'refused'],
    [HTTP_STATUS.PAYMENT_REQUIRED, 'no-credit'],
    [HTTP_STATUS.TOO_MANY_REQUESTS, 'rate-limited'],
    [HTTP_STATUS.SERVICE_UNAVAILABLE, 'unavailable']
  ])('should read a %i as %s', async (status, reason) => {
    stubX({ post: {}, status })

    await expect(listVideos(tweetUrl)).rejects.toMatchObject({ reason })
  })

  describe('given that X bills each tweet and each media', () => {
    it('should pay the tweets, then every media of those that hold a video', async () => {
      stubX({
        post: {
          data: buildPost({
            attachments: { media_keys: ['3_1', '13_1'] },
            referenced_tweets: [{ id: '7', type: 'quoted' }]
          }),
          includes: {
            media: [PHOTO, VIDEO],
            tweets: [{ id: '7', attachments: { media_keys: ['3_7', '3_8'] } }]
          }
        }
      })
      await readVideos()

      expect(payForObjects.mock.calls.flat()).toStrictEqual([PREPAID_TWEETS, 2])
    })

    it('should not pay the media of a tweet that holds no video', async () => {
      stubX({
        post: { data: buildPost({ attachments: { media_keys: ['3_1'] } }) }
      })

      await expect(listVideos(tweetUrl)).rejects.toMatchObject({
        reason: 'no-video'
      })
      expect(payForObjects.mock.calls.flat()).toStrictEqual([PREPAID_TWEETS])
    })

    it('should pay the three tweets of a reply that also quotes', async () => {
      stubX({
        post: {
          data: buildPost({
            referenced_tweets: [
              { id: '7', type: 'replied_to' },
              { id: '8', type: 'quoted' }
            ]
          }),
          includes: {
            media: [VIDEO],
            tweets: [
              { id: '7', attachments: { media_keys: ['13_1'] } },
              { id: '8', attachments: { media_keys: ['13_1'] } }
            ]
          }
        }
      })
      await readVideos()

      expect(payForObjects.mock.calls.flat()).toStrictEqual([PREPAID_TWEETS, 2])
    })

    it('should ask X nothing when the payment is refused', async () => {
      const fetchX = stubX({ post: {} })
      payForObjects.mockRejectedValue(new TweetError('over-budget'))

      await expect(listVideos(tweetUrl)).rejects.toMatchObject({
        reason: 'over-budget'
      })
      expect(fetchX).not.toHaveBeenCalled()
    })

    it('should pay once for a tweet read twice', async () => {
      stubX({
        post: {
          data: buildPost({ attachments: { media_keys: ['13_1'] } }),
          includes: { media: [VIDEO] }
        }
      })
      await listVideos(tweetUrl)
      await listVideos(`${tweetUrl}?s=20`)

      expect(payForObjects.mock.calls.flat()).toStrictEqual([PREPAID_TWEETS, 0])
    })
  })
})

describe('fetchTweetVideo', () => {
  const FILES = [
    { url: 'https://video.twimg.com/small.mp4', bitRate: 288_000 },
    { url: 'https://video.twimg.com/large.mp4', bitRate: 2_176_000 }
  ]

  it.each([
    ['the sharpest file', MAX_SIZE_MEME_IN_BYTES, FILES[1]?.url],
    ['a lighter file', MAX_SIZE_MEME_IN_BYTES + 1, FILES[0]?.url]
  ])('should fetch %s that fits', async (_, largeSize, expectedUrl) => {
    stubFileSizes({
      'https://video.twimg.com/small.mp4': 1,
      'https://video.twimg.com/large.mp4': largeSize
    })

    const video = await fetchTweetVideo({ files: FILES })

    expect(await video.text()).toBe(expectedUrl)
  })

  it('should refuse a video whose every file is too large', async () => {
    stubFileSizes({
      'https://video.twimg.com/small.mp4': MAX_SIZE_MEME_IN_BYTES + 1,
      'https://video.twimg.com/large.mp4': MAX_SIZE_MEME_IN_BYTES + 2
    })

    await expect(fetchTweetVideo({ files: FILES })).rejects.toMatchObject({
      reason: 'video-too-large'
    })
  })
})

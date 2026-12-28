import { readFile } from 'node:fs/promises'
import { http, HttpResponse } from 'msw/http'

const TOO_LARGE_IN_BYTES = 17_000_000

const VIDEO_FILE = new URL('bunny/fixture/files/original.mp4', import.meta.url)

const buildPoster = (mediaKey: string) => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="hsl(${mediaKey.length * mediaKey.charCodeAt(mediaKey.length - 1)} 60% 45%)"/></svg>`

  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

const buildVideo = (mediaKey: string) => {
  return {
    media_key: mediaKey,
    type: 'video',
    duration_ms: 22_221,
    preview_image_url: buildPoster(mediaKey),
    variants: [
      {
        content_type: 'application/x-mpegURL',
        url: `https://video.twimg.com/${mediaKey}/list.m3u8`
      },
      {
        bit_rate: 832_000,
        content_type: 'video/mp4',
        url: `https://video.twimg.com/${mediaKey}/360p.mp4`
      }
    ]
  }
}

const PHOTO = { media_key: '3_1', type: 'photo' }

export const E2E_TWEETS_URL_PREFIX = 'https://x.com/i/status/9'

const buildTweetUrl = (id: string) => {
  return `https://x.com/i/status/${id}`
}

export const E2E_TWEETS = {
  oneVideo: buildTweetUrl('9001'),
  photoAndVideos: buildTweetUrl('9002'),
  quote: buildTweetUrl('9003'),
  oneTooLarge: buildTweetUrl('9004'),
  photoOnly: buildTweetUrl('9005'),
  proposed: buildTweetUrl('9006'),
  partlyImported: buildTweetUrl('9007'),
  neverRead: buildTweetUrl('9008'),
  deleted: buildTweetUrl('9099')
}

export const E2E_QUOTED_TWEET_URL = 'https://x.com/i/status/9100'

const POSTS = new Map<string, object>([
  [
    '9001',
    {
      data: { id: '9001', attachments: { media_keys: ['13_11'] } },
      includes: { media: [buildVideo('13_11')] }
    }
  ],
  [
    '9002',
    {
      data: {
        id: '9002',
        attachments: { media_keys: ['3_1', '13_21', '13_22', '13_23'] }
      },
      includes: {
        media: [
          PHOTO,
          buildVideo('13_21'),
          buildVideo('13_22'),
          buildVideo('13_23')
        ]
      }
    }
  ],
  [
    '9003',
    {
      data: {
        id: '9003',
        referenced_tweets: [{ id: '9100', type: 'quoted' }]
      },
      includes: {
        media: [buildVideo('13_31')],
        tweets: [{ id: '9100', attachments: { media_keys: ['13_31'] } }]
      }
    }
  ],
  [
    '9100',
    {
      data: { id: '9100', attachments: { media_keys: ['13_31'] } },
      includes: { media: [buildVideo('13_31')] }
    }
  ],
  [
    '9004',
    {
      data: {
        id: '9004',
        attachments: { media_keys: ['13_41', '13_too_large'] }
      },
      includes: { media: [buildVideo('13_41'), buildVideo('13_too_large')] }
    }
  ],
  [
    '9005',
    {
      data: { id: '9005', attachments: { media_keys: ['3_1'] } },
      includes: { media: [PHOTO] }
    }
  ],
  [
    '9006',
    {
      data: { id: '9006', attachments: { media_keys: ['13_61', '13_62'] } },
      includes: { media: [buildVideo('13_61'), buildVideo('13_62')] }
    }
  ],
  [
    '9007',
    {
      data: { id: '9007', attachments: { media_keys: ['13_71', '13_72'] } },
      includes: { media: [buildVideo('13_71'), buildVideo('13_72')] }
    }
  ]
])

export const X_POST_HANDLERS = [
  http.get('https://api.x.com/2/tweets/:id', ({ params }) => {
    return HttpResponse.json(
      POSTS.get(String(params.id)) ?? {
        errors: [{ title: 'Not Found Error', resource_id: params.id }]
      }
    )
  }),
  http.head('https://video.twimg.com/:mediaKey/:file', async ({ params }) => {
    const { length } = await readFile(VIDEO_FILE)
    const size =
      params.mediaKey === '13_too_large' ? TOO_LARGE_IN_BYTES : length

    return new HttpResponse(null, {
      headers: { 'Content-Length': String(size) }
    })
  }),
  http.get('https://video.twimg.com/:mediaKey/:file', async () => {
    return new HttpResponse(await readFile(VIDEO_FILE), {
      headers: { 'Content-Type': 'video/mp4' }
    })
  })
]

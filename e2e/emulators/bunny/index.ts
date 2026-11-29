import { http, HttpResponse } from 'msw/http'
import { z } from 'zod'
import { ORIGINAL_ACCESS_HEADER } from '~/constants/bunny'
import type {
  BUNNY_CREATED_VIDEO_SCHEMA,
  BUNNY_LIBRARY_VIDEOS_PAGE_SCHEMA,
  BUNNY_SUCCESS_RESPONSE_SCHEMA,
  BUNNY_VIDEO_PLAY_DATA_SCHEMA
} from '~/constants/bunny-api'
import { HTTP_STATUS } from '~/constants/http'
import { E2E_ENV } from '../../env'
import {
  answerPreflight,
  CORS_HEADERS,
  type Emulator,
  serveBytes
} from '../emulator'
import {
  type BunnyState,
  createBunnyState,
  type LibraryVideo,
  toContentType
} from './state'
import { matchIsTokenValid, readSignedRequest } from './token'

const PUBLIC_FILES = new Set(['thumbnail.jpg', 'preview.webp'])
const SERVER_ONLY_FILE = /^(?:original|play_\d+p\.mp4)$/u

const VIDEO_FILE_PATH = /^\/(?<videoId>[^/]+)\/(?<file>.+)$/u

const refuse = () => {
  return new HttpResponse(null, {
    status: HTTP_STATUS.FORBIDDEN,
    headers: CORS_HEADERS
  })
}

const notFound = () => {
  return new HttpResponse(null, {
    status: HTTP_STATUS.NOT_FOUND,
    headers: CORS_HEADERS
  })
}

const matchIsAllowed = (request: Request, file: string) => {
  if (PUBLIC_FILES.has(file)) {
    return true
  }

  const isSigned = matchIsTokenValid({
    ...readSignedRequest(new URL(request.url)),
    securityKey: E2E_ENV.BUNNY_TOKEN_AUTH_KEY
  })

  if (!SERVER_ONLY_FILE.test(file)) {
    return isSigned
  }

  return (
    isSigned &&
    request.headers.get(ORIGINAL_ACCESS_HEADER) ===
      E2E_ENV.BUNNY_ORIGINAL_ACCESS_KEY
  )
}

type ServeFileParams = {
  request: Request
}

const buildPullZone = (state: BunnyState): Emulator => {
  const servePullZoneFile = ({ request }: ServeFileParams) => {
    const { path } = readSignedRequest(new URL(request.url))
    const match = VIDEO_FILE_PATH.exec(path)?.groups
    const video =
      match?.videoId === undefined ? undefined : state.videos.get(match.videoId)

    if (video === undefined || match?.file === undefined) {
      return notFound()
    }

    const file = state.readVideoFile(video, match.file)

    if (file === undefined) {
      return notFound()
    }

    if (!matchIsAllowed(request, match.file)) {
      return refuse()
    }

    return serveBytes({ request, ...file, headers: CORS_HEADERS })
  }

  return {
    name: 'Bunny pull zone',
    origin: E2E_ENV.VITE_BUNNY_ORIGIN,
    handlers: [
      answerPreflight,
      http.get('*', servePullZoneFile),
      http.head('*', servePullZoneFile)
    ]
  }
}

const buildImagesPullZone = (state: BunnyState): Emulator => {
  const serveImage = ({ request }: ServeFileParams) => {
    const { pathname } = new URL(request.url)
    const file = state.storageZones
      .get(E2E_ENV.BUNNY_IMAGES_STORAGE_ZONE_NAME)
      ?.get(pathname.slice(1))

    return file === undefined
      ? notFound()
      : serveBytes({ request, ...file, headers: CORS_HEADERS })
  }

  return {
    name: 'Bunny images pull zone',
    origin: E2E_ENV.VITE_BUNNY_IMAGES_ORIGIN,
    handlers: [
      answerPreflight,
      http.get('*', serveImage),
      http.head('*', serveImage)
    ]
  }
}

const STORAGE_ZONE_KEYS = new Map([
  [E2E_ENV.BUNNY_STORAGE_ZONE_NAME, E2E_ENV.BUNNY_STORAGE_API_KEY],
  [E2E_ENV.BUNNY_IMAGES_STORAGE_ZONE_NAME, E2E_ENV.BUNNY_IMAGES_STORAGE_API_KEY]
])

const STORAGE_FILE_PATH = /^\/(?<zoneName>[^/]+)\/(?<filePath>.+)$/u

const answerStorage = (status: number, message: string) => {
  return HttpResponse.json({ HttpCode: status, Message: message }, { status })
}

const buildStorageApi = (state: BunnyState): Emulator => {
  const readStorageRequest = (request: Request) => {
    const match = STORAGE_FILE_PATH.exec(new URL(request.url).pathname)?.groups
    const zoneName = match?.zoneName ?? ''
    const zone = state.storageZones.get(zoneName)
    const isAuthorized =
      request.headers.get('AccessKey') === STORAGE_ZONE_KEYS.get(zoneName)

    return { zone, filePath: match?.filePath ?? '', isAuthorized }
  }

  return {
    name: 'Bunny Storage API',
    origin: E2E_ENV.BUNNY_STORAGE_API_ORIGIN,
    handlers: [
      http.get('*', ({ request }) => {
        const { zone, filePath, isAuthorized } = readStorageRequest(request)

        if (zone === undefined || !isAuthorized) {
          return answerStorage(HTTP_STATUS.UNAUTHORIZED, 'Unauthorized')
        }

        const file = zone.get(filePath)

        return file === undefined
          ? answerStorage(HTTP_STATUS.NOT_FOUND, 'Object Not Found')
          : serveBytes({ request, ...file })
      }),
      http.put('*', async ({ request }) => {
        const { zone, filePath, isAuthorized } = readStorageRequest(request)

        if (zone === undefined || !isAuthorized) {
          return answerStorage(HTTP_STATUS.UNAUTHORIZED, 'Unauthorized')
        }

        zone.set(filePath, {
          bytes: new Uint8Array(await request.arrayBuffer()),
          contentType: toContentType(filePath)
        })

        return answerStorage(HTTP_STATUS.CREATED, 'File uploaded.')
      }),
      http.delete('*', ({ request }) => {
        const { zone, filePath, isAuthorized } = readStorageRequest(request)

        if (zone === undefined || !isAuthorized) {
          return answerStorage(HTTP_STATUS.UNAUTHORIZED, 'Unauthorized')
        }

        return zone.delete(filePath)
          ? answerStorage(HTTP_STATUS.OK, 'File deleted successfuly.')
          : answerStorage(HTTP_STATUS.NOT_FOUND, 'Object Not Found')
      })
    ]
  }
}

const SUCCESS = { success: true } as const satisfies z.input<
  typeof BUNNY_SUCCESS_RESPONSE_SCHEMA
>

const toPlayData = (video: LibraryVideo) => {
  return {
    video: { length: video.length, width: video.width, height: video.height }
  } satisfies z.input<typeof BUNNY_VIDEO_PLAY_DATA_SCHEMA>
}

const CREATE_VIDEO_BODY_SCHEMA = z.object({ title: z.string() })

const UPDATE_VIDEO_BODY_SCHEMA = z.object({ title: z.string().optional() })

const BUNNY_DEFAULT_ITEMS_PER_PAGE = 100

const readVideoId = (params: Record<string, unknown>) => {
  return String(params.videoId)
}

const matchIsStreamApiKey = (request: Request) => {
  return request.headers.get('AccessKey') === E2E_ENV.BUNNY_ACCESS_KEY
}

const answerUnauthorizedStreamCall = () => {
  return HttpResponse.json(
    {
      success: false,
      message: 'Unauthorized',
      statusCode: HTTP_STATUS.UNAUTHORIZED
    },
    { status: HTTP_STATUS.UNAUTHORIZED }
  )
}

const buildStreamApi = (state: BunnyState): Emulator => {
  const library = `/library/${E2E_ENV.BUNNY_LIBRARY_ID}`

  const withVideo = (
    request: Request,
    videoId: string,
    answer: (video: LibraryVideo) => Response | Promise<Response>
  ) => {
    if (!matchIsStreamApiKey(request)) {
      return answerUnauthorizedStreamCall()
    }

    const video = state.videos.get(videoId)

    return video === undefined
      ? HttpResponse.json(
          {
            success: false,
            message: 'Video not found',
            statusCode: HTTP_STATUS.NOT_FOUND
          },
          { status: HTTP_STATUS.NOT_FOUND }
        )
      : answer(video)
  }

  return {
    name: 'Bunny Stream API',
    origin: E2E_ENV.BUNNY_STREAM_API_ORIGIN,
    handlers: [
      http.get(`${library}/videos`, ({ request }) => {
        if (!matchIsStreamApiKey(request)) {
          return answerUnauthorizedStreamCall()
        }

        const { searchParams } = new URL(request.url)
        const page = Number(searchParams.get('page') ?? 1)
        const itemsPerPage = Number(
          searchParams.get('itemsPerPage') ?? BUNNY_DEFAULT_ITEMS_PER_PAGE
        )
        const videos = [...state.videos.values()]

        return HttpResponse.json({
          totalItems: videos.length,
          items: videos
            .slice((page - 1) * itemsPerPage, page * itemsPerPage)
            .map(({ guid, width, height }) => {
              return { guid, width, height }
            })
        } satisfies z.input<typeof BUNNY_LIBRARY_VIDEOS_PAGE_SCHEMA>)
      }),
      http.post(`${library}/videos`, async ({ request }) => {
        if (!matchIsStreamApiKey(request)) {
          return answerUnauthorizedStreamCall()
        }

        const { title } = CREATE_VIDEO_BODY_SCHEMA.parse(await request.json())
        const guid = crypto.randomUUID()
        state.videos.set(guid, {
          guid,
          title,
          width: 0,
          height: 0,
          length: 0,
          original: null
        })

        return HttpResponse.json({ guid, title } satisfies z.input<
          typeof BUNNY_CREATED_VIDEO_SCHEMA
        > & { title: string })
      }),
      http.get(`${library}/videos/:videoId/play`, ({ request, params }) => {
        return withVideo(request, readVideoId(params), (video) => {
          return HttpResponse.json(toPlayData(video))
        })
      }),
      http.put(`${library}/videos/:videoId`, ({ request, params }) => {
        return withVideo(request, readVideoId(params), async (video) => {
          state.videos.set(video.guid, {
            ...video,
            original: new Uint8Array(await request.arrayBuffer())
          })

          return HttpResponse.json(SUCCESS)
        })
      }),
      http.post(`${library}/videos/:videoId`, ({ request, params }) => {
        return withVideo(request, readVideoId(params), async (video) => {
          const { title } = UPDATE_VIDEO_BODY_SCHEMA.parse(await request.json())
          state.videos.set(video.guid, {
            ...video,
            title: title ?? video.title
          })

          return HttpResponse.json(SUCCESS)
        })
      }),
      http.delete(`${library}/videos/:videoId`, ({ request, params }) => {
        return withVideo(request, readVideoId(params), (video) => {
          state.videos.delete(video.guid)

          return HttpResponse.json(SUCCESS)
        })
      })
    ]
  }
}

export const buildBunnyEmulators = async () => {
  const state = await createBunnyState({
    videoId: E2E_ENV.E2E_VIDEO_BUNNY_ID,
    filesZoneName: E2E_ENV.BUNNY_STORAGE_ZONE_NAME,
    imagesZoneName: E2E_ENV.BUNNY_IMAGES_STORAGE_ZONE_NAME
  })

  return [
    buildPullZone(state),
    buildImagesPullZone(state),
    buildStreamApi(state),
    buildStorageApi(state)
  ]
}

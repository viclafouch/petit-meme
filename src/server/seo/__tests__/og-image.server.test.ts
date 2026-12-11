import { createElement } from 'react'
import { render } from 'takumi-js'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { HTTP_STATUS } from '~/constants/http'
import { THUMBNAIL_RATIOS } from '~/constants/og'
import { captureWithFeature } from '~/lib/sentry'
import { findPublishedMeme } from '~/server/meme/published-meme.server'
import {
  renderHomeOgImage,
  renderPageOgImage,
  renderPublishedMemeOgImage,
  renderPublishedThumbnail
} from '~/server/seo/og-image.server'

vi.mock(import('~/lib/sentry'), async (importOriginal) => {
  return {
    ...(await importOriginal()),
    captureWithFeature: vi.fn<typeof captureWithFeature>()
  }
})

vi.mock(
  import('~/server/meme/published-meme.server'),
  async (importOriginal) => {
    return {
      ...(await importOriginal()),
      findPublishedMeme: vi.fn<typeof findPublishedMeme>()
    }
  }
)

const MEME_ID = 'meme-id'
const BUNNY_THUMBNAIL_URL =
  'https://cdn-test.petit-meme.io/video-guid/thumbnail.jpg'

const NOT_AN_IMAGE = new TextEncoder().encode('<html>Not found</html>')

const PNG_SIGNATURE = /^\x89PNG/u
const JPEG_SIGNATURE = /^\xFF\xD8\xFF/u
const ONE_DAY_CDN_TTL = 'max-age=86400'
const ONE_YEAR_CDN_TTL = 'max-age=31536000'

const readSignature = async (response: Response) => {
  return Buffer.from(await response.arrayBuffer()).toString('latin1')
}

const CDN_CACHED_JPEG = {
  status: HTTP_STATUS.OK,
  contentType: 'image/jpeg',
  cdnCacheControl: ONE_DAY_CDN_TTL,
  isJpeg: true
}

const readImageResponse = async (response: Response) => {
  return {
    status: response.status,
    contentType: response.headers.get('Content-Type'),
    cdnCacheControl: response.headers.get('Vercel-CDN-Cache-Control'),
    isJpeg: JPEG_SIGNATURE.test(await readSignature(response))
  }
}

const renderPortraitThumbnail = () => {
  return render(
    createElement('div', {
      style: { width: '100%', height: '100%', backgroundColor: '#e11d48' }
    }),
    { width: 720, height: 1280, format: 'jpeg' }
  )
}

const serveBunnyThumbnail = (thumbnail: Uint8Array) => {
  vi.mocked(findPublishedMeme).mockResolvedValue({
    title: 'Meme title',
    description: 'Meme description',
    contentLocale: 'FR',
    translations: [],
    video: { bunnyId: 'video-guid' }
  })

  return vi
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(new Response(Buffer.from(thumbnail)))
}

describe('the share images', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('should render a page image from the bundle, without a request', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')

    const response = await renderHomeOgImage('en')

    expect(response.status).toBe(HTTP_STATUS.OK)
    expect(response.headers.get('Content-Type')).toBe('image/png')
    expect(await readSignature(response)).toMatch(PNG_SIGNATURE)
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('should render a titled page image the CDN keeps for a year', async () => {
    const response = await renderPageOgImage({
      title: 'Reaction memes',
      subtitle: 'Every reaction meme, ready to share'
    })

    expect(response.status).toBe(HTTP_STATUS.OK)
    expect(response.headers.get('Content-Type')).toBe('image/png')
    expect(response.headers.get('Vercel-CDN-Cache-Control')).toBe(
      ONE_YEAR_CDN_TTL
    )
    expect(await readSignature(response)).toMatch(PNG_SIGNATURE)
  })

  it('should render a Meme image as a JPEG the CDN keeps for a day', async () => {
    const fetchSpy = serveBunnyThumbnail(await renderPortraitThumbnail())

    const response = await renderPublishedMemeOgImage(MEME_ID)

    expect(await readImageResponse(response)).toStrictEqual(CDN_CACHED_JPEG)
    expect(fetchSpy).toHaveBeenCalledExactlyOnceWith(
      BUNNY_THUMBNAIL_URL,
      expect.anything()
    )
  })

  it.each(THUMBNAIL_RATIOS)(
    'should render a %s video thumbnail as a JPEG the CDN keeps for a day',
    async (ratio) => {
      serveBunnyThumbnail(await renderPortraitThumbnail())

      const response = await renderPublishedThumbnail(MEME_ID, ratio)

      expect(await readImageResponse(response)).toStrictEqual(CDN_CACHED_JPEG)
    }
  )

  it('should answer a thumbnail that fails to render with a 500 the CDN never keeps', async () => {
    serveBunnyThumbnail(NOT_AN_IMAGE)

    const response = await renderPublishedMemeOgImage(MEME_ID)

    expect(response.status).toBe(HTTP_STATUS.INTERNAL_SERVER_ERROR)
    expect(response.headers.get('Vercel-CDN-Cache-Control')).toBe('no-store')
    expect(captureWithFeature).toHaveBeenCalledWith(
      expect.any(Error),
      'og-image'
    )
  })
})

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HTTP_STATUS } from '~/constants/http'
import { reloadOnStaleChunk } from '~/lib/stale-chunk-reload'

type NavigationStub = {
  sameDocument: boolean
  downloadRequest?: string | null
}

const PAGE_ORIGIN = 'https://petit-meme.test'

const PAGE_MODULE_URL = `${PAGE_ORIGIN}/assets/reels-a1b2c3.js`

const steps: string[] = []

const reload = vi.fn<() => void>(() => {
  steps.push('reload')
})

const refetch = vi.fn<(url: string) => Promise<Response>>((url) => {
  steps.push(`fetch ${url}`)

  return Promise.resolve(new Response())
})

const stubPage = () => {
  const page = new EventTarget()
  const navigation = new EventTarget()
  const storage = new Map<string, string>()

  vi.stubGlobal(
    'window',
    Object.assign(page, {
      navigation,
      location: { reload, origin: PAGE_ORIGIN }
    })
  )
  vi.stubGlobal('performance', {
    getEntriesByType: () => {
      return [
        { name: PAGE_MODULE_URL },
        { name: `${PAGE_ORIGIN}/fonts/bricolage.woff2` }
      ]
    }
  })
  vi.stubGlobal('document', {
    querySelectorAll: () => {
      return []
    }
  })
  vi.stubGlobal('fetch', refetch)
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => {
      return storage.get(key) ?? null
    },
    setItem: (key: string, value: string) => {
      storage.set(key, value)
    }
  })

  return { page, navigation }
}

const navigate = (
  navigation: EventTarget,
  { sameDocument, downloadRequest = null }: NavigationStub
) => {
  navigation.dispatchEvent(
    Object.assign(new Event('navigate'), {
      destination: { sameDocument },
      downloadRequest
    })
  )
}

const failChunkImport = (
  page: EventTarget,
  error = new TypeError('Importing a module script failed.')
) => {
  page.dispatchEvent(
    Object.assign(new Event('vite:preloadError'), { payload: error })
  )
}

const leaveUnhandled = (page: EventTarget, reason: unknown) => {
  const rejection = Object.assign(
    new Event('unhandledrejection', { cancelable: true }),
    { reason }
  )

  page.dispatchEvent(rejection)

  return rejection
}

const restoreFromBackForwardCache = (page: EventTarget) => {
  page.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }))
}

describe('reloadOnStaleChunk', () => {
  let page: EventTarget
  let navigation: EventTarget

  beforeEach(() => {
    ;({ page, navigation } = stubPage())
    reloadOnStaleChunk()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.clearAllMocks()
    steps.length = 0
  })

  it('should reload once when a chunk fails to import', async () => {
    failChunkImport(page)
    failChunkImport(page)

    await vi.waitFor(() => {
      expect(reload).toHaveBeenCalledTimes(1)
    })
  })

  it('should ask the page modules again before it reloads', async () => {
    failChunkImport(page)
    await vi.waitFor(() => {
      expect(reload).toHaveBeenCalledTimes(1)
    })

    expect(steps).toStrictEqual([`fetch ${PAGE_MODULE_URL}`, 'reload'])
  })

  it('should not reload when the import failed because the page is leaving', () => {
    navigate(navigation, { sameDocument: false })
    failChunkImport(page)

    expect(reload).not.toHaveBeenCalled()
  })

  it('should silence the import the page cancelled by leaving', () => {
    const cancelledImport = new TypeError('Importing a module script failed.')

    navigate(navigation, { sameDocument: false })
    failChunkImport(page, cancelledImport)

    expect(leaveUnhandled(page, cancelledImport).defaultPrevented).toBe(true)
  })

  it('should keep every other rejection loud while the page is leaving', () => {
    navigate(navigation, { sameDocument: false })
    failChunkImport(page)

    expect(leaveUnhandled(page, new Error('boom')).defaultPrevented).toBe(false)
  })

  it('should keep a failed import loud while the page stays', () => {
    const failedImport = new TypeError('Importing a module script failed.')

    failChunkImport(page, failedImport)

    expect(leaveUnhandled(page, failedImport).defaultPrevented).toBe(false)
  })

  it('should still reload after a client-side navigation', async () => {
    navigate(navigation, { sameDocument: true })
    failChunkImport(page)

    await vi.waitFor(() => {
      expect(reload).toHaveBeenCalledTimes(1)
    })
  })

  it('should still reload after a download, which keeps the page', async () => {
    navigate(navigation, { sameDocument: false, downloadRequest: 'meme.mp4' })
    failChunkImport(page)

    await vi.waitFor(() => {
      expect(reload).toHaveBeenCalledTimes(1)
    })
  })

  it('should keep the page while no request leaves the browser, then reload on the next stale chunk', async () => {
    refetch.mockRejectedValueOnce(new TypeError('Load failed'))

    await vi.waitFor(() => {
      failChunkImport(page)

      expect(refetch).toHaveBeenCalledTimes(2)
    })

    expect(reload).not.toHaveBeenCalled()

    await vi.waitFor(() => {
      expect(reload).toHaveBeenCalledTimes(1)
    })
  })

  it('should reload when a deployment deleted the chunk', async () => {
    refetch.mockResolvedValueOnce(
      new Response(null, { status: HTTP_STATUS.NOT_FOUND })
    )
    failChunkImport(page)

    await vi.waitFor(() => {
      expect(reload).toHaveBeenCalledTimes(1)
    })
  })

  it('should reload again once the page is back from the back-forward cache', async () => {
    navigate(navigation, { sameDocument: false })
    restoreFromBackForwardCache(page)
    failChunkImport(page)

    await vi.waitFor(() => {
      expect(reload).toHaveBeenCalledTimes(1)
    })
  })
})

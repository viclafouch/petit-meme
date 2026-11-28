import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { reloadOnStaleChunk } from '~/lib/stale-chunk-reload'

type NavigationStub = {
  sameDocument: boolean
  downloadRequest?: string | null
}

const reload = vi.fn<() => void>()

const stubPage = () => {
  const page = new EventTarget()
  const navigation = new EventTarget()
  const storage = new Map<string, string>()

  vi.stubGlobal(
    'window',
    Object.assign(page, { navigation, location: { reload } })
  )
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

const failChunkImport = (page: EventTarget) => {
  page.dispatchEvent(new Event('vite:preloadError'))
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
  })

  it('should reload once when a chunk fails to import', () => {
    failChunkImport(page)
    failChunkImport(page)

    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('should not reload when the import failed because the page is leaving', () => {
    navigate(navigation, { sameDocument: false })
    failChunkImport(page)

    expect(reload).not.toHaveBeenCalled()
  })

  it('should still reload after a client-side navigation', () => {
    navigate(navigation, { sameDocument: true })
    failChunkImport(page)

    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('should still reload after a download, which keeps the page', () => {
    navigate(navigation, { sameDocument: false, downloadRequest: 'meme.mp4' })
    failChunkImport(page)

    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('should reload again once the page is back from the back-forward cache', () => {
    navigate(navigation, { sameDocument: false })
    restoreFromBackForwardCache(page)
    failChunkImport(page)

    expect(reload).toHaveBeenCalledTimes(1)
  })
})

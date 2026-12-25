import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MEME_EXPORT_FILE_SERVER_FN } from '~/constants/export-guard'
import { yieldToMain } from '~/lib/main-thread'

type CheckWindow = EventTarget & {
  fetch: typeof fetch
  location: URL
  V_C?: { push: (answer: () => object) => void }
  KPSDK?: { configure: () => void }
}

const PAGE_URL = 'https://petit-meme.test/memes/abc'

const EXPORT_URL = `${MEME_EXPORT_FILE_SERVER_FN.path}?payload=abc`

const PASSED_ANSWER = { b: 1 }

const SECOND_SCRIPT_ANSWER = { b: 0, d: 1 }

const SELECTOR_CLAUSE = /\[src(?<operator>[\^*]?=)"(?<value>[^"]+)"\]/gu

const matchClause = (src: string, operator: string, value: string) => {
  if (operator === '^=') {
    return src.startsWith(value)
  }

  return operator === '*=' ? src.includes(value) : src === value
}

const pageScripts: ScriptStub[] = []

class ScriptStub extends EventTarget {
  src = ''
  onload: (() => void) | null = null
  onerror: ((event: Event) => void) | null = null

  get isConnected() {
    return pageScripts.includes(this)
  }

  matches = (selector: string) => {
    return [...selector.matchAll(SELECTOR_CLAUSE)].every(({ groups }) => {
      return matchClause(this.src, groups?.operator ?? '', groups?.value ?? '')
    })
  }

  remove = () => {
    pageScripts.splice(pageScripts.indexOf(this), 1)
  }
}

const requestedScripts: ScriptStub[] = []

const sendRequest = vi.fn<typeof fetch>(async (_input, init) => {
  init?.signal?.throwIfAborted()

  return new Response()
})

const getSentUrls = () => {
  return sendRequest.mock.calls.flatMap(([input, init]) => {
    return init?.signal?.aborted === true ? [] : [input]
  })
}

const readLastSentAnswer = () => {
  return new Headers(sendRequest.mock.lastCall?.[1]?.headers).get('x-is-human')
}

const stubPage = () => {
  const page: CheckWindow = Object.assign(new EventTarget(), {
    fetch: sendRequest,
    location: new URL(PAGE_URL)
  })
  const pageDocument = Object.assign(new EventTarget(), {
    hidden: false,
    scripts: pageScripts,
    createElement: () => {
      return new ScriptStub()
    },
    querySelector: (selector: string) => {
      return (
        pageScripts.find((script) => {
          return script.matches(selector)
        }) ?? null
      )
    },
    head: {
      appendChild: (script: ScriptStub) => {
        pageScripts.push(script)
        requestedScripts.push(script)
      }
    }
  })

  vi.stubGlobal('window', page)
  vi.stubGlobal('document', pageDocument)
  vi.stubGlobal('location', page.location)
  vi.stubGlobal('HTMLScriptElement', ScriptStub)
  vi.stubGlobal('XMLHttpRequest', vi.fn())

  return { page, pageDocument }
}

const getLastRequestedScript = () => {
  const script = requestedScripts.at(-1)

  if (!script) {
    throw new Error('The page requested no script')
  }

  return script
}

const waitForAnotherScript = (countSoFar = requestedScripts.length) => {
  return vi.waitFor(() => {
    expect(requestedScripts.length).toBeGreaterThan(countSoFar)
  })
}

describe('the check that runs before an export', () => {
  let page: CheckWindow
  let pageDocument: EventTarget
  let exportCheck: typeof import('~/lib/export-check')

  const loadScript = (answer: object = PASSED_ANSWER) => {
    const script = getLastRequestedScript()

    page.V_C?.push(() => {
      return answer
    })
    script.onload?.()
    script.dispatchEvent(new Event('load'))
  }

  const loadSecondScript = () => {
    page.KPSDK = { configure: () => {} }
    pageDocument.dispatchEvent(new Event('kpsdk-load'))
    pageDocument.dispatchEvent(new Event('kpsdk-ready'))
  }

  const failScript = (script = getLastRequestedScript()) => {
    const event = new Event('error')

    Object.defineProperty(event, 'target', { value: script })
    pageDocument.dispatchEvent(event)
    script.onerror?.(event)
    script.dispatchEvent(new Event('error'))
  }

  const requestExport = () => {
    return exportCheck.sendAfterExportCheck(() => {
      return page.fetch(EXPORT_URL)
    })
  }

  beforeEach(async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    ;({ page, pageDocument } = stubPage())
    vi.resetModules()
    exportCheck = await import('~/lib/export-check')
    exportCheck.startExportCheck()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    sendRequest.mockClear()
    pageScripts.length = 0
    requestedScripts.length = 0
  })

  it('should load its script as the sheet opens, and send no request', async () => {
    exportCheck.warmExportCheckOnOpen(true)

    expect(requestedScripts).toHaveLength(1)

    loadScript()
    await vi.waitFor(() => {
      expect(sendRequest).toHaveBeenCalledTimes(1)
    })

    expect(getSentUrls()).toStrictEqual([])
  })

  it('should stay out of sight of a tool that wraps fetch later', async () => {
    const wrappedFetch = vi.fn<typeof fetch>()

    page.fetch = wrappedFetch
    exportCheck.warmExportCheck()
    loadScript()
    await vi.waitFor(() => {
      expect(sendRequest).toHaveBeenCalledTimes(1)
    })

    expect(wrappedFetch).not.toHaveBeenCalled()
  })

  it('should stay idle when the sheet closes', () => {
    exportCheck.warmExportCheckOnOpen(false)

    expect(requestedScripts).toHaveLength(0)
  })

  it('should load its script once, however many sheets open', () => {
    exportCheck.warmExportCheck()
    exportCheck.warmExportCheck()
    loadScript()
    exportCheck.warmExportCheck()

    expect(requestedScripts).toHaveLength(1)
  })

  it('should let the export reuse the script and carry its answer', async () => {
    exportCheck.warmExportCheck()
    loadScript()
    await requestExport()

    expect(requestedScripts).toHaveLength(1)
    expect(getSentUrls()).toStrictEqual([EXPORT_URL])
    expect(readLastSentAnswer()).toBe('{"b":1}')
  })

  it('should load its script again after a return to the tab', () => {
    exportCheck.warmExportCheck()
    loadScript()
    page.dispatchEvent(new Event('visibilitychange'))
    exportCheck.warmExportCheck()

    expect(requestedScripts).toHaveLength(2)
  })

  it('should prepare an export that no sheet prepared', async () => {
    const coldExport = requestExport()

    loadScript()
    await coldExport

    expect(requestedScripts).toHaveLength(1)
    expect(getSentUrls()).toStrictEqual([EXPORT_URL])
  })

  it('should let the next export through when the script kept failing', async () => {
    const failedExport = requestExport()

    failScript()
    await waitForAnotherScript()
    failScript()

    await expect(failedExport).rejects.toBeInstanceOf(Event)

    const failedCount = requestedScripts.length
    const nextExport = requestExport()

    expect(requestedScripts.length).toBeGreaterThan(failedCount)

    loadScript()
    await nextExport

    expect(getSentUrls()).toStrictEqual([EXPORT_URL])
  })

  it('should let an export through when the warm-up it waits for fails', async () => {
    exportCheck.warmExportCheck()

    const pendingExport = requestExport()

    await yieldToMain()
    failScript()
    await waitForAnotherScript()
    loadScript()
    await pendingExport

    expect(getSentUrls()).toStrictEqual([EXPORT_URL])
  })

  it('should let the next export through when the second script kept failing', async () => {
    exportCheck.warmExportCheck()
    loadScript(SECOND_SCRIPT_ANSWER)
    await waitForAnotherScript()

    const failedExport = requestExport()

    failScript()
    await waitForAnotherScript()
    failScript()

    await expect(failedExport).rejects.toBeInstanceOf(Event)

    const nextExport = requestExport()

    await waitForAnotherScript()
    loadSecondScript()
    await nextExport

    expect(getSentUrls()).toStrictEqual([EXPORT_URL])
  })

  it('should leave alone a script of the page that fails meanwhile', () => {
    const otherScript = new ScriptStub()

    pageScripts.push(otherScript)
    exportCheck.warmExportCheck()
    failScript(otherScript)

    expect(otherScript.isConnected).toBe(true)
  })

  it('should send the export when the client adds no script', async () => {
    vi.doMock(import('botid/client/core'), () => {
      return { initBotId: () => {} }
    })
    vi.resetModules()
    page.fetch = sendRequest
    exportCheck = await import('~/lib/export-check')
    exportCheck.startExportCheck()
    vi.doUnmock('botid/client/core')

    exportCheck.warmExportCheck()
    await requestExport()

    expect(requestedScripts).toHaveLength(0)
    expect(getSentUrls()).toStrictEqual([EXPORT_URL])
  })
})

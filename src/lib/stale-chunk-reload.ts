import { MINUTE } from '~/constants/time'
import {
  readStorageTimestamp,
  writeStorageTimestamp
} from '~/lib/storage-timestamp'

const LAST_RELOAD_STORAGE_KEY = 'stale-chunk-reloaded-at'

const matchHasReloadedRecently = () => {
  const lastReloadAt =
    readStorageTimestamp(sessionStorage, LAST_RELOAD_STORAGE_KEY) ?? 0

  return Date.now() - lastReloadAt < MINUTE
}

const matchLeavesTheDocument = (event: NavigateEvent) => {
  return !event.destination.sameDocument && event.downloadRequest === null
}

const PAGE_MODULE_SELECTOR = 'link[rel="modulepreload"], script[type="module"]'

const readPageModuleUrls = () => {
  const assetsUrl = new URL('/assets/', window.location.origin).href
  const resourceUrls = performance.getEntriesByType('resource').map((entry) => {
    return entry.name
  })
  const elementUrls = Array.from(
    document.querySelectorAll<HTMLLinkElement | HTMLScriptElement>(
      PAGE_MODULE_SELECTOR
    ),
    (element) => {
      return element instanceof HTMLLinkElement ? element.href : element.src
    }
  )

  return new Set(
    [...resourceUrls, ...elementUrls].filter((url) => {
      return url.startsWith(assetsUrl) && url.endsWith('.js')
    })
  )
}

const forgetFailedPageModules = async () => {
  const refetches = await Promise.allSettled(
    Array.from(readPageModuleUrls(), (url) => {
      return fetch(url)
    })
  )

  const isNetworkUnreachable =
    refetches.length > 0 &&
    refetches.every(({ status }) => {
      return status === 'rejected'
    })

  return { isNetworkUnreachable }
}

export const reloadOnStaleChunk = () => {
  let isImportCancelledByLeaving = false
  let isReloading = false
  const importsCancelledByLeaving = new WeakSet<Error>()

  window.navigation?.addEventListener('navigate', (event) => {
    isImportCancelledByLeaving = matchLeavesTheDocument(event)
  })

  window.addEventListener('pageshow', (event) => {
    if (event.persisted) {
      isImportCancelledByLeaving = false
    }
  })

  const reloadWithFreshModules = async () => {
    isReloading = true
    const { isNetworkUnreachable } = await forgetFailedPageModules()

    if (isNetworkUnreachable) {
      isReloading = false

      return
    }

    writeStorageTimestamp(sessionStorage, LAST_RELOAD_STORAGE_KEY)
    window.location.reload()
  }

  window.addEventListener('vite:preloadError', (event) => {
    if (isImportCancelledByLeaving) {
      importsCancelledByLeaving.add(event.payload)

      return
    }

    if (isReloading || matchHasReloadedRecently()) {
      return
    }

    void reloadWithFreshModules()
  })

  const matchIsImportCancelledByLeaving = (reason: unknown) => {
    return reason instanceof Error && importsCancelledByLeaving.has(reason)
  }

  window.addEventListener('unhandledrejection', (event) => {
    if (matchIsImportCancelledByLeaving(event.reason)) {
      event.preventDefault()
    }
  })
}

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

export const reloadOnStaleChunk = () => {
  let isImportCancelledByLeaving = false

  window.navigation?.addEventListener('navigate', (event) => {
    isImportCancelledByLeaving = matchLeavesTheDocument(event)
  })

  window.addEventListener('pageshow', (event) => {
    if (event.persisted) {
      isImportCancelledByLeaving = false
    }
  })

  window.addEventListener('vite:preloadError', () => {
    if (isImportCancelledByLeaving || matchHasReloadedRecently()) {
      return
    }

    writeStorageTimestamp(sessionStorage, LAST_RELOAD_STORAGE_KEY)
    window.location.reload()
  })
}

import { MINUTE } from '~/constants/time'

const LAST_RELOAD_STORAGE_KEY = 'stale-chunk-reloaded-at'

const matchHasReloadedRecently = () => {
  const lastReloadAt = Number(sessionStorage.getItem(LAST_RELOAD_STORAGE_KEY))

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

    sessionStorage.setItem(LAST_RELOAD_STORAGE_KEY, String(Date.now()))
    window.location.reload()
  })
}

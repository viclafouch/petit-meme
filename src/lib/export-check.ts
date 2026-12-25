import { initBotId } from 'botid/client/core'
import { createClientOnlyFn } from '@tanstack/react-start'
import { MEME_EXPORT_FILE_SERVER_FN } from '~/constants/export-guard'

type WarmCheck = {
  script: HTMLScriptElement
  settled: Promise<unknown>
}

let fetchUntracedBySentry: typeof fetch | null = null
let warmCheck: WarmCheck | null = null

export const startExportCheck = createClientOnlyFn(() => {
  initBotId({
    protect: [{ path: MEME_EXPORT_FILE_SERVER_FN.path, method: 'GET' }]
  })
  fetchUntracedBySentry = window.fetch
})

const removeScriptsThatFailDuring = async <TResult>(
  request: () => Promise<TResult>
) => {
  const scriptsBefore = new Set(document.scripts)

  const removeFailedScript = ({ target }: Event) => {
    if (target instanceof HTMLScriptElement && !scriptsBefore.has(target)) {
      target.remove()
    }
  }

  document.addEventListener('error', removeFailedScript, { capture: true })

  try {
    return await request()
  } finally {
    document.removeEventListener('error', removeFailedScript, { capture: true })
  }
}

const warmWith = (untracedFetch: typeof fetch): WarmCheck | null => {
  const scriptsBefore = new Set(document.scripts)
  const settled = Promise.allSettled([
    removeScriptsThatFailDuring(() => {
      return untracedFetch(MEME_EXPORT_FILE_SERVER_FN.path, {
        signal: AbortSignal.abort()
      })
    })
  ])
  const script = [...document.scripts].find((candidate) => {
    return !scriptsBefore.has(candidate)
  })

  return script ? { script, settled } : null
}

export const warmExportCheck = () => {
  if (fetchUntracedBySentry !== null && !warmCheck?.script.isConnected) {
    warmCheck = warmWith(fetchUntracedBySentry)
  }
}

export const warmExportCheckOnOpen = (isOpen: boolean) => {
  if (isOpen) {
    warmExportCheck()
  }
}

export const sendAfterExportCheck = async <TResult>(
  send: () => Promise<TResult>
) => {
  if (fetchUntracedBySentry === null) {
    return send()
  }

  warmExportCheck()
  await warmCheck?.settled

  return removeScriptsThatFailDuring(send)
}

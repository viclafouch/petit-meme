import { readFileSync } from 'node:fs'
import { z } from 'zod'

const CLEAN_VISITOR_SCHEMA = z.object({
  cookies: z.array(z.object({ name: z.string(), value: z.string() })),
  localStorage: z.record(z.string(), z.string())
})

const FRAME_SAMPLES_SCHEMA = z.array(z.looseObject({ t: z.number() }))

export const LOADED =
  "new Promise((resolve) => document.readyState === 'complete' ? resolve(true) : addEventListener('load', () => resolve(true), { once: true }))"

export const assignExpression = (url: string) => {
  return `(location.assign(${JSON.stringify(url)}), true)`
}

export const readCleanVisitor = (stateFile: string) => {
  return CLEAN_VISITOR_SCHEMA.parse(JSON.parse(readFileSync(stateFile, 'utf8')))
}

export const cleanStateExpression = (stateFile: string) => {
  const { cookies, localStorage: storage } = readCleanVisitor(stateFile)

  return `(() => {
    for (const { name, value } of ${JSON.stringify(cookies)}) {
      document.cookie = name + '=' + value + '; path=/; max-age=31536000; SameSite=Lax' + (location.protocol === 'https:' ? '; Secure' : '')
    }
    for (const [key, value] of Object.entries(${JSON.stringify(storage)})) {
      localStorage.setItem(key, value)
    }
    return location.href
  })()`
}

export const viewportFramesExpression = (durationMs: string) => {
  return `new Promise((resolve) => {
  const samples = []
  const startedAt = performance.now()
  const sample = () => {
    const focused = document.activeElement
    const rect = focused && focused !== document.body ? focused.getBoundingClientRect() : null
    samples.push({ t: Math.round(performance.now() - startedAt), vvHeight: Math.round(visualViewport.height), vvTop: Math.round(visualViewport.offsetTop), innerHeight, scrollY: Math.round(scrollY), focused: focused?.tagName ?? null, focusedTop: rect ? Math.round(rect.top) : null })
    if (performance.now() - startedAt < ${Number(durationMs)}) requestAnimationFrame(sample)
    else resolve(samples)
  }
  requestAnimationFrame(sample)
})`
}

export const printChangedFrames = (samples: unknown) => {
  let previous = ''

  for (const { t, ...state } of FRAME_SAMPLES_SCHEMA.parse(samples)) {
    const key = JSON.stringify(state)

    if (key !== previous) {
      console.log(t, key)
    }

    previous = key
  }
}

export const withReloadMark = (href: string) => {
  const url = new URL(href)
  url.searchParams.set('reloaded', String(Date.now()))

  return url.href
}

export const elementCenterExpression = (selector: string) => {
  return `(() => {
      const element = document.querySelector(${JSON.stringify(selector)})
      if (!element) return null
      const rect = element.getBoundingClientRect()
      return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
    })()`
}

export const settleExpression = (slot: string, expression: string) => {
  return `(() => {
      window[${JSON.stringify(slot)}] = undefined
      const settle = (outcome) => { window[${JSON.stringify(slot)}] = JSON.stringify(outcome) }
      try {
        Promise.resolve(${expression}).then(
          (value) => settle({ value: value === undefined ? null : value }),
          (error) => settle({ error: error instanceof Error ? error.name + ': ' + error.message : String(error) })
        )
      } catch (error) {
        settle({ error: error instanceof Error ? error.name + ': ' + error.message : String(error) })
      }
      return true
    })()`
}

export const takeOutcomeExpression = (slot: string) => {
  return `(() => { if (!(${JSON.stringify(slot)} in window)) return 'navigated'; const outcome = window[${JSON.stringify(slot)}]; if (outcome !== undefined) delete window[${JSON.stringify(slot)}]; return outcome ?? null })()`
}

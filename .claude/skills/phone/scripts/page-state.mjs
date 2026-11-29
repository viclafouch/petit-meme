import { readFileSync } from 'node:fs'

export const LOADED = "new Promise((resolve) => document.readyState === 'complete' ? resolve(true) : addEventListener('load', () => resolve(true), { once: true }))"

export const assignExpression = (url) => `(location.assign(${JSON.stringify(url)}), true)`

export const cleanStateExpression = (stateFile) => {
  const { cookies, localStorage: storage } = JSON.parse(readFileSync(stateFile, 'utf8'))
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

export const viewportFramesExpression = (durationMs) => `new Promise((resolve) => {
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

export const printChangedFrames = (samples) => {
  let previous = ''
  for (const { t, ...state } of samples) {
    const key = JSON.stringify(state)
    if (key !== previous) {
      console.log(t, key)
    }
    previous = key
  }
}

export const withReloadMark = (href) => {
  const url = new URL(href)
  url.searchParams.set('reloaded', String(Date.now()))
  return url.href
}

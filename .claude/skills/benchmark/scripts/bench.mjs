import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'

const { values: options } = parseArgs({
  options: {
    driver: { type: 'string', default: 'iphone' },
    a: { type: 'string' },
    b: { type: 'string' },
    'label-a': { type: 'string', default: 'A' },
    'label-b': { type: 'string', default: 'B' },
    path: { type: 'string', default: '/' },
    action: { type: 'string', default: 'idle' },
    runs: { type: 'string', default: '10' },
    seconds: { type: 'string', default: '5' },
    settle: { type: 'string', default: '3' },
    warmup: { type: 'string', default: '1' },
    state: { type: 'string' },
    cpu: { type: 'string', default: '1' },
    viewport: { type: 'string', default: '390x844' }
  }
})

if (!options.a || !options.b || !['idle', 'scroll', 'video'].includes(options.action)) {
  console.log('usage: bench.mjs --a <origin> --b <origin> [--label-a main --label-b branch] --path /app --action idle|scroll|video [--driver iphone|android|chromium] [--runs 10] [--warmup 1] [--state state.json] [--cpu 4] [--viewport 1440x900]')
  process.exit(1)
}

const sleep = (milliseconds) => {
  return new Promise((resolve) => setTimeout(resolve, milliseconds))
}

const FRAMES = (milliseconds) => `new Promise((resolve) => {
  const intervals = []
  let last = performance.now()
  const startedAt = last
  const tick = (now) => {
    intervals.push(now - last)
    last = now
    if (now - startedAt < ${milliseconds}) return requestAnimationFrame(tick)
    intervals.shift()
    const total = intervals.reduce((sum, interval) => sum + interval, 0)
    const missed = intervals.reduce((sum, interval) => sum + Math.max(0, Math.round(interval / 16.667) - 1), 0)
    const sorted = [...intervals].sort((x, y) => x - y)
    resolve({
      fps: +(1000 * intervals.length / total).toFixed(1),
      missedPct: +(100 * missed / (intervals.length + missed)).toFixed(1),
      p95: +sorted[Math.floor(sorted.length * 0.95)].toFixed(1),
      worst: +sorted.at(-1).toFixed(1)
    })
  }
  requestAnimationFrame(tick)
})`

const LOADING = `new Promise((resolve) => {
  const paints = []
  const largest = []
  const finish = () => {
    const fcp = paints.find((entry) => entry.name === 'first-contentful-paint')?.startTime
    const lcp = largest.at(-1)?.startTime
    resolve({ fcpMs: fcp === undefined ? null : Math.round(fcp), lcpMs: lcp === undefined ? null : Math.round(lcp) })
  }
  const observe = (type, entries, onEntry) => {
    try {
      new PerformanceObserver((list) => {
        entries.push(...list.getEntries())
        onEntry()
      }).observe({ type, buffered: true })
    } catch {}
  }
  let deadline = setTimeout(finish, 5000)
  observe('largest-contentful-paint', largest, () => {})
  observe('paint', paints, () => {
    if (paints.some((entry) => entry.name === 'first-contentful-paint')) {
      clearTimeout(deadline)
      deadline = setTimeout(finish, 300)
    }
  })
})`

const VIDEO_START = `new Promise((resolve) => {
  const startedAt = performance.now()
  const poll = () => {
    const video = document.querySelector('video')
    if (video && video.currentTime > 0) return resolve({ videoStartMs: Math.round(performance.now() - video.currentTime * 1000 / (video.playbackRate || 1)) })
    if (performance.now() - startedAt > 15000) return resolve({ videoStartMs: null })
    requestAnimationFrame(poll)
  }
  poll()
})`

const phoneDriver = (platform) => {
  const script = new URL(`../../phone/scripts/${platform}.mjs`, import.meta.url).pathname
  const drive = (...args) => execFileSync('node', [script, ...args], { encoding: 'utf8' })
  let currentTag = null
  let swipe = () => drive('swipe', '700', '200', '120')

  if (platform === 'android') {
    const [width, height] = drive('adb', 'shell', 'wm', 'size').match(/(\d+)x(\d+)/).slice(1).map(Number)
    const x = String(Math.round(width / 2))
    swipe = () => drive('adb', 'shell', 'input', 'swipe', x, String(Math.round(height * 0.75)), x, String(Math.round(height * 0.25)), '120')
  }

  return {
    visit: async (url, tag) => {
      if (currentTag === null) drive('open', url)
      else drive('goto', currentTag, url)
      currentTag = tag
    },
    applyState: async (stateFile) => drive('clean-state', currentTag, stateFile),
    evaluate: async (expression) => JSON.parse(drive('eval', currentTag, expression).trim() || 'null'),
    scroll: async () => swipe(),
    close: async () => {}
  }
}

const chromiumDriver = async () => {
  const { chromium } = await import('@playwright/test')
  const [width, height] = options.viewport.split('x').map(Number)
  const browser = await chromium.launch()
  const context = await browser.newContext({ viewport: { width, height }, colorScheme: 'dark' })
  const page = await context.newPage()
  const cdp = await context.newCDPSession(page)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(options.cpu) })

  return {
    visit: async (url) => page.goto(url, { waitUntil: 'load' }),
    applyState: async (stateFile) => {
      const { cookies, localStorage: storage } = JSON.parse(readFileSync(stateFile, 'utf8'))
      await context.addCookies([options.a, options.b].flatMap((origin) => cookies.map((cookie) => ({ ...cookie, url: origin }))))
      await context.addInitScript((entries) => {
        for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value)
      }, storage)
      await page.reload({ waitUntil: 'load' })
    },
    evaluate: async (expression) => page.evaluate(expression),
    scroll: async () => page.mouse.wheel(0, height),
    close: async () => browser.close()
  }
}

const driver = options.driver === 'chromium' ? await chromiumDriver() : phoneDriver(options.driver)
if (options['label-a'] === options['label-b']) {
  options['label-b'] = `${options['label-b']}-2`
}

const versions = [
  { label: options['label-a'], origin: options.a },
  { label: options['label-b'], origin: options.b }
]
const results = Object.fromEntries(versions.map(({ label }) => [label, []]))

if (options.state) {
  for (const { origin } of new Map(versions.map((version) => [version.origin, version])).values()) {
    const tag = `bench-state=${Date.now()}`
    await driver.visit(`${origin}${options.path}?${tag}`, tag)
    await driver.applyState(options.state)
  }
}

for (let round = 0; round < Number(options.warmup); round += 1) {
  for (const { label, origin } of versions) {
    const tag = `bench-warmup=${label}-${round}-${Date.now()}`
    await driver.visit(`${origin}${options.path}${options.path.includes('?') ? '&' : '?'}${tag}`, tag)
    await driver.evaluate(LOADING)
  }
}

for (let run = 0; run < Number(options.runs); run += 1) {
  const order = run % 2 === 0 ? versions : [...versions].reverse()
  for (const { label, origin } of order) {
    const tag = `bench=${label}-${run}-${Date.now()}`
    try {
      await driver.visit(`${origin}${options.path}${options.path.includes('?') ? '&' : '?'}${tag}`, tag)
      const loading = await driver.evaluate(LOADING)
      const video = options.action === 'video' ? await driver.evaluate(VIDEO_START) : {}
      await sleep(Number(options.settle) * 1000)
      await driver.evaluate(`(window.__benchFrames = ${FRAMES(Number(options.seconds) * 1000)}, true)`)
      if (options.action === 'scroll') {
        for (let flick = 0; flick < 3; flick += 1) {
          await driver.scroll()
          await sleep(700)
        }
      }
      const frames = await driver.evaluate('window.__benchFrames')
      const result = { ...loading, ...video, ...frames }
      results[label].push(result)
      console.log(label, run, JSON.stringify(result))
    } catch (error) {
      console.log(label, run, 'FAILED', String(error.message).split('\n')[0])
    }
  }
}

await driver.close()

const median = (values) => {
  const sorted = values.filter((value) => value !== null && value !== undefined).sort((x, y) => x - y)
  if (sorted.length === 0) return null
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[middle] : +((sorted[middle - 1] + sorted[middle]) / 2).toFixed(1)
}

const metrics = [...new Set(Object.values(results).flat().flatMap((result) => Object.keys(result)))]
console.log(`\n${options.path} · ${options.action} · ${options.driver} · runs ${options.runs}`)
console.log(['metric', ...versions.map(({ label }) => label), `${versions[1].label} − ${versions[0].label}`].join('\t'))
for (const metric of metrics) {
  const [first, second] = versions.map(({ label }) => median(results[label].map((result) => result[metric])))
  const delta = first === null || second === null ? '' : +(second - first).toFixed(1)
  console.log([metric, first, second, delta].join('\t'))
}
for (const metric of ['missedPct', 'videoStartMs', 'lcpMs']) {
  if (!metrics.includes(metric)) continue
  for (const { label } of versions) {
    const values = results[label].map((result) => result[metric]).filter((value) => value !== null)
    console.log(`${metric} ${label}: ${JSON.stringify(values.sort((x, y) => x - y))}`)
  }
}

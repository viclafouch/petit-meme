import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { parseArgs } from 'node:util'
import { z } from 'zod'
import {
  PAGE_VALUE_SCHEMA,
  type PageValue
} from '../../phone/scripts/page-connection.ts'
import { readCleanVisitor } from '../../phone/scripts/page-state.ts'

const USAGE =
  'usage: bench.ts --a <origin> --b <origin> [--label-a main --label-b branch] --path /app --action idle|scroll|video [--driver iphone|android|chromium] [--runs 10] [--warmup 1] [--state state.json] [--cpu 4] [--viewport 1440x900]'

const ACTIONS = ['idle', 'scroll', 'video']
const DISTRIBUTION_METRICS = ['missedPct', 'videoStartMs', 'lcpMs']
const MILLISECONDS_PER_SECOND = 1000
const FLICK_COUNT = 3
const FLICK_PAUSE_MS = 700
const FLICK_START_RATIO = 0.75
const FLICK_END_RATIO = 0.25

const METRICS_SCHEMA = z.record(z.string(), z.number().nullable())

type Metrics = z.infer<typeof METRICS_SCHEMA>

const { values: options } = parseArgs({
  options: {
    driver: { type: 'string', default: 'iphone' },
    a: { type: 'string', default: '' },
    b: { type: 'string', default: '' },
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

if (!options.a || !options.b || !ACTIONS.includes(options.action)) {
  console.log(USAGE)
  process.exit(1)
}

const framesExpression = (milliseconds: number) => {
  return `new Promise((resolve) => {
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
}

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

type Driver = {
  visit: (url: string, tag: string) => Promise<void>
  applyState: (stateFile: string) => Promise<void>
  evaluate: (expression: string) => Promise<PageValue>
  scroll: () => Promise<void>
  close: () => Promise<void>
}

const parseSize = (size: string) => {
  const { width, height } =
    /(?<width>\d+)x(?<height>\d+)/u.exec(size)?.groups ?? {}

  if (width === undefined || height === undefined) {
    throw new Error(`Expected a size such as 390x844, found "${size.trim()}"`)
  }

  return { width: Number(width), height: Number(height) }
}

const createPhoneDriver = (platform: string): Driver => {
  const script = join(import.meta.dirname, `../../phone/scripts/${platform}.ts`)
  let currentTag = ''

  const drive = (...args: string[]) => {
    return execFileSync('node', [script, ...args], { encoding: 'utf8' })
  }

  const buildSwipe = () => {
    if (platform !== 'android') {
      return ['swipe', '700', '200', '120']
    }

    const { width, height } = parseSize(drive('adb', 'shell', 'wm', 'size'))
    const x = String(Math.round(width / 2))

    return [
      'adb',
      'shell',
      'input',
      'swipe',
      x,
      String(Math.round(height * FLICK_START_RATIO)),
      x,
      String(Math.round(height * FLICK_END_RATIO)),
      '120'
    ]
  }

  const swipe = buildSwipe()

  return {
    visit: async (url, tag) => {
      if (currentTag === '') {
        drive('open', url)
      } else {
        drive('goto', currentTag, url)
      }

      currentTag = tag
    },
    applyState: async (stateFile) => {
      drive('clean-state', currentTag, stateFile)
    },
    evaluate: async (expression) => {
      return PAGE_VALUE_SCHEMA.parse(
        JSON.parse(drive('eval', currentTag, expression).trim() || 'null')
      )
    },
    scroll: async () => {
      drive(...swipe)
    },
    close: async () => {}
  }
}

const createChromiumDriver = async (): Promise<Driver> => {
  const { chromium } = await import('@playwright/test')
  const viewport = parseSize(options.viewport)
  const browser = await chromium.launch()
  const context = await browser.newContext({ viewport, colorScheme: 'dark' })
  const page = await context.newPage()
  const cdp = await context.newCDPSession(page)
  await cdp.send('Emulation.setCPUThrottlingRate', {
    rate: Number(options.cpu)
  })

  return {
    visit: async (url) => {
      await page.goto(url, { waitUntil: 'load' })
    },
    applyState: async (stateFile) => {
      const { cookies, localStorage: storage } = readCleanVisitor(stateFile)
      await context.addCookies(
        [options.a, options.b].flatMap((origin) => {
          return cookies.map((cookie) => {
            return { ...cookie, url: origin }
          })
        })
      )
      await context.addInitScript((entries) => {
        for (const [key, value] of Object.entries(entries)) {
          localStorage.setItem(key, value)
        }
      }, storage)
      await page.reload({ waitUntil: 'load' })
    },
    evaluate: async (expression) => {
      return PAGE_VALUE_SCHEMA.parse(await page.evaluate(expression))
    },
    scroll: async () => {
      await page.mouse.wheel(0, viewport.height)
    },
    close: async () => {
      await browser.close()
    }
  }
}

const driver =
  options.driver === 'chromium'
    ? await createChromiumDriver()
    : createPhoneDriver(options.driver)

const createVersion = (label: string, origin: string) => {
  return { label, origin, results: new Array<Metrics>() }
}

type Version = ReturnType<typeof createVersion>

const versionA = createVersion(options['label-a'], options.a)
const versionB = createVersion(
  options['label-a'] === options['label-b']
    ? `${options['label-b']}-2`
    : options['label-b'],
  options.b
)
const versions = [versionA, versionB]

const runOneAtATime = async <TItem>(
  items: Iterable<TItem>,
  task: (item: TItem) => Promise<void>
) => {
  await Array.fromAsync(items, task)
}

const buildTaggedUrl = (origin: string, tag: string) => {
  return `${origin}${options.path}${options.path.includes('?') ? '&' : '?'}${tag}`
}

const measureFrames = async () => {
  await sleep(Number(options.settle) * MILLISECONDS_PER_SECOND)
  await driver.evaluate(
    `(window.__benchFrames = ${framesExpression(Number(options.seconds) * MILLISECONDS_PER_SECOND)}, true)`
  )

  if (options.action === 'scroll') {
    await runOneAtATime(listRounds(FLICK_COUNT), async () => {
      await driver.scroll()
      await sleep(FLICK_PAUSE_MS)
    })
  }

  return METRICS_SCHEMA.nullish().parse(
    await driver.evaluate('window.__benchFrames')
  )
}

const measure = async ({ label, origin, results }: Version, run: number) => {
  const tag = `bench=${label}-${run}-${Date.now()}`

  try {
    await driver.visit(buildTaggedUrl(origin, tag), tag)
    const loading = METRICS_SCHEMA.parse(await driver.evaluate(LOADING))
    const video =
      options.action === 'video'
        ? METRICS_SCHEMA.parse(await driver.evaluate(VIDEO_START))
        : {}
    const frames = await measureFrames()
    const result = { ...loading, ...video, ...frames }
    results.push(result)
    console.log(label, run, JSON.stringify(result))
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    console.log(label, run, 'FAILED', message.split('\n')[0])
  }
}

const listRounds = (count: number) => {
  return Array.from({ length: Math.max(0, Math.ceil(count)) }, (_, round) => {
    return round
  })
}

const { state } = options

if (state) {
  await runOneAtATime(
    new Set([versionA.origin, versionB.origin]),
    async (origin) => {
      const tag = `bench-state=${Date.now()}`
      await driver.visit(`${origin}${options.path}?${tag}`, tag)
      await driver.applyState(state)
    }
  )
}

await runOneAtATime(listRounds(Number(options.warmup)), async (round) => {
  await runOneAtATime(versions, async ({ label, origin }) => {
    const tag = `bench-warmup=${label}-${round}-${Date.now()}`
    await driver.visit(buildTaggedUrl(origin, tag), tag)
    await driver.evaluate(LOADING)
  })
})

await runOneAtATime(listRounds(Number(options.runs)), async (run) => {
  await runOneAtATime(
    run % 2 === 0 ? versions : versions.toReversed(),
    async (version) => {
      await measure(version, run)
    }
  )
})

await driver.close()

const sortMeasured = ({ results }: Version, metric: string) => {
  return results
    .flatMap((result) => {
      return result[metric] ?? []
    })
    .toSorted((first, second) => {
      return first - second
    })
}

const getMedian = (sorted: number[]) => {
  const middle = Math.floor(sorted.length / 2)
  const upper = sorted[middle]

  if (upper === undefined) {
    return null
  }

  const lower = sorted[middle - 1]

  return sorted.length % 2 === 1 || lower === undefined
    ? upper
    : Number(((lower + upper) / 2).toFixed(1))
}

const metrics = new Set(
  versions.flatMap(({ results }) => {
    return results.flatMap((result) => {
      return Object.keys(result)
    })
  })
)

console.log(
  `\n${options.path} · ${options.action} · ${options.driver} · runs ${options.runs}`
)
console.log(
  [
    'metric',
    versionA.label,
    versionB.label,
    `${versionB.label} − ${versionA.label}`
  ].join('\t')
)

for (const metric of metrics) {
  const medianA = getMedian(sortMeasured(versionA, metric))
  const medianB = getMedian(sortMeasured(versionB, metric))
  const delta =
    medianA === null || medianB === null
      ? ''
      : Number((medianB - medianA).toFixed(1))
  console.log([metric, medianA, medianB, delta].join('\t'))
}

for (const metric of DISTRIBUTION_METRICS) {
  if (metrics.has(metric)) {
    for (const version of versions) {
      console.log(
        `${metric} ${version.label}: ${JSON.stringify(sortMeasured(version, metric))}`
      )
    }
  }
}

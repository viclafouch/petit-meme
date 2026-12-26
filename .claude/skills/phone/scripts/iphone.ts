import { execFileSync, spawn } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { z } from 'zod'
import {
  requireArgument,
  runCommand,
  saveContactSheet
} from './command-line.ts'
import { findDevice, findTunnelAddress, run } from './iphone-device.ts'
import {
  CDP_HOST,
  evaluate,
  listPages,
  startNavigation
} from './iphone-page.ts'
import { createPageCommands } from './page-commands.ts'
import { elementCenterExpression, LOADED } from './page-state.ts'
import {
  buildWda,
  findSession,
  findXctestrun,
  STATE_DIR,
  touch,
  wda,
  wdaUrl
} from './web-driver-agent.ts'

const PIDS_FILE = join(STATE_DIR, 'pids.json')
const MJPEG_PORT = 9100
const READY_ATTEMPTS = 90
const READY_POLL_MS = 1000
const TAP_HOLD_MS = 50

const PIDS_SCHEMA = z.record(z.string(), z.number())

const WDA_SCREEN_SCHEMA = z.object({
  statusBarSize: z.object({ height: z.number() })
})

const POINT_SCHEMA = z.object({ x: z.number(), y: z.number() }).nullable()

const readPids = () => {
  return existsSync(PIDS_FILE)
    ? PIDS_SCHEMA.parse(JSON.parse(readFileSync(PIDS_FILE, 'utf8')))
    : {}
}

const startDetached = (name: string, command: string, args: string[]) => {
  mkdirSync(STATE_DIR, { recursive: true })
  const log = openSync(join(STATE_DIR, `${name}.log`), 'w')
  const child = spawn(command, args, {
    detached: true,
    stdio: ['ignore', log, log]
  })
  child.unref()
  writeFileSync(PIDS_FILE, JSON.stringify({ ...readPids(), [name]: child.pid }))
}

type WaitForParams = {
  buildUrl: () => string
  label: string
  attemptsLeft?: number
}

const matchIsAnswering = async (buildUrl: WaitForParams['buildUrl']) => {
  try {
    const response = await fetch(buildUrl())

    return response.ok
  } catch {
    return false
  }
}

const waitFor = async ({
  buildUrl,
  label,
  attemptsLeft = READY_ATTEMPTS
}: WaitForParams): Promise<void> => {
  if (attemptsLeft === 0) {
    throw new Error(`${label} did not answer within ${READY_ATTEMPTS} s`)
  }

  if (await matchIsAnswering(buildUrl)) {
    return
  }

  await sleep(READY_POLL_MS)

  return waitFor({ buildUrl, label, attemptsLeft: attemptsLeft - 1 })
}

const COMMANDS = {
  ...createPageCommands({ evaluate, startNavigation }),
  connect: async () => {
    const { udid } = findDevice()
    findTunnelAddress()
    const xctestrun = findXctestrun() ?? buildWda()
    startDetached('cdp', 'pymobiledevice3', ['webinspector', 'cdp', '--native'])
    startDetached('wda', 'xcodebuild', [
      'test-without-building',
      '-xctestrun',
      xctestrun,
      '-destination',
      `id=${udid}`
    ])
    await waitFor({
      buildUrl: () => {
        return `${wdaUrl()}/status`
      },
      label: 'WebDriverAgent'
    })
    await waitFor({
      buildUrl: () => {
        return `http://${CDP_HOST}/json/list`
      },
      label: 'The Web Inspector bridge'
    })
    const session = await findSession()
    await wda(`/session/${session}/appium/settings`, {
      settings: {
        waitForIdleTimeout: 0,
        animationCoolOffTimeout: 0,
        mjpegServerFramerate: 60,
        mjpegScalingFactor: 50
      }
    })
    console.log('connected: Web Inspector bridge on 9222, WebDriverAgent ready')
  },
  pages: async () => {
    for (const page of await listPages()) {
      console.log(page.url)
    }
  },
  open: async ([urlArgument]: string[]) => {
    const url = requireArgument(urlArgument, 'url')
    run('xcrun', [
      'devicectl',
      'device',
      'process',
      'launch',
      '--device',
      findDevice().identifier,
      '--payload-url',
      url,
      'com.apple.mobilesafari'
    ])
    await evaluate(url, LOADED)
    console.log(`opened ${url}`)
  },
  tap: async ([urlPart, selectorArgument]: string[]) => {
    const selector = requireArgument(selectorArgument, 'css-selector')
    const point = POINT_SCHEMA.parse(
      await evaluate(
        requireArgument(urlPart, 'url-part'),
        elementCenterExpression(selector)
      )
    )

    if (!point) {
      throw new Error(`No element matches ${selector}`)
    }

    const screen = WDA_SCREEN_SCHEMA.parse(await wda('/wda/screen'))
    const x = Math.round(point.x)
    const y = Math.round(point.y + screen.statusBarSize.height)
    await touch([
      { type: 'pointerMove', duration: 0, x, y },
      { type: 'pointerDown', button: 0 },
      { type: 'pause', duration: TAP_HOLD_MS },
      { type: 'pointerUp', button: 0 }
    ])
    console.log(`tapped ${selector} at ${x},${y}`)
  },
  swipe: async ([
    fromYArgument,
    toYArgument,
    durationMs = '80',
    holdMs = '0',
    x = '195'
  ]: string[]) => {
    const fromY = requireArgument(fromYArgument, 'fromY')
    const toY = requireArgument(toYArgument, 'toY')
    await touch([
      { type: 'pointerMove', duration: 0, x: Number(x), y: Number(fromY) },
      { type: 'pointerDown', button: 0 },
      {
        type: 'pointerMove',
        duration: Number(durationMs),
        x: Number(x),
        y: Number(toY)
      },
      { type: 'pause', duration: Number(holdMs) },
      { type: 'pointerUp', button: 0 }
    ])
    console.log(
      `swiped ${fromY} to ${toY} in ${durationMs} ms, held ${holdMs} ms`
    )
  },
  size: async () => {
    const session = await findSession()
    console.log(JSON.stringify(await wda(`/session/${session}/window/size`)))
  },
  shot: async ([fileArgument]: string[]) => {
    const file = requireArgument(fileArgument, 'png')
    writeFileSync(
      file,
      Buffer.from(z.string().parse(await wda('/screenshot')), 'base64')
    )
    console.log(`saved ${file}`)
  },
  record: ([secondsArgument, fileArgument]: string[]) => {
    const seconds = requireArgument(secondsArgument, 'seconds')
    const file = requireArgument(fileArgument, 'mp4')
    execFileSync('ffmpeg', [
      '-loglevel',
      'error',
      '-y',
      '-use_wallclock_as_timestamps',
      '1',
      '-f',
      'mjpeg',
      '-t',
      seconds,
      '-i',
      wdaUrl(MJPEG_PORT),
      '-vf',
      'scale=trunc(iw/2)*2:trunc(ih/2)*2',
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      file
    ])
    console.log(`saved ${file}`)
  },
  sheet: saveContactSheet,
  clean: () => {
    for (const [name, pid] of Object.entries(readPids())) {
      try {
        process.kill(pid)
        console.log(`stopped ${name}`)
      } catch {
        console.log(`${name} already stopped`)
      }
    }

    rmSync(PIDS_FILE, { force: true })
  }
}

await runCommand(
  COMMANDS,
  'Usage: node iphone.ts <connect|pages|open|goto|clean-state|eval|frames|tap|swipe|size|shot|record|sheet|clean> [args]'
)

import { execFileSync, spawn } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { z } from 'zod'
import {
  requireArgument,
  runCommand,
  saveContactSheet
} from './command-line.ts'
import { createPageCommands } from './page-commands.ts'
import {
  fetchPages,
  openPageSocket,
  PAGE_VALUE_SCHEMA,
  type PageMessage,
  type PageValue,
  parseMessage,
  readValue
} from './page-connection.ts'
import {
  elementCenterExpression,
  LOADED,
  settleExpression,
  takeOutcomeExpression
} from './page-state.ts'

// oxlint-disable-next-line node/no-process-env -- a Mac with another signing team picks its own bundle through the shell
const { WDA_BUNDLE_ID = 'io.petitmeme.WebDriverAgentRunner' } = process.env

const STATE_DIR = join(homedir(), '.cache/phone-skill')
const WDA_SOURCE = join(STATE_DIR, 'appium-ios')
const WDA_PROJECT = join(
  WDA_SOURCE,
  'packages/webdriveragent/WebDriverAgent.xcodeproj'
)
const WDA_BUILD = join(STATE_DIR, 'wda-build')
const PIDS_FILE = join(STATE_DIR, 'pids.json')
const CDP_HOST = '127.0.0.1:9222'
const WDA_PORT = 8100
const MJPEG_PORT = 9100
const MAX_OUTPUT_BYTES = 67_108_864
const READY_ATTEMPTS = 90
const READY_POLL_MS = 1000
const EVAL_TIMEOUT_MS = 60_000
const EVAL_POLL_MS = 50
const MILLISECONDS_PER_SECOND = 1000
const SLOT_RANGE = 1_000_000
const TAP_HOLD_MS = 50

const PIDS_SCHEMA = z.record(z.string(), z.number())

const DEVICES_SCHEMA = z.object({
  result: z.object({ devices: z.array(z.unknown()) })
})

const PAIRED_IPHONE_SCHEMA = z.object({
  identifier: z.string(),
  hardwareProperties: z.object({
    platform: z.literal('iOS'),
    udid: z.string()
  }),
  connectionProperties: z.object({ pairingState: z.literal('paired') })
})

const WDA_ANSWER_SCHEMA = z.object({ value: z.unknown() })
const WDA_STATUS_SCHEMA = z.object({ sessionId: z.string().nullish() })
const WDA_SESSION_SCHEMA = z.object({ sessionId: z.string() })
const WDA_SCREEN_SCHEMA = z.object({
  statusBarSize: z.object({ height: z.number() })
})

const SETTLED_SCHEMA = z.string().nullable()
const OUTCOME_SCHEMA = z.object({
  value: PAGE_VALUE_SCHEMA,
  error: z.string().optional()
})

const POINT_SCHEMA = z.object({ x: z.number(), y: z.number() }).nullable()

const run = (command: string, args: string[]) => {
  return execFileSync(command, args, {
    encoding: 'utf8',
    maxBuffer: MAX_OUTPUT_BYTES
  })
}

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

const findDevice = () => {
  const output = join(tmpdir(), `devicectl-${process.pid}.json`)
  run('xcrun', ['devicectl', 'list', 'devices', '--json-output', output])
  const { result } = DEVICES_SCHEMA.parse(
    JSON.parse(readFileSync(output, 'utf8'))
  )
  rmSync(output)
  const iphones = result.devices.flatMap((device) => {
    const iphone = PAIRED_IPHONE_SCHEMA.safeParse(device)

    return iphone.success ? [iphone.data] : []
  })
  const [iphone] = iphones

  if (!iphone || iphones.length > 1) {
    throw new Error(
      `Expected one paired iPhone, found ${iphones.length}: plug it in with the cable and unlock it`
    )
  }

  return { identifier: iphone.identifier, udid: iphone.hardwareProperties.udid }
}

const findTunnelAddress = () => {
  const details = run('xcrun', [
    'devicectl',
    'device',
    'info',
    'details',
    '--device',
    findDevice().identifier
  ])
  const address = /tunnelIPAddress: (?<address>\S+)/u.exec(details)?.groups
    ?.address

  if (address === undefined) {
    throw new Error(
      'No CoreDevice tunnel: plug the iPhone in with the cable and unlock it'
    )
  }

  return address
}

const wdaUrl = (port = WDA_PORT) => {
  return `http://[${findTunnelAddress()}]:${port}`
}

const wda = async (path: string, body?: Record<string, unknown>) => {
  const init =
    body === undefined
      ? {}
      : {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body)
        }
  const response = await fetch(`${wdaUrl()}${path}`, init)

  return WDA_ANSWER_SCHEMA.parse(await response.json()).value
}

const findSession = async () => {
  const response = await fetch(`${wdaUrl()}/status`)
  const status = WDA_STATUS_SCHEMA.parse(await response.json())

  if (status.sessionId) {
    return status.sessionId
  }

  const created = await wda('/session', { capabilities: { alwaysMatch: {} } })

  return WDA_SESSION_SCHEMA.parse(created).sessionId
}

const touch = async (actions: Record<string, string | number>[]) => {
  const session = await findSession()
  await wda(`/session/${session}/actions`, {
    actions: [
      {
        type: 'pointer',
        id: 'finger',
        parameters: { pointerType: 'touch' },
        actions
      }
    ]
  })
}

const findTeam = () => {
  const certificate = run('security', [
    'find-certificate',
    '-c',
    'Apple Development',
    '-p'
  ])
  const subject = execFileSync('openssl', ['x509', '-noout', '-subject'], {
    input: certificate,
    encoding: 'utf8'
  })
  const team = /OU\s*=\s*(?<team>[A-Z0-9]{10})/u.exec(subject)?.groups?.team

  if (team === undefined) {
    throw new Error(
      'No Apple Development certificate: sign in to Xcode › Settings › Accounts'
    )
  }

  return team
}

const findXctestrun = () => {
  const products = join(WDA_BUILD, 'Build/Products')

  if (!existsSync(products)) {
    return null
  }

  const file = readdirSync(products).find((name) => {
    return name.endsWith('.xctestrun')
  })

  return file === undefined ? null : join(products, file)
}

const buildWda = () => {
  if (!existsSync(WDA_PROJECT)) {
    mkdirSync(STATE_DIR, { recursive: true })
    run('git', [
      'clone',
      '--depth',
      '1',
      '--filter=blob:none',
      '--sparse',
      'https://github.com/appium/appium-ios.git',
      WDA_SOURCE
    ])
    run('git', [
      '-C',
      WDA_SOURCE,
      'sparse-checkout',
      'set',
      'packages/webdriveragent'
    ])
  }

  run('xcodebuild', [
    'build-for-testing',
    '-project',
    WDA_PROJECT,
    '-scheme',
    'WebDriverAgentRunner',
    '-destination',
    `id=${findDevice().udid}`,
    '-derivedDataPath',
    WDA_BUILD,
    '-allowProvisioningUpdates',
    `DEVELOPMENT_TEAM=${findTeam()}`,
    'CODE_SIGN_STYLE=Automatic',
    `PRODUCT_BUNDLE_IDENTIFIER=${WDA_BUNDLE_ID}`
  ])

  const xctestrun = findXctestrun()

  if (xctestrun === null) {
    throw new Error('The WebDriverAgent build left no .xctestrun file')
  }

  return xctestrun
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

const listPages = async () => {
  return fetchPages(CDP_HOST)
}

const connectPage = async (urlPart: string) => {
  return openPageSocket({
    listPages,
    urlPart,
    notFoundMessage: `No Safari tab matches "${urlPart}". Open it first with: iphone.ts open <url>`
  })
}

type RuntimeEvaluateParams = {
  socket: WebSocket
  id: number
  expression: string
}

const runtimeEvaluate = async ({
  socket,
  id,
  expression
}: RuntimeEvaluateParams) => {
  const message = await new Promise<PageMessage>((resolve) => {
    const onMessage = (event: MessageEvent) => {
      const answer = parseMessage(event.data)

      if (answer.id === id) {
        socket.removeEventListener('message', onMessage)
        resolve(answer)
      }
    }
    socket.addEventListener('message', onMessage)
    socket.send(
      JSON.stringify({
        id,
        method: 'Runtime.evaluate',
        params: { expression, returnByValue: true }
      })
    )
  })

  return readValue(message)
}

type WaitForOutcomeParams = {
  socket: WebSocket
  id: number
  slot: string
  deadline: number
}

const waitForOutcome = async ({
  socket,
  id,
  slot,
  deadline
}: WaitForOutcomeParams): Promise<PageValue> => {
  if (Date.now() >= deadline) {
    throw new Error(
      `Evaluation did not settle within ${EVAL_TIMEOUT_MS / MILLISECONDS_PER_SECOND} s`
    )
  }

  const settled = SETTLED_SCHEMA.parse(
    await runtimeEvaluate({
      socket,
      id,
      expression: takeOutcomeExpression(slot)
    })
  )

  if (settled === 'navigated') {
    throw new Error(
      'The page navigated before the evaluation settled: wait with goto, or evaluate on the new page'
    )
  }

  if (settled !== null) {
    const outcome = OUTCOME_SCHEMA.parse(JSON.parse(settled))

    if (outcome.error) {
      throw new Error(outcome.error)
    }

    return outcome.value
  }

  await sleep(EVAL_POLL_MS)

  return waitForOutcome({ socket, id: id + 1, slot, deadline })
}

const evaluate = async (urlPart: string, expression: string) => {
  const socket = await connectPage(urlPart)
  const slot = `__phoneEval${Date.now()}${Math.round(Math.random() * SLOT_RANGE)}`

  try {
    await runtimeEvaluate({
      socket,
      id: 1,
      expression: settleExpression(slot, expression)
    })

    return await waitForOutcome({
      socket,
      id: 2,
      slot,
      deadline: Date.now() + EVAL_TIMEOUT_MS
    })
  } finally {
    socket.close()
  }
}

const startNavigation = async (urlPart: string, expression: string) => {
  const socket = await connectPage(urlPart)
  const value = await runtimeEvaluate({ socket, id: 1, expression })
  socket.close()

  return value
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

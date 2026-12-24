import { execFileSync } from 'node:child_process'
import { existsSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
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
  type PageMessage,
  parseMessage,
  readValue
} from './page-connection.ts'
import { elementCenterExpression, LOADED } from './page-state.ts'

// oxlint-disable-next-line node/no-process-env -- the caller picks the port and the device of one run through the shell
const { CDP_PORT = '9223', ANDROID_SERIAL } = process.env

const SDK_ADB = join(homedir(), 'Library/Android/sdk/platform-tools/adb')
const ADB = existsSync(SDK_ADB) ? SDK_ADB : 'adb'
const APP_TAILSCALE = '/Applications/Tailscale.app/Contents/MacOS/Tailscale'
const TAILSCALE = existsSync(APP_TAILSCALE) ? APP_TAILSCALE : 'tailscale'
const SERIAL_ARGS = ANDROID_SERIAL ? ['-s', ANDROID_SERIAL] : []
const CDP_HOST = `127.0.0.1:${CDP_PORT}`
const MAX_OUTPUT_BYTES = 268_435_456
const RECORDING_FLUSH_MS = 800

const TAILNET_SCHEMA = z.object({
  Peer: z
    .record(
      z.string(),
      z.object({
        OS: z.string(),
        Online: z.boolean(),
        TailscaleIPs: z.array(z.string()).nullish()
      })
    )
    .nullish()
})

const POINT_SCHEMA = z.object({ x: z.number(), y: z.number() }).nullable()

const adb = (...args: string[]) => {
  return execFileSync(ADB, [...SERIAL_ARGS, ...args], {
    maxBuffer: MAX_OUTPUT_BYTES
  })
}

const listPages = async () => {
  adb('forward', `tcp:${CDP_PORT}`, 'localabstract:chrome_devtools_remote')

  return fetchPages(CDP_HOST)
}

const connect = async (urlPart: string) => {
  const socket = await openPageSocket({
    listPages,
    urlPart,
    notFoundMessage: `No Chrome tab matches "${urlPart}". Open it first with: android.ts open <url>`
  })
  let nextId = 0
  const pending = new Map<number, (message: PageMessage) => void>()

  socket.addEventListener('message', (event) => {
    const message = parseMessage(event.data)
    const id = message.id ?? 0
    const resolver = pending.get(id)

    if (resolver) {
      pending.delete(id)
      resolver(message)
    }
  })

  const send = async (method: string, params: Record<string, unknown>) => {
    nextId += 1
    const id = nextId
    socket.send(JSON.stringify({ id, method, params }))

    return new Promise<PageMessage>((resolve) => {
      pending.set(id, resolve)
    })
  }

  const evaluate = async (expression: string) => {
    const message = await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true
    })

    if (!message.result) {
      throw new Error('Evaluation failed')
    }

    return readValue(message)
  }

  return {
    send,
    evaluate,
    close: () => {
      socket.close()
    }
  }
}

const evaluateOnce = async (urlPart: string, expression: string) => {
  const page = await connect(urlPart)
  const value = await page.evaluate(expression)
  page.close()

  return value
}

const COMMANDS = {
  ...createPageCommands({
    evaluate: evaluateOnce,
    startNavigation: evaluateOnce
  }),
  devices: () => {
    console.log(execFileSync(ADB, ['devices', '-l']).toString())
  },
  pages: async () => {
    for (const page of await listPages()) {
      console.log(page.url)
    }
  },
  open: async ([urlArgument]: string[]) => {
    const url = requireArgument(urlArgument, 'url')
    adb(
      'shell',
      `am start -a android.intent.action.VIEW -d '${url}' com.android.chrome`
    )
    await evaluateOnce(url, LOADED)
    console.log(`opened ${url}`)
  },
  tap: async ([urlPart, selectorArgument]: string[]) => {
    const selector = requireArgument(selectorArgument, 'css-selector')
    const page = await connect(requireArgument(urlPart, 'url-part'))
    const point = POINT_SCHEMA.parse(
      await page.evaluate(elementCenterExpression(selector))
    )

    if (!point) {
      throw new Error(`No element matches ${selector}`)
    }

    await page.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [point]
    })
    await page.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: []
    })
    page.close()
    console.log(
      `tapped ${selector} at ${Math.round(point.x)},${Math.round(point.y)}`
    )
  },
  shot: ([fileArgument]: string[]) => {
    const file = requireArgument(fileArgument, 'png')
    writeFileSync(file, adb('exec-out', 'screencap', '-p'))
    console.log(`saved ${file}`)
  },
  record: async ([secondsArgument, fileArgument, size]: string[]) => {
    const seconds = requireArgument(secondsArgument, 'seconds')
    const file = requireArgument(fileArgument, 'mp4')
    const remote = `/sdcard/phone-${Date.now()}.mp4`
    const sizeArgs = size ? ['--size', size] : []
    adb(
      'shell',
      'screenrecord',
      '--time-limit',
      seconds,
      '--bit-rate',
      '12000000',
      ...sizeArgs,
      remote
    )
    await sleep(RECORDING_FLUSH_MS)
    adb('pull', remote, file)
    adb('shell', 'rm', remote)
    console.log(`saved ${file}`)
  },
  sheet: saveContactSheet,
  connect: ([port]: string[]) => {
    if (!port) {
      throw new Error(
        'Pass the port shown on the phone under Developer options › Wireless debugging'
      )
    }

    const status = TAILNET_SCHEMA.parse(
      JSON.parse(
        execFileSync(TAILSCALE, ['status', '--json'], { encoding: 'utf8' })
      )
    )
    const phones = Object.values(status.Peer ?? {}).filter((peer) => {
      return peer.OS === 'android' && peer.Online
    })
    const [phone] = phones

    if (!phone || phones.length > 1) {
      throw new Error(
        `Expected one online Android device on the tailnet, found ${phones.length}`
      )
    }

    const [address] = phone.TailscaleIPs ?? []

    if (address === undefined) {
      throw new Error('The Android device has no address on the tailnet')
    }

    process.stdout.write(execFileSync(ADB, ['connect', `${address}:${port}`]))
  },
  adb: (args: string[]) => {
    process.stdout.write(adb(...args))
  },
  clean: () => {
    adb('forward', '--remove-all')
    adb('reverse', '--remove-all')
    execFileSync(ADB, ['disconnect'])
    console.log('forwards, reverses and wireless connection removed')
  },
  awake: () => {
    const power = /mWakefulness=(?<state>\w+)/u.exec(
      adb('shell', 'dumpsys', 'power').toString()
    )
    const keyguard = /isKeyguardShowing=(?<state>\w+)/u.exec(
      adb('shell', 'dumpsys', 'window').toString()
    )
    console.log(
      JSON.stringify({
        wakefulness: power?.groups?.state,
        locked: keyguard?.groups?.state === 'true'
      })
    )
  }
}

await runCommand(
  COMMANDS,
  'Usage: node android.ts <connect|devices|awake|pages|open|goto|clean-state|tap|eval|frames|shot|record|sheet|adb|clean> [args]'
)

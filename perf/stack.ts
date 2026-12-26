import { type ChildProcess, spawn } from 'node:child_process'
import { once } from 'node:events'
import { createWriteStream } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { setTimeout as sleep } from 'node:timers/promises'
import { OUTSIDE_SERVICES_READY } from '../e2e/emulators/emulator'
import { E2E_ENV } from '../e2e/env'
import { PERF_BASE_URL } from './catalogue'
import { startLatencyProxy } from './latency-proxy'
import { buildDirectory, oneWayDelayMs } from './options'
import { seedPerfDatabase } from './seed'

const PROXY_PORT = 3111
export const RUN_DIRECTORY = 'perf/.run'
const APP_ENV_FILE = `${RUN_DIRECTORY}/app.env`
const APP_READY_ATTEMPTS = 120
const APP_READY_POLL_MS = 250

const children: ChildProcess[] = []

const startInOwnGroup = (program: string, args: string[], logName: string) => {
  const child = spawn(program, args, {
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: true
  })
  const log = createWriteStream(`${RUN_DIRECTORY}/${logName}.log`)
  child.stdout.pipe(log)
  child.stderr.pipe(log)
  children.push(child)

  return child
}

const waitForLine = async (child: ChildProcess, line: string) => {
  let output = ''

  await new Promise<void>((resolve, reject) => {
    child.stdout?.on('data', (chunk: Buffer) => {
      output += chunk.toString()

      if (output.includes(line)) {
        resolve()
      }
    })
    child.once('exit', (code) => {
      reject(new Error(`Exited with ${code} before "${line}":\n${output}`))
    })
  })
}

const matchIsAppAnswering = async () => {
  try {
    const response = await fetch(`${PERF_BASE_URL}/health`)

    return response.ok
  } catch {
    return false
  }
}

const waitForApp = async (attemptsLeft = APP_READY_ATTEMPTS): Promise<void> => {
  if (await matchIsAppAnswering()) {
    return
  }

  if (attemptsLeft === 0) {
    throw new Error('The app never answered /health')
  }

  await sleep(APP_READY_POLL_MS)

  return waitForApp(attemptsLeft - 1)
}

const syncAlgolia = async () => {
  const response = await fetch(`${PERF_BASE_URL}/api/cron/sync-algolia`, {
    headers: { authorization: `Bearer ${E2E_ENV.CRON_SECRET}` }
  })

  if (!response.ok) {
    throw new Error(`Algolia sync failed: ${response.status}`)
  }
}

const VITE_NODE = [
  'exec',
  'vite-node',
  '--config',
  'e2e/emulators/vite.config.ts'
]

const writeAppEnvBehindProxy = async () => {
  const proxiedDatabase = new URL(E2E_ENV.DATABASE_URL)
  proxiedDatabase.port = String(PROXY_PORT)
  const e2eEnv = await readFile('.env.e2e', 'utf8')

  await mkdir(RUN_DIRECTORY, { recursive: true })
  await writeFile(
    APP_ENV_FILE,
    e2eEnv.replace(
      /^DATABASE_URL=.*$/mu,
      `DATABASE_URL=${proxiedDatabase.href}`
    )
  )
}

export const startStack = async () => {
  await mkdir(RUN_DIRECTORY, { recursive: true })
  const emulators = startInOwnGroup(
    'pnpm',
    [...VITE_NODE, 'e2e/emulators/index.ts'],
    'emulators'
  )
  await waitForLine(emulators, OUTSIDE_SERVICES_READY)
  await seedPerfDatabase()

  const database = new URL(E2E_ENV.DATABASE_URL)
  const proxy = await startLatencyProxy({
    listenPort: PROXY_PORT,
    target: { host: database.hostname, port: Number(database.port) },
    oneWayDelayMs
  })

  await writeAppEnvBehindProxy()
  startInOwnGroup(
    'pnpm',
    [
      'exec',
      'dotenv',
      'run',
      '--quiet',
      '--override',
      '-f',
      APP_ENV_FILE,
      '--',
      'node',
      '--import',
      './e2e/network-guard.ts',
      `${buildDirectory}/server/index.mjs`
    ],
    'app'
  )
  await waitForApp()
  await syncAlgolia()

  return proxy
}

export const stopStack = async () => {
  await Promise.all(
    children.toReversed().map(async (child) => {
      if (child.exitCode !== null || child.pid === undefined) {
        return
      }

      const exited = once(child, 'exit')
      process.kill(-child.pid, 'SIGTERM')
      await exited
    })
  )
}

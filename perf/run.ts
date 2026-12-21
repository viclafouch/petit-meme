import { type ChildProcess, spawn } from 'node:child_process'
import { once } from 'node:events'
import { createWriteStream, existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { setTimeout as sleep } from 'node:timers/promises'
import { parseArgs } from 'node:util'
import { z } from 'zod'
import { OUTSIDE_SERVICES_READY } from '../e2e/emulators/emulator'
import { E2E_ENV } from '../e2e/env'
import {
  PERF_BASE_URL,
  PERF_REQUEST_SCHEMA,
  type PerfRequest,
  buildCatalogue,
  buildEdgeCases,
  signInPerfUsers
} from './catalogue'
import {
  CONTRACT_LOCK_PATH,
  recordContract,
  toContractKey,
  verifyContract
} from './contract'
import { SIGNED_IN_USER_COUNT, readTodayUtcMidnight } from './dataset'
import { startLatencyProxy } from './latency-proxy'
import { seedPerfDatabase } from './seed'

const PROXY_PORT = 3111
const RUN_DIRECTORY = 'perf/.run'
const APP_ENV_FILE = `${RUN_DIRECTORY}/app.env`
const FRA1_TO_NEON_ONE_WAY_DELAY_MS = 1
const APP_READY_ATTEMPTS = 120
const APP_READY_POLL_MS = 250
const PRINTED_FAILURES = 40
const HTTP_SUCCESS_MIN = 200
const HTTP_SUCCESS_END = 300

const DURATIONS = {
  warmUp: '8s',
  mixed: '30s',
  alone: '30s',
  contractUnderLoad: '45s',
  quiet: '165s'
} as const

const ISOLATED_ENDPOINTS = [
  'getMemeWithPlaybackUrl',
  'listMemes',
  'ssrCategoryPage',
  'listRelatedMemes',
  'ssrMemePage',
  'getMemePlaybackUrl',
  'getMeme',
  'ssrHome'
] as const

const { values: options, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    build: { type: 'string', default: '.output' },
    against: { type: 'string' },
    'db-delay': {
      type: 'string',
      default: String(FRA1_TO_NEON_ONE_WAY_DELAY_MS)
    }
  }
})
const [command = 'verify', label = 'run'] = positionals
const buildDirectory = options.build
const oneWayDelayMs = Number(options['db-delay'])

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

const runToEnd = async (program: string, args: string[]) => {
  const child = spawn(program, args, { stdio: 'inherit' })
  const code = await new Promise<number | null>((resolve) => {
    child.once('exit', resolve)
  })

  if (code !== 0) {
    throw new Error(`${program} ${args.join(' ')} exited with ${code}`)
  }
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

const startStack = async () => {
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

const stopStack = async () => {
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

const LOCK_STATUS_SCHEMA = z.object({
  entries: z.record(z.string(), z.object({ status: z.number() }))
})

const matchIsSuccessStatus = (status: number) => {
  return status >= HTTP_SUCCESS_MIN && status < HTTP_SUCCESS_END
}

const keepPathsAnsweringSuccess = async (catalogue: PerfRequest[]) => {
  const lock = LOCK_STATUS_SCHEMA.safeParse(
    JSON.parse(await readFile(CONTRACT_LOCK_PATH, 'utf8'))
  )

  if (!lock.success) {
    return catalogue
  }

  return catalogue.filter((request) => {
    return matchIsSuccessStatus(
      lock.data.entries[toContractKey(request)]?.status ?? 0
    )
  })
}

const toLoadRequestsPath = (directory: string) => {
  return `${directory}/perf-requests.json`
}

const buildLoadRequests = async (directory: string) => {
  return keepPathsAnsweringSuccess(await buildCatalogue(directory))
}

const saveLoadRequestsInBuild = async () => {
  const requests = await buildLoadRequests(buildDirectory)
  await writeFile(toLoadRequestsPath(buildDirectory), JSON.stringify(requests))
  console.log(`Saved ${requests.length} requests in ${buildDirectory}`)

  return true
}

const readLoadRequests = async (directory: string) => {
  const path = toLoadRequestsPath(directory)

  return existsSync(path)
    ? z
        .array(PERF_REQUEST_SCHEMA)
        .parse(JSON.parse(await readFile(path, 'utf8')))
    : buildLoadRequests(directory)
}

const keepPathsOfBothBuilds = (
  requests: PerfRequest[],
  otherRequests: PerfRequest[]
) => {
  const requestByKey = new Map(
    requests.map((request) => {
      return [toContractKey(request), request]
    })
  )

  return otherRequests
    .map(toContractKey)
    .toSorted()
    .flatMap((key) => {
      return requestByKey.get(key) ?? []
    })
}

const writeLoadCatalogue = async () => {
  const requests = await readLoadRequests(buildDirectory)

  await writeFile(
    `${RUN_DIRECTORY}/catalogue.json`,
    JSON.stringify(
      options.against
        ? keepPathsOfBothBuilds(
            requests,
            await readLoadRequests(options.against)
          )
        : requests
    )
  )
}

const buildContractRequests = async () => {
  const sessionCookies = await signInPerfUsers(SIGNED_IN_USER_COUNT)
  const [catalogue, edgeCases] = await Promise.all([
    buildCatalogue(buildDirectory),
    buildEdgeCases({ buildDirectory, sessionCookies })
  ])

  return [...catalogue, ...edgeCases]
}

const runK6 = (mode: string, runLabel: string, duration: string) => {
  return runToEnd('k6', [
    'run',
    '--quiet',
    '-e',
    `PERF_MODE=${mode}`,
    '-e',
    `PERF_LABEL=${runLabel}`,
    '-e',
    `PERF_DURATION=${duration}`,
    'perf/load.k6.ts'
  ])
}

const reportContract = ({
  checked,
  failures
}: Awaited<ReturnType<typeof verifyContract>>) => {
  console.log(`Contract: ${checked} paths, ${failures.length} broken`)
  const brokenByEndpoint = Map.groupBy(failures, (failure) => {
    return failure.split(' ')[0]
  })

  for (const [endpoint, broken] of brokenByEndpoint) {
    console.log(`  ${endpoint}: ${broken.length}`)
  }

  for (const failure of failures.slice(0, PRINTED_FAILURES)) {
    console.log(`  ✗ ${failure}`)
  }

  return failures.length === 0
}

const CONTRACT_REPORT_PATH = `${RUN_DIRECTORY}/contract-report.md`
const CONTRACT_REPORT_MARKER = '<!-- contract-report -->'

type ContractPass = {
  name: string
  result: Awaited<ReturnType<typeof verifyContract>>
}

const toReportRow = (failure: string) => {
  const [path = failure, reason = ''] = failure.split(/: (.*)/su)

  return `| \`${path}\` | ${reason.replaceAll('|', '\\|')} |`
}

const writeContractReport = async (passes: readonly ContractPass[]) => {
  const failures = passes.flatMap(({ result }) => {
    return result.failures
  })
  const checked = passes[0]?.result.checked ?? 0
  const title =
    failures.length === 0
      ? `### 🔒 Contract · ✅ ${checked} paths answer as locked`
      : `### 🔒 Contract · ❌ ${failures.length} answers differ from the lock`
  const counts = passes
    .map(({ name, result }) => {
      return `${name}: ${result.failures.length} broken`
    })
    .join(' · ')
  const details =
    failures.length === 0
      ? []
      : [
          '| Path | What differs |',
          '| --- | --- |',
          ...failures.slice(0, PRINTED_FAILURES).map(toReportRow),
          '',
          'The bodies of these paths are in the `contract-run` artifact of the run. A change meant to answer differently records the lock again: `pnpm perf record`.'
        ]

  await writeFile(
    CONTRACT_REPORT_PATH,
    [CONTRACT_REPORT_MARKER, title, '', counts, '', ...details, ''].join('\n')
  )
}

const verifyQuietThenUnderLoad = async () => {
  const requests = await buildContractRequests()
  await writeLoadCatalogue()
  const seedDay = readTodayUtcMidnight()
  const quiet = await verifyContract({ requests, seedDay, label: 'quiet' })
  const isQuietOk = reportContract(quiet)
  const [underLoad] = await Promise.all([
    verifyContract({ requests, seedDay, label: 'under-load' }),
    runK6('mixed', `${label}-contract`, DURATIONS.contractUnderLoad)
  ])
  console.log('Under load:')
  const isUnderLoadOk = reportContract(underLoad)

  await writeContractReport([
    { name: 'Quiet', result: quiet },
    { name: 'Under load', result: underLoad }
  ])

  return isQuietOk && isUnderLoadOk
}

const runEachEndpointAlone = async () => {
  await ISOLATED_ENDPOINTS.reduce(async (previous, endpoint) => {
    await previous
    await runK6(endpoint, label, DURATIONS.alone)
  }, Promise.resolve())
}

const runCommand = async () => {
  switch (command) {
    case 'record': {
      const recorded = await recordContract(
        await buildContractRequests(),
        readTodayUtcMidnight()
      )
      console.log(`Recorded ${recorded} paths`)

      return true
    }
    case 'verify': {
      return verifyQuietThenUnderLoad()
    }
    case 'quiet': {
      await writeLoadCatalogue()
      await runK6('quiet', label, DURATIONS.quiet)

      return true
    }
    case 'mixed':
    case 'load': {
      await writeLoadCatalogue()
      await runK6('mixed', `${label}-warmup`, DURATIONS.warmUp)

      if (command === 'load') {
        await runEachEndpointAlone()
      }

      await runK6('mixed', label, DURATIONS.mixed)

      return true
    }
    case 'serve': {
      console.log(`Serving ${PERF_BASE_URL} until Ctrl+C`)
      await once(process, 'SIGINT')

      return true
    }
    default: {
      throw new Error(`Unknown command ${command}`)
    }
  }
}

const main = async () => {
  if (command === 'requests') {
    return saveLoadRequestsInBuild()
  }

  const proxy = await startStack()

  try {
    console.log('Stack ready')

    return await runCommand()
  } finally {
    proxy.close()
    await stopStack()
  }
}

const isSuccess = await main()
process.exit(isSuccess ? 0 : 1)

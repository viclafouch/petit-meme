import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { z } from 'zod'
import {
  PERF_BASE_URL,
  PERF_REQUEST_SCHEMA,
  type PerfRequest,
  buildCatalogue,
  signInPerfUsers
} from './catalogue'
import {
  CONTRACT_LOCK_PATH,
  recordContract,
  toContractKey,
  verifyContract
} from './contract'
import { SIGNED_IN_USER_COUNT, readTodayUtcMidnight } from './dataset'
import { buildEdgeCases } from './edge-cases'
import { buildDirectory, options, positionals } from './options'
import { RUN_DIRECTORY, startStack, stopStack } from './stack'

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

const [command = 'verify', label = 'run'] = positionals

const runToEnd = async (program: string, args: string[]) => {
  const child = spawn(program, args, { stdio: 'inherit' })
  const code = await new Promise<number | null>((resolve) => {
    child.once('exit', resolve)
  })

  if (code !== 0) {
    throw new Error(`${program} ${args.join(' ')} exited with ${code}`)
  }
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

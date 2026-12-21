import { check, randomSeed, sleep } from 'k6'
import { scenario } from 'k6/execution'
import http from 'k6/http'
import { Rate } from 'k6/metrics'
import type { Options } from 'k6/options'

type PerfRequest = {
  endpoint: string
  name: string
  url: string
  headers: Record<string, string>
}

type EndpointSummary = {
  count: number
  p50: number | undefined
  p95: number | undefined
  p99: number | undefined
  max: number | undefined
  errorRate: number
}

type SummaryData = {
  metrics: Record<string, { values?: Record<string, number> } | undefined>
}

const matchIsPerfRequest = (value: unknown): value is PerfRequest => {
  return (
    typeof value === 'object' &&
    value !== null &&
    'endpoint' in value &&
    'url' in value &&
    'headers' in value
  )
}

const parsedCatalogue: unknown = JSON.parse(open('./.run/catalogue.json'))
const catalogue = Array.isArray(parsedCatalogue)
  ? parsedCatalogue.filter(matchIsPerfRequest)
  : []
const MODE = __ENV.PERF_MODE ?? 'mixed'
const DURATION = __ENV.PERF_DURATION ?? '60s'
const LABEL = __ENV.PERF_LABEL ?? 'run'
const ALONE_RATE = 20
const QUIET_ENDPOINT = 'getMemeWithPlaybackUrl'
const QUIET_INTERVAL = '15s'
const PRE_ALLOCATED_VUS = 20
const MAX_VUS = 200
const ADDRESS_BYTE_MAX = 254
const HTTP_SUCCESS_MIN = 200
const HTTP_SUCCESS_END = 300
const SERVER_FN_PATH = '/_serverFn/'
const SERVER_FN_BODY_KEYS = /^\{"t":\d+,"i":\d+,"p":\{"k":\[(?<keys>[^\]]*)\]/u
const WARM_UP_FIRST_SEED = 1_000_000

const PRODUCTION_MIX_PER_SECOND = {
  getMemeWithPlaybackUrl: 12,
  ssrCategoryPage: 9,
  listMemes: 8,
  ssrMemePage: 5,
  listRelatedMemes: 4,
  ssrHome: 3,
  getMemePlaybackUrl: 2,
  getMeme: 2
} as const satisfies Record<string, number>

const readMixRate = (endpoint: string) => {
  return Object.entries(PRODUCTION_MIX_PER_SECOND).find(([name]) => {
    return name === endpoint
  })?.[1]
}

const failedRequests = new Rate('failed_requests')

const requestsByEndpoint = Map.groupBy(catalogue, (request) => {
  return request.endpoint
})

const resolveEndpoints = () => {
  if (MODE === 'mixed') {
    return Object.keys(PRODUCTION_MIX_PER_SECOND)
  }

  return [MODE === 'quiet' ? QUIET_ENDPOINT : MODE]
}

const endpoints = resolveEndpoints()

const resolveArrival = (endpoint: string) => {
  if (MODE === 'mixed') {
    return { rate: readMixRate(endpoint) ?? 1, timeUnit: '1s' }
  }

  return MODE === 'quiet'
    ? { rate: 1, timeUnit: QUIET_INTERVAL }
    : { rate: ALONE_RATE, timeUnit: '1s' }
}

export const options: Options = {
  discardResponseBodies: true,
  summaryTrendStats: ['med', 'p(95)', 'p(99)', 'max', 'count'],
  scenarios: Object.fromEntries(
    endpoints.map((endpoint) => {
      return [
        endpoint,
        {
          executor: 'constant-arrival-rate',
          exec: 'hit',
          env: { ENDPOINT: endpoint },
          ...resolveArrival(endpoint),
          duration: DURATION,
          preAllocatedVUs: PRE_ALLOCATED_VUS,
          maxVUs: MAX_VUS,
          tags: { endpoint }
        }
      ]
    })
  ),
  thresholds: Object.fromEntries(
    endpoints.flatMap((endpoint) => {
      return [
        [`http_req_duration{endpoint:${endpoint}}`, ['max>=0']],
        [`failed_requests{endpoint:${endpoint}}`, ['rate>=0']]
      ]
    })
  )
}

const pickAddressByte = () => {
  return Math.floor(Math.random() * ADDRESS_BYTE_MAX) + 1
}

const pickVisitorAddress = () => {
  return `10.${pickAddressByte()}.${pickAddressByte()}.${pickAddressByte()}`
}

const drawSameSequenceOnEveryBuild = (endpoint: string) => {
  const firstSeed = LABEL.endsWith('-warmup') ? WARM_UP_FIRST_SEED : 0

  randomSeed(
    firstSeed +
      scenario.iterationInTest * endpoints.length +
      endpoints.indexOf(endpoint)
  )
}

const desynchronizeFromOtherEndpoints = (endpoint: string) => {
  const secondsBetweenRequests = 1 / (readMixRate(endpoint) ?? 1)

  sleep(Math.random() * secondsBetweenRequests)
}

const matchHoldsServerFnResult = (body: unknown) => {
  return (
    typeof body === 'string' &&
    SERVER_FN_BODY_KEYS.exec(body)?.groups?.keys?.includes('"result"') === true
  )
}

export const hit = () => {
  const endpoint = __ENV.ENDPOINT ?? ''
  const requests = requestsByEndpoint.get(endpoint) ?? []
  drawSameSequenceOnEveryBuild(endpoint)
  const request = requests[Math.floor(Math.random() * requests.length)]

  if (!request) {
    return
  }

  if (MODE === 'mixed') {
    desynchronizeFromOtherEndpoints(endpoint)
  }

  const isServerFn = request.url.includes(SERVER_FN_PATH)
  const response = http.get(request.url, {
    headers: { ...request.headers, 'x-real-ip': pickVisitorAddress() },
    redirects: 0,
    responseType: isServerFn ? 'text' : 'none',
    tags: { name: request.endpoint }
  })
  const isSuccess =
    response.status >= HTTP_SUCCESS_MIN &&
    response.status < HTTP_SUCCESS_END &&
    (!isServerFn || matchHoldsServerFnResult(response.body))

  check(response, {
    'answers without an error': () => {
      return isSuccess
    }
  })
  failedRequests.add(!isSuccess)

  if (!isSuccess) {
    console.error(
      `Failed ${request.endpoint} ${response.status} ${response.error} ${request.name}`
    )
  }
}

const summarizeEndpoint = (data: SummaryData, endpoint: string) => {
  const filter = endpoint === 'all' ? '' : `{endpoint:${endpoint}}`
  const duration = data.metrics[`http_req_duration${filter}`]?.values ?? {}
  const failed = data.metrics[`failed_requests${filter}`]?.values ?? {}

  return {
    count: duration.count ?? 0,
    p50: duration.med,
    p95: duration['p(95)'],
    p99: duration['p(99)'],
    max: duration.max,
    errorRate: failed.rate ?? 0
  } satisfies EndpointSummary
}

export const handleSummary = (data: SummaryData) => {
  const report = {
    mode: MODE,
    endpoints: Object.fromEntries(
      [...endpoints, 'all'].map((endpoint) => {
        return [endpoint, summarizeEndpoint(data, endpoint)]
      })
    )
  }

  return {
    [`perf/.run/summary-${LABEL}-${MODE}.json`]: JSON.stringify(
      report,
      null,
      2
    ),
    stdout: `${MODE}: ${JSON.stringify(report.endpoints)}\n`
  }
}

import { describe, expect, it } from 'vitest'
import { judgeRuns, type RunSummary } from '../verdict'

type EndpointRun = Partial<RunSummary[string]>

type RaceGetMemeParams = {
  before: readonly EndpointRun[]
  after: readonly EndpointRun[]
}

const ENDPOINT_AT_REST = {
  count: 70,
  p50: 5,
  p95: 20,
  p99: 40,
  errorRate: 0
} as const satisfies RunSummary[string]

const buildRuns = (runs: readonly EndpointRun[]): RunSummary[] => {
  return runs.map((run) => {
    return {
      getMeme: { ...ENDPOINT_AT_REST, ...run },
      listMemes: ENDPOINT_AT_REST,
      all: ENDPOINT_AT_REST
    }
  })
}

const raceGetMeme = ({ before, after }: RaceGetMemeParams) => {
  const { slowdowns, errors, notComparable, isGreen } = judgeRuns({
    before: buildRuns(before),
    after: buildRuns(after)
  })

  return { slowdowns, errors, notComparable, isGreen }
}

const GREEN = {
  slowdowns: [],
  errors: [],
  notComparable: [],
  isGreen: true
}

describe('judgeRuns', () => {
  it('should name the endpoint slower in every run after than in any run before', () => {
    const verdict = raceGetMeme({
      before: [{ p95: 20 }, { p95: 22 }, { p95: 19 }],
      after: [{ p95: 30 }, { p95: 28 }, { p95: 31 }]
    })

    expect(verdict).toStrictEqual({
      ...GREEN,
      slowdowns: ['getMeme p95'],
      isGreen: false
    })
  })

  it.each([
    {
      reason: 'one run after is slow, however slow',
      before: [{ p95: 20 }, { p95: 22 }, { p95: 19 }],
      after: [{ p95: 21 }, { p95: 95 }, { p95: 20 }]
    },
    {
      reason: 'a fast endpoint rises by too little for anyone to feel',
      before: [{ p50: 1.6 }, { p50: 1.7 }, { p50: 1.5 }],
      after: [{ p50: 2.9 }, { p50: 3 }, { p50: 2.8 }]
    },
    {
      reason: 'a slow endpoint rises by a small share',
      before: [{ p95: 200 }, { p95: 202 }, { p95: 201 }],
      after: [{ p95: 210 }, { p95: 212 }, { p95: 211 }]
    }
  ])('should stay green when $reason', ({ before, after }) => {
    expect(raceGetMeme({ before, after })).toStrictEqual(GREEN)
  })

  it.each([
    {
      side: 'before',
      before: [{ p95: 2, errorRate: 0.5 }],
      after: [{ p95: 20 }]
    },
    {
      side: 'after',
      before: [{ p95: 20 }],
      after: [{ p95: 90, errorRate: 0.5 }]
    }
  ])(
    'should fail on an error of the build $side, and call nothing a slowdown',
    ({ side, before, after }) => {
      expect(raceGetMeme({ before, after })).toStrictEqual({
        slowdowns: [],
        errors: [`getMeme errors 50.00% ${side}`],
        notComparable: ['getMeme', 'all'],
        isGreen: false
      })
    }
  )

  it('should fail when the two builds share nothing to compare', () => {
    const idleRun = { getMeme: { count: 0, errorRate: 0 } }

    const verdict = judgeRuns({ before: [idleRun], after: [idleRun] })

    expect(verdict.isGreen).toBe(false)
  })

  it('should report an endpoint only one build serves as not comparable, and stay green', () => {
    expect(
      raceGetMeme({ before: [{ count: 0 }], after: [{ p95: 90 }] })
    ).toStrictEqual({ ...GREEN, notComparable: ['getMeme', 'all'] })
  })
})

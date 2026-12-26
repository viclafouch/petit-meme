import { describe, expect, it } from 'vitest'
import {
  buildPublishTimeline,
  enterPublishStep,
  getPublishRunTarget,
  pacePublishRun,
  settlePublishRun,
  startPublishRun,
  trackPublishProgress
} from '~/routes/admin/library/-lib/publish-run'

type PublishRun = Parameters<typeof getPublishRunTarget>[0]

const RUN_ID = 1
const PROGRESS_PERCENT = 42

const getStatuses = (run: PublishRun) => {
  return buildPublishTimeline(run).map(({ status }) => {
    return status
  })
}

describe('buildPublishTimeline', () => {
  it('marks the steps before the current one as done and the next ones as pending', () => {
    expect(
      getStatuses({
        kind: 'publish-with-files',
        step: 'watermarking',
        outcome: 'running'
      })
    ).toStrictEqual([
      'done',
      'active',
      'pending',
      'pending',
      'pending',
      'pending'
    ])
  })

  it('marks the failure on the step that broke and leaves the save pending', () => {
    expect(
      getStatuses({
        kind: 'publish-with-files',
        step: 'uploading',
        outcome: 'failed'
      })
    ).toStrictEqual(['done', 'done', 'done', 'done', 'failed', 'pending'])
  })

  it('marks every step as done once the run succeeded', () => {
    expect(
      getStatuses({
        kind: 'publish-with-files',
        step: 'saving',
        outcome: 'succeeded'
      })
    ).toStrictEqual(['done', 'done', 'done', 'done', 'done', 'done'])
  })
})

describe('pacePublishRun', () => {
  it('shows the next unrevealed step as active while the real run is ahead', () => {
    expect(
      getStatuses(
        pacePublishRun(
          { kind: 'publish-with-files', step: 'uploading', outcome: 'running' },
          1
        )
      )
    ).toStrictEqual([
      'done',
      'active',
      'pending',
      'pending',
      'pending',
      'pending'
    ])
  })

  it('holds a success back until every step has been revealed', () => {
    const run = {
      kind: 'regenerate',
      step: 'uploading',
      outcome: 'succeeded'
    } as const satisfies PublishRun

    expect(
      getStatuses(pacePublishRun(run, getPublishRunTarget(run) - 1))
    ).toStrictEqual(['done', 'done', 'done', 'done', 'active'])
  })

  it('shows the real run once every step has been revealed', () => {
    const run = {
      kind: 'publish-with-files',
      step: 'saving',
      outcome: 'succeeded'
    } as const satisfies PublishRun

    expect(pacePublishRun(run, getPublishRunTarget(run))).toBe(run)
  })
})

describe('the publish run lifecycle', () => {
  it('drops the progress of the previous step on a new step', () => {
    const run = trackPublishProgress(
      startPublishRun('regenerate', RUN_ID),
      PROGRESS_PERCENT
    )

    expect(enterPublishStep(run, 'watermarking')).toMatchObject({
      step: 'watermarking',
      progress: null
    })
  })

  it('fails with the reason and succeeds without one', () => {
    const run = startPublishRun('publish', RUN_ID)

    expect(settlePublishRun(run, 'Bunny is down')).toMatchObject({
      outcome: 'failed',
      error: 'Bunny is down'
    })
    expect(settlePublishRun(run, null)).toMatchObject({
      outcome: 'succeeded',
      error: null
    })
  })
})

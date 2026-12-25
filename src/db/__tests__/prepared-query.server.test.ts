import { describe, expect, it, vi } from 'vitest'
import { prepareOnFirstRun } from '~/db/prepared-query.server'

describe('prepareOnFirstRun', () => {
  it('should prepare once, on the first run', async () => {
    const prepare = vi.fn(async () => {
      return 'query'
    })
    const readQuery = prepareOnFirstRun(prepare)

    expect(prepare).not.toHaveBeenCalled()

    expect(await Promise.all([readQuery(), readQuery()])).toStrictEqual([
      'query',
      'query'
    ])
    expect(prepare).toHaveBeenCalledTimes(1)
  })

  it('should prepare again after a failure', async () => {
    const prepare = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error('Connection reset'))
      .mockResolvedValue('query')
    const readQuery = prepareOnFirstRun(prepare)

    await expect(readQuery()).rejects.toThrow('Connection reset')
    expect(await readQuery()).toBe('query')
  })
})

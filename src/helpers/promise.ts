export async function withTimeout<TResult>(
  run: (abortController: AbortController) => Promise<TResult>,
  ms: number,
  message: string
): Promise<TResult> {
  const abortController = new AbortController()
  const timeoutError = new Error(message)

  const timeout = new Promise<never>((_resolve, reject) => {
    abortController.signal.addEventListener(
      'abort',
      () => {
        reject(timeoutError)
      },
      { once: true }
    )
  })

  const timer = setTimeout(() => {
    abortController.abort(timeoutError)
  }, ms)

  try {
    return await Promise.race([run(abortController), timeout])
  } finally {
    clearTimeout(timer)
  }
}

export type LatchEnd = 'release' | 'hold'

export const createLatch = <TArgs extends unknown[]>(
  task: (...args: TArgs) => Promise<LatchEnd>
) => {
  let isLocked = false

  const run = async (...args: TArgs) => {
    if (isLocked) {
      return
    }

    isLocked = true

    try {
      isLocked = (await task(...args)) === 'hold'
    } catch (error) {
      isLocked = false
      throw error
    }
  }

  const release = () => {
    isLocked = false
  }

  return { run, release }
}

export const processWithConcurrency = async <TItem, TResult>(
  items: readonly TItem[],
  concurrency: number,
  fn: (item: TItem, index: number) => Promise<TResult>
) => {
  const results: TResult[] = []
  const queue = items.entries()

  await Promise.all(
    Array.from({ length: concurrency }, () => {
      return Array.fromAsync(queue, async ([index, item]) => {
        results[index] = await fn(item, index)
      })
    })
  )

  return results
}

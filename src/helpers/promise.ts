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
  items: TItem[],
  concurrency: number,
  fn: (item: TItem, index: number) => Promise<TResult>
) => {
  const results: TResult[] = []
  let nextIndex = 0

  const worker = async () => {
    while (nextIndex < items.length) {
      const index = nextIndex
      nextIndex += 1
      const item = items[index]

      if (item !== undefined) {
        // oxlint-disable-next-line no-await-in-loop -- intentional sequential processing within each concurrent worker
        results[index] = await fn(item, index)
      }
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, () => {
      return worker()
    })
  )

  return results
}

export const processOneByOne = async <TItem, TResult>(
  items: TItem[],
  fn: (item: TItem) => Promise<TResult>
) => {
  return processWithConcurrency(items, 1, fn)
}

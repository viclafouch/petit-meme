import { randomUUID } from 'node:crypto'
import { getCache } from '@vercel/functions'

type RuntimeCache = ReturnType<typeof getCache>

type FakeCacheMode = 'working' | 'failing-writes' | 'down' | 'holding-writes'

export const createFakeRuntimeCache = () => {
  let store = getCache({ namespace: randomUUID() })
  let mode: FakeCacheMode = 'working'
  let heldWrites: (() => Promise<void>)[] = []

  const cache = {
    get: async (key) => {
      return mode === 'down' ? null : store.get(key)
    },
    set: async (key, value, options) => {
      if (mode === 'working') {
        await store.set(key, value, options)
      }

      if (mode === 'holding-writes') {
        heldWrites.push(() => {
          return store.set(key, value, options)
        })
      }
    },
    delete: (key) => {
      return store.delete(key)
    },
    expireTag: (tag) => {
      return store.expireTag(tag)
    }
  } satisfies RuntimeCache

  return {
    cache,
    reset: () => {
      store = getCache({ namespace: randomUUID() })
      heldWrites = []
      mode = 'working'
    },
    switchTo: (nextMode: FakeCacheMode) => {
      mode = nextMode
    },
    landHeldWrites: async () => {
      await Promise.all(
        heldWrites.map((write) => {
          return write()
        })
      )
    }
  }
}

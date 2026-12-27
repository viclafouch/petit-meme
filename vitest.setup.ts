import { afterEach, beforeEach, vi } from 'vitest'

vi.resetModules()

const WATCHED_METHODS = ['error', 'warn'] as const

beforeEach(() => {
  for (const method of WATCHED_METHODS) {
    vi.spyOn(console, method)
  }
})

const unstubBeforeTheNextFileImports = () => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
}

afterEach(unstubBeforeTheNextFileImports)

afterEach(() => {
  for (const method of WATCHED_METHODS) {
    const spy = vi.mocked(console[method])
    const isExpectedByTheTest = spy.getMockImplementation() !== undefined

    if (spy.mock.calls.length > 0 && !isExpectedByTheTest) {
      throw new Error(
        `Unexpected console.${method}: ${spy.mock.calls.flat().map(String).join(' ')}`
      )
    }
  }
})

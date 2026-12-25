import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'
import { findScrollDrivenBreakages } from '../scroll-driven-css-guard'

type LightningCss = {
  transform: (options: {
    filename: string
    code: Uint8Array
    minify: boolean
  }) => { code: Uint8Array }
}

const matchIsLightningCss = (value: unknown): value is LightningCss => {
  return (
    typeof value === 'object' &&
    value !== null &&
    'transform' in value &&
    typeof value.transform === 'function'
  )
}

const loadLightningCss = (fromModule: string) => {
  const lightningcss: unknown = createRequire(fromModule)('lightningcss')

  if (!matchIsLightningCss(lightningcss)) {
    throw new Error(`No lightningcss next to ${fromModule}`)
  }

  return lightningcss
}

const TAILWIND_LIGHTNINGCSS = loadLightningCss(
  createRequire(import.meta.resolve('@tailwindcss/vite')).resolve(
    '@tailwindcss/node'
  )
)

const VITE_LIGHTNINGCSS = loadLightningCss(import.meta.resolve('vite'))

const BUG_REPRODUCTIONS = {
  'issues/1012':
    '.a{animation:r linear both,h linear both;animation-timeline:scroll(self block)}',
  'issues/1226':
    '.b{animation:x linear both;animation-timeline:view();animation-range:entry exit}'
}

describe('findScrollDrivenBreakages', () => {
  it('should flag a timeline folded into the animation shorthand', () => {
    expect(
      findScrollDrivenBreakages('.reveal{animation:linear both reveal view()}')
    ).toStrictEqual([expect.stringMatching(/^\.reveal: .+issues\/1283\)$/u)])
  })
})

describe.each([
  ['Tailwind', TAILWIND_LIGHTNINGCSS],
  ['Vite', VITE_LIGHTNINGCSS]
])('the lightningcss of %s', (_name, lightningcss) => {
  it.each(Object.entries(BUG_REPRODUCTIONS))(
    'should still have %s, or the guard entry can go',
    (issue, css) => {
      const { code } = lightningcss.transform({
        filename: 'reproduction.css',
        code: Buffer.from(css),
        minify: true
      })

      expect(
        findScrollDrivenBreakages(new TextDecoder().decode(code))
      ).toContainEqual(expect.stringContaining(issue))
    }
  )
})

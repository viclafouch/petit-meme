import { globSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { cn } from '~/lib/utils'

const SOURCE_DIRECTORY = path.resolve(import.meta.dirname, '../..')
const CN_SOURCE_FILES = [
  path.join('lib', 'utils.ts'),
  path.join('lib', 'cn-tables.ts')
]
const CN_PACKAGE_IMPORT = /from\s+["']cn(?:\/[^"']*)?["']/u

const CONFLICTING_CLASSES = [
  ['text-caption', 'text-sm'],
  ['text-label', 'text-xs'],
  ['leading-display', 'leading-none'],
  ['leading-heading', 'leading-tight'],
  ['w-banner', 'w-full'],
  ['rounded-bl-banner', 'rounded-bl-lg'],
  ['rounded-br-banner', 'rounded-br-lg'],
  ['pb-banner-safe', 'pb-4'],
  ['max-h-(--max-height-dialog)', 'max-h-40'],
  ['max-h-(--max-height-sticky-aside)', 'max-h-screen'],
  ['max-h-(--max-height-banner)', 'max-h-full'],
  ['max-h-(--max-height-dvh-90)', 'max-h-40'],
  ['grid-cols-(--columns-submit)', 'grid-cols-2']
] as const satisfies readonly (readonly [string, string])[]

describe('cn', () => {
  it.each(CONFLICTING_CLASSES)(
    'lets %s override an earlier %s',
    (customClass, tailwindClass) => {
      const merged = cn(tailwindClass, customClass)

      expect(merged).toBe(customClass)
    }
  )

  it.each(CONFLICTING_CLASSES)(
    'lets a later Tailwind class override %s with %s',
    (customClass, tailwindClass) => {
      const merged = cn(customClass, tailwindClass)

      expect(merged).toBe(tailwindClass)
    }
  )
})

describe('cn imports', () => {
  it('go through ~/lib/utils in every file, so a shadcn add keeps the project classes', () => {
    const sourceFiles = globSync('**/*.{ts,tsx}', {
      cwd: SOURCE_DIRECTORY,
      exclude: CN_SOURCE_FILES
    })

    const filesImportingCnPackage = sourceFiles.filter((sourceFile) => {
      return CN_PACKAGE_IMPORT.test(
        readFileSync(path.join(SOURCE_DIRECTORY, sourceFile), 'utf8')
      )
    })

    expect(filesImportingCnPackage).toStrictEqual([])
  })
})

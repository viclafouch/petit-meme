import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { brotliCompressSync, constants } from 'node:zlib'
import { z } from 'zod'

const ROOT_ROUTE_ID = '__root__'
const BUILD_DIRECTORY = '.output'
const PUBLIC_DIRECTORY = join(BUILD_DIRECTORY, 'public')
const SERVER_DIRECTORY = join(BUILD_DIRECTORY, 'server')
const START_MANIFEST_FILE = /(?:^|\/)_tanstack-start-manifest_[^/]*\.mjs$/u

const startManifestSchema = z.object({
  routes: z.record(
    z.string(),
    z.object({
      preloads: z.array(z.string()).optional(),
      scripts: z
        .array(z.object({ attrs: z.object({ src: z.string().optional() }) }))
        .optional()
    })
  )
})

const startManifestModuleSchema = z.object({
  tsrStartManifest: z.custom<() => z.input<typeof startManifestSchema>>(
    (value) => {
      return typeof value === 'function'
    }
  )
})

type StartManifestRoutes = z.infer<typeof startManifestSchema>['routes']

type StartManifestRoute = StartManifestRoutes[string]

export type StartupHrefs = {
  shell: readonly string[]
  routes: Record<string, readonly string[]>
}

const toBrotliSize = (content: Uint8Array) => {
  return brotliCompressSync(content, {
    params: { [constants.BROTLI_PARAM_QUALITY]: constants.BROTLI_MAX_QUALITY }
  }).length
}

const toJsHrefs = (route: StartManifestRoute) => {
  const scriptSources = (route.scripts ?? []).flatMap(({ attrs }) => {
    return attrs.src === undefined ? [] : [attrs.src]
  })

  return [...(route.preloads ?? []), ...scriptSources].filter((href) => {
    return href.endsWith('.js')
  })
}

const matchIsPathlessSegment = (segment: string) => {
  return segment.startsWith('_')
}

const matchIsPage = (routeId: string, routeIds: ReadonlySet<string>) => {
  const lastSegment = routeId.split('/').at(-1) ?? ''

  return (
    routeId !== ROOT_ROUTE_ID &&
    !matchIsPathlessSegment(lastSegment) &&
    !routeIds.has(`${routeId}/`)
  )
}

const matchIsSelfOrAncestor = (candidateId: string, routeId: string) => {
  return candidateId === routeId || routeId.startsWith(`${candidateId}/`)
}

const toRoutePath = (routeId: string) => {
  const segments = routeId.split('/').filter((segment) => {
    return segment !== '' && !matchIsPathlessSegment(segment)
  })

  return `/${segments.join('/')}`
}

const listStartupHrefs = (routes: StartManifestRoutes): StartupHrefs => {
  const rootRoute = routes[ROOT_ROUTE_ID]

  if (rootRoute === undefined) {
    throw new Error('The TanStack Start manifest has no root route')
  }

  const shell = new Set(toJsHrefs(rootRoute))
  const routeIds = new Set(Object.keys(routes))
  const hrefsByRoutePath: Record<string, readonly string[]> = {}

  for (const pageId of routeIds) {
    if (!matchIsPage(pageId, routeIds)) {
      continue
    }

    const routePath = toRoutePath(pageId)

    if (Object.hasOwn(hrefsByRoutePath, routePath)) {
      throw new Error(`Two routes share the path ${routePath}`)
    }

    const pageHrefs = Object.entries(routes).flatMap(([candidateId, route]) => {
      return matchIsSelfOrAncestor(candidateId, pageId) ? toJsHrefs(route) : []
    })

    hrefsByRoutePath[routePath] = [...new Set(pageHrefs)].filter((href) => {
      return !shell.has(href)
    })
  }

  return { shell: [...shell], routes: hrefsByRoutePath }
}

const findStartManifestPath = (serverDirectory: string) => {
  const manifestPath = readdirSync(serverDirectory, { recursive: true })
    .map(String)
    .find((path) => {
      return START_MANIFEST_FILE.test(path)
    })

  if (manifestPath === undefined) {
    throw new Error(
      `No TanStack Start manifest in ${serverDirectory}: run \`pnpm run build:e2e\` first`
    )
  }

  return resolve(serverDirectory, manifestPath)
}

export const readStartupHrefs = async (serverDirectory = SERVER_DIRECTORY) => {
  const startManifestModule: unknown = await import(
    pathToFileURL(findStartManifestPath(serverDirectory)).href
  )
  const { tsrStartManifest } =
    startManifestModuleSchema.parse(startManifestModule)

  return listStartupHrefs(startManifestSchema.parse(tsrStartManifest()).routes)
}

export const readBuiltAssetSize = (href: string) => {
  return toBrotliSize(readFileSync(join(PUBLIC_DIRECTORY, href)))
}

import { QueryClient } from '@tanstack/react-query'
import { createRouter } from '@tanstack/react-router'
import { setupRouterSsrQueryIntegration } from '@tanstack/react-router-ssr-query'
import type { AuroraScene } from '~/components/animate-ui/backgrounds/stars'
import { DefaultLoading } from '~/components/app/default-loading'
import { ErrorComponent } from '~/components/app/error-component'
import { NotFound } from '~/components/app/not-found'
import { IS_PRODUCTION } from '~/constants/env'
import { trackRouterNavigation } from '~/lib/sentry-client'
import {
  deLocalizeUrl,
  isExcludedByRouteStrategy,
  localizeUrl
} from './paraglide/runtime'
import { routeTree } from './routeTree.gen'

const QUERY_STALE_TIME_MS = 30_000

export function getRouter() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: QUERY_STALE_TIME_MS,
        refetchOnWindowFocus: IS_PRODUCTION,
        retry: false
      }
    }
  })

  const router = createRouter({
    routeTree,
    context: { queryClient, user: null },
    rewrite: {
      input: ({ url }) => {
        return deLocalizeUrl(url)
      },
      output: ({ url }) => {
        if (isExcludedByRouteStrategy(url)) {
          return url
        }

        return localizeUrl(url)
      }
    },
    defaultPreloadStaleTime: 0,
    defaultPendingComponent: () => {
      return <DefaultLoading className="flex-1" />
    },
    defaultPendingMs: 3000,
    notFoundMode: 'root',
    defaultNotFoundComponent: NotFound,
    defaultErrorComponent: ({ error }) => {
      return <ErrorComponent error={error} />
    },
    defaultPreload: 'intent',
    defaultStructuralSharing: true,
    scrollRestoration: true
  })

  if (!router.isServer) {
    trackRouterNavigation(router)
  }

  setupRouterSsrQueryIntegration({
    router,
    queryClient
  })

  return router
}

declare module '@tanstack/react-router' {
  // oxlint-disable-next-line consistent-type-definitions -- TS module augmentation requires interface
  interface Register {
    router: ReturnType<typeof getRouter>
  }

  // oxlint-disable-next-line consistent-type-definitions -- TS module augmentation requires interface
  interface StaticDataRouteOption {
    auroraScene?: AuroraScene
  }
}

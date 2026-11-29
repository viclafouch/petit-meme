import { createFileRoute, redirect } from '@tanstack/react-router'
import { ErrorComponent } from '~/components/app/error-component'
import { FLAG_CDN_ORIGIN } from '~/helpers/country'
import { NOINDEX_NOFOLLOW_META } from '~/lib/seo/meta'
import { AdminLayout } from '~/routes/admin/-components/admin-layout'

export const Route = createFileRoute('/admin')({
  component: AdminLayout,
  errorComponent: ErrorComponent,
  beforeLoad: async ({ context }) => {
    if (context.user?.role !== 'admin') {
      throw redirect({ to: '/' })
    }

    return { user: context.user }
  },
  head: () => {
    return {
      meta: [NOINDEX_NOFOLLOW_META],
      links: [{ rel: 'preconnect', href: FLAG_CDN_ORIGIN }]
    }
  }
})

import { createFileRoute } from '@tanstack/react-router'
import { buildAdminPageHead } from '~/lib/seo/meta'
import { DownloaderPage } from '~/routes/admin/-components/downloader-page'

export const Route = createFileRoute('/admin/downloader')({
  component: DownloaderPage,
  loader: async () => {
    return {
      crumb: 'Téléchargeur'
    }
  },
  head: () => {
    return buildAdminPageHead('Téléchargeur')
  }
})

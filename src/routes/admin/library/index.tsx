import { createFileRoute } from '@tanstack/react-router'
import { ADMIN_MEMES_FILTERS_SCHEMA } from '~/constants/meme'
import { buildAdminPageHead } from '~/lib/seo/meta'
import { LibraryPage } from '~/routes/admin/library/-components/library-page'

export const Route = createFileRoute('/admin/library/')({
  component: LibraryPage,
  validateSearch: (search) => {
    return ADMIN_MEMES_FILTERS_SCHEMA.parse(search)
  },
  loader: () => {
    return {
      crumb: 'Librairie'
    }
  },
  head: () => {
    return buildAdminPageHead('Librairie')
  }
})

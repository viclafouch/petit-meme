import { createFileRoute } from '@tanstack/react-router'
import { ACTIVITY_FILTERS_SCHEMA } from '~/constants/activity'
import { buildAdminPageHead } from '~/lib/seo/meta'
import { ActivityPage } from '~/routes/admin/activity/-components/activity-page'

export const Route = createFileRoute('/admin/activity/')({
  component: ActivityPage,
  validateSearch: ACTIVITY_FILTERS_SCHEMA,
  loader: () => {
    return { crumb: 'Activité' }
  },
  head: () => {
    return buildAdminPageHead('Activité')
  }
})

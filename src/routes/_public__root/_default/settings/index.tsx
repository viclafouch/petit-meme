import { createFileRoute } from '@tanstack/react-router'
import { buildPrivatePageHead } from '~/lib/seo/meta'
import { m } from '~/paraglide/messages'
import { SettingsPage } from './-components/settings-page'

export const Route = createFileRoute('/_public__root/_default/settings/')({
  component: SettingsPage,
  head: () => {
    return buildPrivatePageHead(m.settings_page_title())
  }
})

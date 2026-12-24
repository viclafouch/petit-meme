import { definePlugin } from '@oxlint/plugins'
import { noLinkAsButton } from './no-link-as-button.ts'

export default definePlugin({
  meta: { name: 'petit-meme' },
  rules: { 'no-link-as-button': noLinkAsButton }
})

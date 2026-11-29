import { parseMarkdown } from '@tanstack/markdown/parser'
import { Markdown } from '@tanstack/markdown/react'
import { useLoaderData } from '@tanstack/react-router'
import { BASE_MARKDOWN_COMPONENTS } from '~/routes/_public__root/_default/-components/markdown-components'

type LegalPageProps = {
  from:
    | '/_public__root/_default/terms-of-use'
    | '/_public__root/_default/privacy'
    | '/_public__root/_default/mentions-legales'
    | '/_public__root/_default/dmca'
}

export const LegalPage = ({ from }: LegalPageProps) => {
  const markdown = useLoaderData({
    from,
    select: (loaderData) => {
      return loaderData.markdown
    }
  })
  const document = parseMarkdown(markdown)

  return (
    <article className="[font-size-adjust:from-font]">
      <Markdown components={BASE_MARKDOWN_COMPONENTS}>{document}</Markdown>
    </article>
  )
}

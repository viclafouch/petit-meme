const INDEX_PATHNAME = '/index'

const LINK_BRACKETS = /[[\]\\]/gu

export const buildMarkdownPathname = (pathname: string) => {
  return `${pathname === '/' ? INDEX_PATHNAME : pathname}.md`
}

type MarkdownLinkParams = {
  label: string
  url: string
}

export const buildMarkdownLink = ({ label, url }: MarkdownLinkParams) => {
  return `[${label.replaceAll(LINK_BRACKETS, String.raw`\$&`)}](${url})`
}

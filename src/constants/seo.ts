export const OG_ENDPOINT_PATHNAME = '/api/og'

export const OEMBED_ENDPOINT_PATHNAME = '/api/oembed'

export const LLMS_PATHNAME = '/llms.txt'

export const SITEMAP_INDEX_PATHNAME = '/sitemap.xml'

export const SUB_SITEMAP_PATHNAMES = [
  '/sitemap-static.xml',
  '/sitemap-categories.xml',
  '/sitemap-memes.xml'
] as const satisfies readonly string[]

import { type APIRequestContext, expect, test } from '@playwright/test'
import { CDN_CACHE_CONTROL_HEADER, HTTP_STATUS } from '~/constants/http'
import { buildMarkdownPathname } from '~/helpers/markdown'
import { E2E_CATEGORIES, E2E_MISSING_MEME_ID, E2E_NAMED_MEMES } from './content'
import { E2E_BASE_URL } from './env'

const MARKDOWN_LINK_PATTERN = /\]\((?<url>[^)]+)\)/gu
const BROWSER_ACCEPT =
  'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
const AGENT_ACCEPT = 'text/markdown, text/html, */*'

const PAGES = [
  '/',
  '/faq',
  '/memes/category/all',
  `/memes/category/${E2E_CATEGORIES.chats.slug}`,
  `/memes/${E2E_NAMED_MEMES.mostViewed.id}`
] as const satisfies readonly string[]

const requestAs = (
  request: APIRequestContext,
  pathname: string,
  accept: string
) => {
  return request.get(pathname, { headers: { Accept: accept } })
}

const readLinks = (markdown: string) => {
  return [...markdown.matchAll(MARKDOWN_LINK_PATTERN)].map((match) => {
    return match.groups?.url ?? ''
  })
}

test.describe('an AI agent', () => {
  for (const pathname of PAGES) {
    const markdownPathname = buildMarkdownPathname(pathname)

    test(`learns from the HTML of ${pathname} where its Markdown is`, async ({
      request
    }) => {
      const response = await requestAs(request, pathname, BROWSER_ACCEPT)

      expect(response.headers()).toMatchObject({
        'content-type': expect.stringContaining('text/html'),
        vary: expect.stringMatching(/\bAccept\b(?!-)/u)
      })
      expect(await response.text()).toContain(
        `type="text/markdown" href="${E2E_BASE_URL}${markdownPathname}"`
      )
    })

    for (const [address, accept] of [
      [pathname, AGENT_ACCEPT],
      [markdownPathname, BROWSER_ACCEPT]
    ] as const) {
      test(`reads ${address} in Markdown for Accept: ${accept}`, async ({
        request
      }) => {
        const response = await requestAs(request, address, accept)

        expect(response.status()).toBe(HTTP_STATUS.OK)
        expect(response.headers()).toMatchObject({
          'content-type': 'text/markdown; charset=utf-8',
          link: `<${E2E_BASE_URL}${pathname}>; rel="canonical"`,
          vary: expect.stringMatching(/\bAccept\b(?!-)/u),
          [CDN_CACHE_CONTROL_HEADER.toLowerCase()]: 'no-store'
        })
        expect(await response.text()).not.toMatch(/\.(?:m3u8|mp4|mp3)\b/u)
      })
    }
  }

  test('gets the language of the address, whatever its own', async ({
    request
  }) => {
    const headers = {
      'Accept-Language': 'en-US',
      Cookie: 'PARAGLIDE_LOCALE=en'
    }
    const [french, english] = await Promise.all([
      request.get('/llms.txt', { headers }),
      request.get('/en/llms.txt', { headers })
    ])

    expect(readLinks(await french.text())).toContain(`${E2E_BASE_URL}/faq.md`)
    expect(readLinks(await english.text())).toContain(
      `${E2E_BASE_URL}/en/faq.md`
    )
    expect(french.headers().vary ?? '').not.toContain('Cookie')
  })

  for (const [address, other] of [
    ['/llms.txt', '/en/llms.txt'],
    ['/en/llms.txt', '/llms.txt']
  ] as const) {
    test(`goes from ${address} to the library of the other language`, async ({
      request
    }) => {
      const index = await request.get(address)

      expect(readLinks(await index.text())).toContain(`${E2E_BASE_URL}${other}`)
    })
  }

  for (const prefix of ['', '/en']) {
    test(`finds only live pages of its language in ${prefix}/llms.txt`, async ({
      request
    }) => {
      const index = await request.get(`${prefix}/llms.txt`)
      const links = readLinks(await index.text()).filter((link) => {
        return link.endsWith('.md')
      })

      expect(index.headers()['content-type']).toContain('text/plain')
      expect(links).toContain(`${E2E_BASE_URL}${prefix}/faq.md`)

      const pages = await Promise.all(
        links.map((link) => {
          return request.get(link)
        })
      )

      for (const page of pages) {
        expect(page.status(), page.url()).toBe(HTTP_STATUS.OK)
        expect(page.url().startsWith(`${E2E_BASE_URL}${prefix}/`)).toBe(true)
      }
    })
  }

  for (const pathname of [
    `/memes/${E2E_NAMED_MEMES.mostViewed.id}/studio`,
    `/memes/${E2E_NAMED_MEMES.mostViewed.id}/`,
    '/faq/',
    '/memes/category/all?query=chat'
  ]) {
    test(`still opens ${pathname}`, async ({ request }) => {
      const response = await requestAs(request, pathname, AGENT_ACCEPT)

      expect(response.status()).toBe(HTTP_STATUS.OK)
    })
  }

  test('finds no Category behind a name that every object holds', async ({
    request
  }) => {
    const response = await request.get('/memes/category/constructor.md')

    expect(response.status()).toBe(HTTP_STATUS.NOT_FOUND)
  })

  test('gets a 404 and the way to the index for a missing Meme', async ({
    request
  }) => {
    const response = await request.get(`/memes/${E2E_MISSING_MEME_ID}.md`)

    expect(response.status()).toBe(HTTP_STATUS.NOT_FOUND)
    expect(await response.text()).toContain('/llms.txt')
  })

  test('meets no page that asks AI tools to stay away', async ({ request }) => {
    const page = await request.get('/')

    expect(await page.text()).not.toMatch(/\bno(?:image)?ai\b/u)
  })
})

const AGENT_PATTERN =
  /\b(?:Claude|ChatGPT|OpenAI|Perplexity|Comet|HeadlessChrome|Playwright|Puppeteer|Electron|python-requests|python-httpx|aiohttp|Scrapy|curl|Wget|Go-http-client|axios|node-fetch|undici|Java)\/[\w.]+/u

const BROWSER_PATTERNS = [
  { name: 'Edge', pattern: /\bEdg\/(\d+)/u },
  { name: 'Firefox', pattern: /\bFirefox\/(\d+)/u },
  { name: 'Chrome', pattern: /\b(?:Headless)?Chrome\/(\d+)/u },
  { name: 'Safari', pattern: /\bVersion\/(\d+)[\w./ ]*Safari\//u }
] as const

const extractBrowser = (userAgent: string) => {
  for (const { name, pattern } of BROWSER_PATTERNS) {
    const majorVersion = pattern.exec(userAgent)?.[1]

    if (majorVersion !== undefined) {
      return `${name}/${majorVersion}`
    }
  }

  return null
}

export const extractClientAgent = (userAgent: string | null) => {
  if (userAgent === null) {
    return { agent: null, browser: null }
  }

  return {
    agent: AGENT_PATTERN.exec(userAgent)?.[0] ?? null,
    browser: extractBrowser(userAgent)
  }
}

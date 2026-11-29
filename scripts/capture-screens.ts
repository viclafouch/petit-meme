import fs from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import { type Browser, devices, type Locator, webkit } from '@playwright/test'
import {
  ANNOUNCEMENT_BANNER_DISMISSAL,
  LOCALE_BANNER_DISMISSAL
} from '~/constants/banner'
import { PRODUCTION_SITE_URL } from '~/constants/branding'
import {
  CONSENT_COOKIE_KEY,
  CONSENT_VERSION,
  COOKIE_THEME_KEY
} from '~/constants/cookie'
import { ALL_CATEGORY_SLUG } from '~/constants/meme'
import {
  type DeviceViewport,
  MANIFEST_SCREENSHOTS,
  SCREENSHOT_VIEWPORTS,
  type ScreenshotFormFactor,
  type ScreenshotName
} from '~/constants/pwa'
import {
  APP_SCREEN_SIZE,
  type AppScreenName,
  buildAppScreenPath,
  buildScreenshotPath
} from '~/helpers/web-app-assets'
import { m } from '~/paraglide/messages'
import { type Locale, locales, localizeUrl } from '~/paraglide/runtime'

const SHARED_MEME_ID = 'cmko6p5pe00p30pn0lv7v37oq'
const APP_SCREEN_VIEWPORT = { ...APP_SCREEN_SIZE, pixelRatio: 2 }
const MEME_SCREEN_OUTPUT_WIDTH = 640
const LAUNCH_SCREEN_OUTPUT_WIDTH = 480
const WEBP_QUALITY = 72
const SETTLE_DELAY_MS = 1500

const RECTS_FILE_PATH = path.resolve('src/components/install/app-screens.json')

const SCREEN_PATHNAMES = {
  home: '/',
  memes: `/memes/category/${ALL_CATEGORY_SLUG}`,
  reels: '/reels',
  meme: `/memes/${SHARED_MEME_ID}`
} as const satisfies Record<ScreenshotName | AppScreenName, string>

const DEVICES = {
  narrow: devices['iPhone 15 Pro'],
  wide: devices['Desktop Safari']
} as const satisfies Record<ScreenshotFormFactor, object>

type Rect = {
  x: number
  y: number
  width: number
  height: number
}

const [premiumSessionToken, origin = PRODUCTION_SITE_URL] =
  process.argv.slice(2)

const SESSION_COOKIE_NAME = origin.startsWith('https:')
  ? '__Secure-better-auth.session_token'
  : 'better-auth.session_token'

const toRelativeRect = (rect: Rect, frame: Rect) => {
  return {
    left: (rect.x - frame.x) / frame.width,
    top: (rect.y - frame.y) / frame.height,
    width: rect.width / frame.width,
    height: rect.height / frame.height
  }
}

const readRect = async (locator: Locator) => {
  const rect = await locator.boundingBox()

  if (rect === null) {
    throw new Error(`No box for ${locator.toString()}`)
  }

  return rect
}

const writeWebp = async (image: Buffer, pathname: string, width: number) => {
  const filePath = path.resolve(`public${pathname}`)

  await fs.mkdir(path.dirname(filePath), { recursive: true })
  await sharp(image)
    .resize({ width })
    .webp({ quality: WEBP_QUALITY })
    .toFile(filePath)
  console.log(filePath)
}

const removeAll = async (locator: Locator) => {
  await locator.evaluateAll((elements) => {
    for (const element of elements) {
      element.remove()
    }
  })
}

type OpenPageParams = {
  browser: Browser
  locale: Locale
  formFactor: ScreenshotFormFactor
  viewport: DeviceViewport
}

const openPage = async ({
  browser,
  locale,
  formFactor,
  viewport: { width, height, pixelRatio }
}: OpenPageParams) => {
  const context = await browser.newContext({
    ...DEVICES[formFactor],
    viewport: { width, height },
    deviceScaleFactor: pixelRatio,
    colorScheme: 'dark',
    reducedMotion: 'reduce'
  })

  await context.addCookies(
    [
      [COOKIE_THEME_KEY, 'dark'],
      [
        LOCALE_BANNER_DISMISSAL.cookieKey,
        LOCALE_BANNER_DISMISSAL.dismissedValue
      ],
      [
        ANNOUNCEMENT_BANNER_DISMISSAL.cookieKey,
        ANNOUNCEMENT_BANNER_DISMISSAL.dismissedValue
      ],
      [
        CONSENT_COOKIE_KEY,
        JSON.stringify({
          hasConsented: true,
          categories: { necessary: true, analytics: false },
          consentVersion: CONSENT_VERSION,
          lastUpdated: null
        })
      ],
      [SESSION_COOKIE_NAME, premiumSessionToken]
    ].map(([name = '', value = '']) => {
      return { name, value, url: origin }
    })
  )

  const page = await context.newPage()

  const goTo = async (name: keyof typeof SCREEN_PATHNAMES) => {
    await page.goto(
      localizeUrl(new URL(SCREEN_PATHNAMES[name], origin), { locale }).href,
      { waitUntil: 'networkidle' }
    )
    await page.waitForTimeout(SETTLE_DELAY_MS)
    await removeAll(
      page.getByRole('link', { name: m.meme_edit_aria({}, { locale }) })
    )
    await removeAll(
      page.getByRole('button', { name: m.sentry_trigger_aria({}, { locale }) })
    )
  }

  return { page, goTo }
}

const openAppScreenPage = (browser: Browser, locale: Locale) => {
  return openPage({
    browser,
    locale,
    formFactor: 'narrow',
    viewport: APP_SCREEN_VIEWPORT
  })
}

const captureMemeAppScreen = async (browser: Browser, locale: Locale) => {
  const { page, goTo } = await openAppScreenPage(browser, locale)
  const frame = { x: 0, y: 0, ...APP_SCREEN_SIZE }

  await goTo('meme')
  const shareButton = page
    .getByRole('button', { name: m.meme_share({}, { locale }) })
    .first()
  const share = toRelativeRect(await readRect(shareButton), frame)

  await writeWebp(
    await page.screenshot(),
    buildAppScreenPath(locale, 'meme'),
    MEME_SCREEN_OUTPUT_WIDTH
  )

  return { share }
}

const captureLaunchAppScreens = async (browser: Browser, locale: Locale) => {
  await Promise.all(
    (['home', 'memes'] as const).map(async (name) => {
      const { page, goTo } = await openAppScreenPage(browser, locale)

      await goTo(name)
      await writeWebp(
        await page.screenshot(),
        buildAppScreenPath(locale, name),
        LAUNCH_SCREEN_OUTPUT_WIDTH
      )
    })
  )
}

const captureManifestScreenshots = async (browser: Browser, locale: Locale) => {
  await Promise.all(
    MANIFEST_SCREENSHOTS.map(async ({ name, formFactor }) => {
      const viewport = SCREENSHOT_VIEWPORTS[formFactor]
      const { page, goTo } = await openPage({
        browser,
        locale,
        formFactor,
        viewport
      })

      await goTo(name)
      await writeWebp(
        await page.screenshot(),
        buildScreenshotPath({ locale, formFactor, name }),
        viewport.width * viewport.pixelRatio
      )
    })
  )
}

const captureLocale = async (locale: Locale) => {
  const browser = await webkit.launch()

  try {
    const [appScreenRects] = await Promise.all([
      captureMemeAppScreen(browser, locale),
      captureLaunchAppScreens(browser, locale),
      captureManifestScreenshots(browser, locale)
    ])

    return [locale, appScreenRects] as const
  } finally {
    await browser.close()
  }
}

const captureScreens = async () => {
  if (!premiumSessionToken) {
    throw new Error(
      'Pass the session token of a Premium account: pnpm screens <token> [origin]. The screens show a Premium persona.'
    )
  }

  const entries = await Promise.all(locales.map(captureLocale))

  await fs.writeFile(
    RECTS_FILE_PATH,
    `${JSON.stringify(Object.fromEntries(entries), null, 2)}\n`
  )
  console.log(RECTS_FILE_PATH)
}

void captureScreens()

import { createFileRoute } from '@tanstack/react-router'
import { SITE_NAME } from '~/constants/branding'
import {
  APP_ICON_PURPOSES,
  APP_ICON_SIZES,
  MANIFEST_SCREENSHOTS,
  type ScreenshotFormFactor,
  type ScreenshotName,
  WEB_APP_BACKGROUND_COLOR,
  WEB_APP_ID,
  WEB_APP_THEME_COLOR
} from '~/constants/pwa'
import { buildAppIconPathname, buildAppIconSizes } from '~/helpers/app-icon'
import {
  buildScreenshotPath,
  buildScreenshotSizes
} from '~/helpers/web-app-assets'
import { m } from '~/paraglide/messages'
import { getLocale, localizeHref } from '~/paraglide/runtime'

const withLauncherTracking = (pathname: string) => {
  return `${localizeHref(pathname, { locale: getLocale() })}?utm_medium=PWA&utm_source=launcher`
}

const getScreenshotLabel = (name: ScreenshotName) => {
  switch (name) {
    case 'home':
      return m.manifest_screenshot_home()
    case 'reels':
      return m.manifest_screenshot_reels()
    case 'meme':
      return m.manifest_screenshot_meme()
  }
}

type BuildScreenshotParams = {
  name: ScreenshotName
  formFactor: ScreenshotFormFactor
}

const buildScreenshot = ({ name, formFactor }: BuildScreenshotParams) => {
  return {
    src: buildScreenshotPath({ locale: getLocale(), formFactor, name }),
    type: 'image/webp',
    sizes: buildScreenshotSizes(formFactor),
    form_factor: formFactor,
    label: getScreenshotLabel(name)
  }
}

const APP_ICONS = APP_ICON_PURPOSES.flatMap((purpose) => {
  return APP_ICON_SIZES.map((size) => {
    return {
      src: buildAppIconPathname(size, purpose),
      type: 'image/png',
      sizes: buildAppIconSizes(size),
      purpose
    }
  })
})

const buildManifest = () => {
  return {
    id: WEB_APP_ID,
    name: SITE_NAME,
    short_name: SITE_NAME,
    description: m.manifest_description(),
    lang: getLocale(),
    dir: 'ltr',
    start_url: withLauncherTracking('/memes'),
    scope: '/',
    display: 'standalone',
    orientation: 'portrait-primary',
    background_color: WEB_APP_BACKGROUND_COLOR,
    theme_color: WEB_APP_THEME_COLOR,
    categories: [
      m.manifest_category_entertainment(),
      m.manifest_category_humor(),
      m.manifest_category_memes(),
      m.manifest_category_creation(),
      m.manifest_category_social()
    ],
    icons: APP_ICONS,
    shortcuts: [
      {
        name: m.nav_reels(),
        short_name: m.nav_reels(),
        description: m.manifest_shortcut_reels_description(),
        url: withLauncherTracking('/reels'),
        icons: [
          {
            src: '/images/shortcuts/reels.png',
            type: 'image/png',
            sizes: '96x96'
          }
        ]
      },
      {
        name: m.nav_search(),
        short_name: m.nav_search(),
        description: m.manifest_shortcut_search_description(),
        url: withLauncherTracking('/memes/search'),
        icons: [
          {
            src: '/images/shortcuts/search.png',
            type: 'image/png',
            sizes: '96x96'
          }
        ]
      }
    ],
    screenshots: MANIFEST_SCREENSHOTS.map(buildScreenshot),
    launch_handler: {
      client_mode: ['navigate-existing', 'auto']
    },
    handle_links: 'preferred',
    share_target: {
      action: localizeHref('/submit', { locale: getLocale() }),
      method: 'GET',
      enctype: 'application/x-www-form-urlencoded',
      params: {
        url: 'url',
        text: 'text'
      }
    },
    prefer_related_applications: false
  }
}

export const Route = createFileRoute('/manifest.json')({
  server: {
    handlers: {
      GET: () => {
        return Response.json(buildManifest(), {
          headers: {
            'Content-Type': 'application/manifest+json'
          }
        })
      }
    }
  }
})

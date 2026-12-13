import type React from 'react'
import { pixelBasedPreset } from 'react-email'
import { LOGO_PATH } from '~/constants/branding'
import { buildUrl, websiteOrigin } from '~/lib/seo/url'

export const LOGO_URL = buildUrl(LOGO_PATH)
export const SITE_HOST = new URL(websiteOrigin).host
export const CONTACT_EMAIL = 'hello@petit-meme.io'

export const TABULAR_STYLE = {
  fontVariantNumeric: 'tabular-nums'
} as const satisfies React.CSSProperties

export const TAILWIND_CONFIG = {
  presets: [pixelBasedPreset],
  theme: {
    extend: {
      colors: {
        brand: '#0a0a0a',
        'brand-foreground': '#fafafa',
        'brand-muted': '#a3a3a3',
        'brand-muted-dark': '#737373',
        'brand-border': '#e5e5e5',
        'brand-button': '#0a0a0a',
        'brand-button-foreground': '#fafafa',
        'brand-danger': '#b91c1c',
        'brand-danger-bg': '#fef2f2',
        'brand-danger-border': '#fecaca',
        'brand-warning': '#b45309',
        'brand-warning-bg': '#fffbeb',
        'brand-warning-border': '#fde68a',
        'brand-success': '#15803d',
        'brand-success-bg': '#f0fdf4',
        'brand-success-border': '#bbf7d0'
      }
    }
  }
} as const satisfies typeof pixelBasedPreset

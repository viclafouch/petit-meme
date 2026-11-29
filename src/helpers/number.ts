import { CENTS_PER_EURO, CURRENCY } from '~/constants/number'
import type { Locale } from '~/paraglide/runtime'

type FormatCurrencyParams = {
  locale: Locale
} & Intl.NumberFormatOptions

const DEFAULT_CURRENCY_OPTIONS = {
  style: 'currency',
  minimumFractionDigits: 0,
  currency: CURRENCY
} as const satisfies Intl.NumberFormatOptions

function formatEuros(
  euros: number,
  { locale, ...options }: FormatCurrencyParams
) {
  return euros.toLocaleString(locale, {
    ...DEFAULT_CURRENCY_OPTIONS,
    ...options
  })
}

export function getRandomFloatInRange(min: number, max: number) {
  return min + Math.random() * (max - min)
}

export function convertCentsToEuros(cents: number) {
  return cents / CENTS_PER_EURO
}

export function formatCentsToEuros(
  cents: number,
  params: FormatCurrencyParams
) {
  const euros = convertCentsToEuros(cents)

  return formatEuros(euros, params)
}

export const formatCount = (
  count: number,
  locale: Locale,
  notation: 'standard' | 'compact'
) => {
  return new Intl.NumberFormat(locale, { notation }).format(count)
}

export const pickFrenchPlural = (
  count: number,
  singular: string,
  plural: string
) => {
  return count > 1 ? plural : singular
}

import {
  BYTES_PER_MEGABYTE,
  CENTS_PER_EURO,
  CURRENCY
} from '~/constants/number'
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

type CountNotation = 'standard' | 'compact'

const countFormatterByLocaleAndNotation = new Map<string, Intl.NumberFormat>()

const getCountFormatter = (locale: Locale, notation: CountNotation) => {
  const key = `${locale}:${notation}`
  const cached = countFormatterByLocaleAndNotation.get(key)

  if (cached) {
    return cached
  }

  const formatter = new Intl.NumberFormat(locale, { notation })
  countFormatterByLocaleAndNotation.set(key, formatter)

  return formatter
}

export const formatCount = (
  count: number,
  locale: Locale,
  notation: CountNotation
) => {
  return getCountFormatter(locale, notation).format(count)
}

export const pickFrenchPlural = (
  count: number,
  singular: string,
  plural: string
) => {
  return count > 1 ? plural : singular
}

export const formatDiscount = (share: number, locale: Locale) => {
  return new Intl.NumberFormat(locale, {
    style: 'percent',
    signDisplay: 'negative'
  }).format(-share)
}

export const formatMegabytes = (bytes: number, locale: Locale) => {
  return new Intl.NumberFormat(locale, {
    style: 'unit',
    unit: 'megabyte',
    maximumFractionDigits: 1
  }).format(bytes / BYTES_PER_MEGABYTE)
}

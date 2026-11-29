const ID_ALPHABET =
  '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'

export const ID_LENGTH = {
  short: 14,
  long: 24,
  checkoutSession: 58,
  invoicePrefix: 8
} as const

export const buildRandomToken = (length: number) => {
  return Array.from(crypto.getRandomValues(new Uint8Array(length)), (byte) => {
    return ID_ALPHABET[byte % ID_ALPHABET.length]
  }).join('')
}

export const buildId = (prefix: string, length: number = ID_LENGTH.long) => {
  return `${prefix}_${buildRandomToken(length)}`
}

import { z } from 'zod'
import { HOUR } from '~/constants/time'

const CHECKOUT_INTENT_STORAGE_KEY = 'premium-checkout-intent'

const CHECKOUT_INTENT_SCHEMA = z.object({
  billingPeriod: z.enum(['monthly', 'yearly']),
  savedAt: z.number()
})

type CheckoutIntent = z.infer<typeof CHECKOUT_INTENT_SCHEMA>

const readCheckoutIntent = () => {
  try {
    const result = CHECKOUT_INTENT_SCHEMA.safeParse(
      JSON.parse(localStorage.getItem(CHECKOUT_INTENT_STORAGE_KEY) ?? 'null')
    )

    return result.success && Date.now() - result.data.savedAt < HOUR
      ? result.data
      : null
  } catch {
    return null
  }
}

export const rememberCheckoutIntent = (
  billingPeriod: CheckoutIntent['billingPeriod']
) => {
  localStorage.setItem(
    CHECKOUT_INTENT_STORAGE_KEY,
    JSON.stringify({ billingPeriod, savedAt: Date.now() })
  )
}

export const matchHasCheckoutIntent = () => {
  return readCheckoutIntent() !== null
}

export const takeCheckoutIntent = () => {
  const intent = readCheckoutIntent()

  localStorage.removeItem(CHECKOUT_INTENT_STORAGE_KEY)

  return intent?.billingPeriod ?? null
}

import { z } from 'zod'
import { createServerFn } from '@tanstack/react-start'
import { locales } from '~/paraglide/runtime'
import { getFaqItems } from '~/routes/_public__root/_default/faq/-lib/faq-items'

export const listFaqItems = createServerFn({ method: 'GET' })
  .validator(z.object({ locale: z.enum(locales) }))
  .handler(({ data }) => {
    return getFaqItems(data.locale)
  })

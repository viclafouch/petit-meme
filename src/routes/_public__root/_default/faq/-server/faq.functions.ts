import { z } from 'zod'
import { createServerFn } from '@tanstack/react-start'
import { locales } from '~/paraglide/runtime'
import { getFaqItems } from '~/routes/_public__root/_default/faq/-lib/faq-items'

export const listFaqItems = createServerFn({ method: 'GET' })
  .validator((data: unknown) => {
    return z.object({ locale: z.enum(locales) }).parse(data)
  })
  .handler(({ data }) => {
    return getFaqItems(data.locale)
  })

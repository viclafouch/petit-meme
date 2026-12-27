import { FaqSection } from '~/components/marketing/faq-section'
import { m } from '~/paraglide/messages'
import { getPricingFaqItems } from './faq-items'

export const PricingFaq = () => {
  return (
    <FaqSection
      items={getPricingFaqItems()}
      heading={m.common_faq_heading()}
      className="mx-auto w-full max-w-2xl"
      headingClassName="font-bricolage text-2xl font-semibold text-center mb-8 sm:text-3xl"
    />
  )
}

import React from 'react'
import { m } from '~/paraglide/messages'

const getPremiumReasons = () => {
  return [
    {
      sticker: '/images/roll-safe.png',
      title: m.pricing_reason_watermark_title(),
      text: m.pricing_reason_watermark_text()
    },
    {
      sticker: '/images/doge.png',
      title: m.pricing_reason_sound_title(),
      text: m.pricing_reason_sound_text()
    },
    {
      sticker: '/images/ricardo.png',
      title: m.pricing_reason_exports_title(),
      text: m.pricing_reason_exports_text()
    },
    {
      sticker: '/images/cat.png',
      title: m.pricing_reason_caps_title(),
      text: m.pricing_reason_caps_text()
    }
  ]
}

export const PremiumReasons = () => {
  const headingId = React.useId()

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-20">
      <h2
        id={headingId}
        className="text-center font-bricolage text-3xl leading-heading font-semibold text-balance sm:text-4xl"
      >
        {m.pricing_reasons_heading()}
      </h2>
      <ul className="grid gap-x-6 gap-y-20 sm:grid-cols-2 lg:grid-cols-4">
        {getPremiumReasons().map(({ sticker, title, text }) => {
          return (
            <li
              key={title}
              className="group/reason relative flex flex-col gap-2 rounded-3xl border border-border bg-card/60 px-6 pt-24 pb-7 backdrop-blur-sm"
            >
              <img
                src={sticker}
                alt=""
                loading="lazy"
                decoding="async"
                className="absolute -top-16 left-4 h-36 w-44 -rotate-3 object-contain object-left-bottom drop-shadow-lg group-even/reason:rotate-3"
              />
              <h3 className="font-bricolage text-xl font-bold">{title}</h3>
              <p className="text-pretty text-muted-foreground max-xs:text-sm">
                {text}
              </p>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

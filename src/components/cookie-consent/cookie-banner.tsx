import React from 'react'
import { Cookie } from 'lucide-react'
import { AnimatePresence, useReducedMotion } from 'motion/react'
import * as motion from 'motion/react-m'
import { Link } from '@tanstack/react-router'
import { useSelector } from '@tanstack/react-store'
import { Button } from '~/components/ui/button'
import { DialogContent } from '~/components/ui/dialog'
import { CONSENT_BANNER_DELAY_MS } from '~/constants/cookie'
import { useIsMobile } from '~/hooks/use-is-mobile'
import { useTimeout } from '~/hooks/use-timeout'
import { trackOpenOverlay } from '~/lib/overlay-open'
import { m } from '~/paraglide/messages'
import { useCookieConsentStore } from '~/stores/cookie-consent.store'
import { useDialogStore } from '~/stores/dialog.store'

const BANNER_VIDEO_SRC = '/videos/want-a-cookie.mp4'
const BANNER_POSTER_SRC = '/images/want-a-cookie.webp'

const VideoCurve = () => {
  return (
    <svg
      viewBox="0 0 400 50"
      preserveAspectRatio="none"
      className="absolute inset-x-0 -bottom-px block h-12 w-full"
      aria-hidden="true"
    >
      <path d="M0,50 L0,18 Q200,-16 400,18 L400,50 Z" className="fill-card" />
    </svg>
  )
}

type BannerMediaProps = {
  isStill: boolean
}

const BannerMedia = ({ isStill }: BannerMediaProps) => {
  return (
    <div className="relative shrink-0">
      {isStill ? (
        <img
          src={BANNER_POSTER_SRC}
          alt=""
          className="aspect-4/3 max-h-dvh-40 w-full object-cover object-top"
        />
      ) : (
        <video
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          poster={BANNER_POSTER_SRC}
          className="aspect-4/3 max-h-dvh-40 w-full object-cover object-top sm:rounded-t-(--banner-radius)"
          src={BANNER_VIDEO_SRC}
          aria-hidden="true"
        />
      )}
      <VideoCurve />
    </div>
  )
}

export const CookieBanner = () => {
  const dialogStore = useDialogStore()
  const cookieConsentStore = useCookieConsentStore()
  const isBannerVisible = useSelector(cookieConsentStore, (state) => {
    return state.isBannerVisible
  })
  const { acceptAll, openSettings } = cookieConsentStore.actions
  const isMobile = useIsMobile()
  const isReducedMotion = useReducedMotion()
  const isDialogOpen = useSelector(dialogStore, (state) => {
    return state.isOpen
  })
  const [hasDelayElapsed, setHasDelayElapsed] = React.useState(false)

  useTimeout({
    callback: () => {
      setHasDelayElapsed(true)
    },
    delayMs: CONSENT_BANNER_DELAY_MS
  })

  const slideInitial = isMobile
    ? { y: '100%', opacity: 0 }
    : { x: '-100%', opacity: 0 }

  const slideAnimate = isMobile ? { y: 0, opacity: 1 } : { x: 0, opacity: 1 }

  const slideExit = isMobile
    ? { y: '100%', opacity: 0 }
    : { x: '-110%', opacity: 0 }

  return (
    <AnimatePresence>
      {isBannerVisible && hasDelayElapsed && !isDialogOpen ? (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{
              opacity: 1,
              transition: { duration: 0.3 }
            }}
            exit={{ opacity: 0, transition: { duration: 0.2 } }}
            ref={trackOpenOverlay}
            data-slot="dialog-overlay"
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm"
            aria-hidden="true"
          />
          <motion.dialog
            open
            initial={slideInitial}
            animate={{
              ...slideAnimate,
              transition: {
                type: 'spring',
                damping: 28,
                stiffness: 220
              }
            }}
            exit={{
              ...slideExit,
              transition: { type: 'spring', damping: 32, stiffness: 300 }
            }}
            className="fixed bottom-0 left-0 z-50 w-full bg-transparent text-inherit sm:bottom-5 sm:left-5 sm:w-banner"
            aria-label={m.cookie_title()}
          >
            <div
              className="flex max-h-dvh flex-col overflow-hidden bg-card shadow-2xl sm:max-h-banner sm:rounded-(--banner-radius) sm:ring-1 sm:ring-border/30"
              style={{ '--banner-radius': '1.5rem' }}
            >
              <BannerMedia isStill={isMobile || isReducedMotion === true} />
              <div className="flex flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-7 pb-5 pt-1">
                <div className="space-y-0.5">
                  <p className="text-sm text-muted-foreground">
                    {m.cookie_greeting()}
                  </p>
                  <h2 className="text-2xl font-extrabold tracking-tight">
                    {m.cookie_title()}{' '}
                    <Cookie
                      className="mb-0.5 inline size-6"
                      aria-hidden="true"
                    />
                  </h2>
                </div>
                <p className="text-label leading-relaxed text-muted-foreground">
                  {m.cookie_description()}{' '}
                  <Link
                    to="/privacy"
                    className="text-foreground/70 underline decoration-foreground/20 underline-offset-2 transition-colors hover:text-foreground hover:decoration-foreground/40"
                  >
                    {m.cookie_learn_more()}
                  </Link>
                </p>
              </div>
              <div className="flex items-center max-sm:pb-banner-safe banner-gap">
                <Button
                  variant="outline"
                  onClick={openSettings}
                  {...DialogContent.intent}
                  className="flex-1 rounded-none sm:rounded-bl-banner border-x-0 border-b-0 text-muted-foreground shadow-none hover:text-foreground"
                >
                  {m.cookie_customize()}
                </Button>
                <Button
                  onClick={acceptAll}
                  className="flex-1 rounded-none sm:rounded-br-banner font-bold"
                >
                  {m.cookie_accept()}
                </Button>
              </div>
            </div>
          </motion.dialog>
        </>
      ) : null}
    </AnimatePresence>
  )
}

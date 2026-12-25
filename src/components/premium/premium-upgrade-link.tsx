import type React from 'react'
import { Crown } from 'lucide-react'
import { Link } from '@tanstack/react-router'
import {
  type PremiumSurface,
  trackPremiumLinkClicked
} from '~/lib/premium-analytics'
import { m } from '~/paraglide/messages'

type PremiumUpgradeLinkProps = {
  surface: PremiumSurface
  onNavigate: () => void
  ref?: React.Ref<HTMLAnchorElement>
}

export const PremiumUpgradeLink = ({
  surface,
  onNavigate,
  ref
}: PremiumUpgradeLinkProps) => {
  return (
    <Link
      ref={ref}
      to="/pricing"
      preload={surface === 'after-export' ? false : 'intent'}
      className="pill pill-premium min-h-12 w-full text-base"
      onClick={() => {
        trackPremiumLinkClicked(surface)
        onNavigate()
      }}
    >
      <Crown aria-hidden="true" className="size-4.5" />
      {m.nav_upgrade_premium()}
    </Link>
  )
}

import type React from 'react'
import { Link } from '@tanstack/react-router'
import { buttonVariants } from '~/components/ui/button-variants'
import { cn } from '~/lib/utils'
import { m } from '~/paraglide/messages'

type PremiumUpgradeLinkProps = {
  icon: React.ComponentType<{ className: string; 'aria-hidden': 'true' }>
  onNavigate: () => void
  ref?: React.Ref<HTMLAnchorElement>
}

export const PremiumUpgradeLink = ({
  icon: Icon,
  onNavigate,
  ref
}: PremiumUpgradeLinkProps) => {
  return (
    <Link
      ref={ref}
      to="/pricing"
      className={cn(buttonVariants({ size: 'lg', className: 'w-full' }))}
      onClick={onNavigate}
    >
      <Icon className="size-4" aria-hidden="true" />
      {m.nav_upgrade_premium()}
    </Link>
  )
}

import { Clock, Crown, FilePlay, Gift, Users } from 'lucide-react'
import { StatTiles } from '~/routes/admin/-components/stat-tiles'
import type { DashboardTotals } from '~/server/admin/dashboard/dashboard.functions'
import type { IconConfig } from './types'

const TOTAL_CONFIGS = [
  {
    key: 'publishedMemes',
    label: 'Memes publiés',
    icon: <FilePlay className="size-4" />
  },
  {
    key: 'pendingMemes',
    label: 'En attente',
    icon: <Clock className="size-4" />
  },
  {
    key: 'totalUsers',
    label: 'Utilisateurs',
    icon: <Users className="size-4" />
  },
  {
    key: 'paidPremium',
    label: 'Premium payants',
    icon: <Crown className="size-4" />
  },
  {
    key: 'grantedPremium',
    label: 'Premium offerts',
    icon: <Gift className="size-4" />
  }
] as const satisfies readonly IconConfig<keyof DashboardTotals>[]

type TotalsSectionProps = {
  totals: DashboardTotals
}

export const TotalsSection = ({ totals }: TotalsSectionProps) => {
  return (
    <StatTiles
      tiles={TOTAL_CONFIGS.map((config) => {
        return {
          key: config.key,
          label: config.label,
          value: totals[config.key],
          icon: config.icon
        }
      })}
    />
  )
}

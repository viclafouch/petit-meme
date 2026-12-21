import { Radio } from '@base-ui/react/radio'
import { RadioGroup } from '@base-ui/react/radio-group'
import { ANNUAL_DISCOUNT_PERCENT, type BillingPeriod } from '~/constants/plan'
import { m } from '~/paraglide/messages'

type BillingToggleProps = {
  billingPeriod: BillingPeriod
  onBillingPeriodChange: (period: BillingPeriod) => void
}

const OPTION_CLASS_NAME =
  'relative flex min-h-11 items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold text-muted-foreground transition-[color,scale] duration-(--duration-fast) ease-(--ease-out-strong) focus-visible:focus-ring active:scale-(--scale-press) data-checked:text-foreground mouse:hover:text-foreground'

export const BillingToggle = ({
  billingPeriod,
  onBillingPeriodChange
}: BillingToggleProps) => {
  return (
    <RadioGroup
      value={billingPeriod}
      onValueChange={onBillingPeriodChange}
      data-period={billingPeriod}
      aria-label={m.pricing_billing_period()}
      className="group/billing relative isolate grid w-fit grid-cols-2 rounded-full bg-secondary p-1"
    >
      <span
        aria-hidden="true"
        className="absolute inset-y-1 left-1 z-(--z-behind) w-[calc(50%-0.25rem)] rounded-full bg-background shadow-sm transition-[translate] duration-(--duration-base) ease-(--ease-out-strong) group-data-[period=yearly]/billing:translate-x-full motion-reduce:transition-none"
      />
      <Radio.Root value="monthly" className={OPTION_CLASS_NAME}>
        {m.pricing_monthly()}
      </Radio.Root>
      <Radio.Root value="yearly" className={OPTION_CLASS_NAME}>
        {m.pricing_yearly()}
        <span className="amber-badge px-2 py-0.5">
          -{ANNUAL_DISCOUNT_PERCENT}%
        </span>
      </Radio.Root>
    </RadioGroup>
  )
}

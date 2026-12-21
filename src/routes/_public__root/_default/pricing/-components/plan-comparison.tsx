import { Check, Crown, X } from 'lucide-react'
import { cn } from '~/lib/utils'
import { m } from '~/paraglide/messages'
import { getPlanComparison } from '~/routes/_public__root/_default/pricing/-lib/plan-comparison'
import planComparisonCss from './plan-comparison.css?url'
import { PlanFloor } from './plan-floor'

type PlanAccessCellProps = {
  isIncluded: boolean
  note?: string
  isPremium?: boolean
}

const PlanAccessCell = ({
  isIncluded,
  note,
  isPremium = false
}: PlanAccessCellProps) => {
  const Icon = isIncluded ? Check : X

  return (
    <td
      className={cn(
        'px-3 py-3.5 align-middle max-xs:px-1 sm:px-5',
        isPremium
          ? 'bg-premium-tint group-last/row:rounded-b-2xl'
          : 'border-t border-border'
      )}
    >
      <span className="flex flex-col items-center gap-1 text-center sm:flex-row sm:gap-2 sm:text-left">
        <span
          className={cn(
            'grid size-6 shrink-0 place-items-center rounded-full',
            isPremium && 'bg-amber-500 text-black',
            !isPremium && isIncluded && 'bg-foreground/10 text-foreground',
            !isIncluded && 'bg-sale/15 text-sale'
          )}
        >
          <Icon aria-hidden="true" className="size-3.5" strokeWidth={3} />
        </span>
        <span className="sr-only">
          {isIncluded ? m.pricing_sr_included() : m.pricing_sr_not_included()}
        </span>
        {note ? (
          <span
            className={cn(
              'text-xs sm:text-sm',
              isPremium ? 'font-semibold' : 'text-muted-foreground'
            )}
          >
            {note}
          </span>
        ) : null}
      </span>
    </td>
  )
}

export const PlanComparison = () => {
  return (
    <div className="plan-comparison relative isolate w-full max-w-2xl xl:max-w-none">
      <link rel="stylesheet" href={planComparisonCss} precedence="default" />
      <PlanFloor />
      <table className="plan-card relative w-full table-fixed border-separate border-spacing-0 rounded-3xl p-2 text-sm max-xs:p-0.5 sm:p-3 sm:text-base">
        <caption className="sr-only">{m.pricing_plans_comparison()}</caption>
        <thead>
          <tr>
            <th scope="col" className="w-[38%] max-xs:w-5/12">
              <span className="sr-only">{m.pricing_feature()}</span>
            </th>
            <th
              scope="col"
              className="px-3 pt-4 pb-3 text-center font-semibold text-muted-foreground sm:px-5 sm:text-left"
            >
              {m.plan_free_title()}
            </th>
            <th
              scope="col"
              className="rounded-t-2xl bg-premium-tint px-3 pt-4 pb-3 sm:px-5"
            >
              <span className="flex items-center justify-center gap-2 font-bricolage text-lg font-bold sm:justify-start">
                <Crown
                  aria-hidden="true"
                  className="size-4.5 fill-current text-amber-500"
                />
                {m.plan_premium_title()}
              </span>
            </th>
          </tr>
        </thead>
        <tbody>
          {getPlanComparison().map(
            ({ label, detail, detailOnFloor, free, premium }) => {
              return (
                <tr key={label} className="group/row">
                  <th
                    scope="row"
                    className="border-t border-border py-3.5 pr-2 pl-3 text-left align-middle max-xs:pr-1 max-xs:pl-2"
                  >
                    <span
                      className={cn(
                        'block',
                        detailOnFloor && 'plan-label-on-floor'
                      )}
                    >
                      <span className="block font-semibold max-xs:text-label">
                        {label}
                      </span>
                      <span
                        className={cn(
                          'text-xs font-normal text-muted-foreground',
                          detailOnFloor ? 'plan-detail-off-floor' : 'block'
                        )}
                      >
                        {detail}
                      </span>
                      {detailOnFloor ? (
                        <span className="plan-detail-on-floor text-xs font-normal text-muted-foreground">
                          {detailOnFloor}
                        </span>
                      ) : null}
                    </span>
                  </th>
                  <PlanAccessCell {...free} />
                  <PlanAccessCell {...premium} isPremium />
                </tr>
              )
            }
          )}
        </tbody>
      </table>
      <img
        src="/images/will-smith.png"
        alt=""
        decoding="async"
        className="plan-presenter"
      />
    </div>
  )
}

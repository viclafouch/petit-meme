import React from 'react'
import { CreditCard, Download, Key, Sparkles, Trash } from 'lucide-react'
import { toast } from 'sonner'
import { useMutation } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useStripeCheckout } from '~/components/premium/use-stripe-checkout'
import { Button } from '~/components/ui/button'
import { buttonVariants } from '~/components/ui/button-variants'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '~/components/ui/card'
import { Label } from '~/components/ui/label'
import { LoadingButton } from '~/components/ui/loading-button'
import { Separator } from '~/components/ui/separator'
import { DeleteAccountDialog } from '~/components/user/delete-account-dialog'
import { UpdatePasswordDialog } from '~/components/user/update-password-dialog'
import { getFreePlan, getPremiumPlan } from '~/constants/plan'
import { matchIsPremiumGranted, type SessionUser } from '~/helpers/role'
import {
  formatSubscriptionEnding,
  getSubscriptionDisplayInfo,
  getSubscriptionEnding,
  getSubscriptionState,
  matchIsCancellationPending
} from '~/helpers/subscription'
import { downloadBlob } from '~/lib/download'
import { captureWithFeature } from '~/lib/sentry'
import { cn } from '~/lib/utils'
import { m } from '~/paraglide/messages'
import { getLocale } from '~/paraglide/runtime'
import type { PremiumSubscription } from '~/server/subscription/subscription.functions'
import { exportUserData } from '~/server/user/user.functions'

type SettingsRowProps = {
  label: string
  description: React.ReactNode
  action?: React.ReactNode
}

const SettingsRow = ({ label, description, action }: SettingsRowProps) => {
  return (
    <div className="flex md:items-center justify-between gap-6 flex-col md:flex-row">
      <div className="space-y-1">
        <Label className="text-base">{label}</Label>
        <p className="text-muted-foreground text-sm">{description}</p>
      </div>
      {action}
    </div>
  )
}

type ProfileContentProps = {
  user: SessionUser
  premiumSubscription: PremiumSubscription | null
}

type SubscriptionRowProps = {
  user: SessionUser
  premiumSubscription: PremiumSubscription | null
}

const SubscriptionRow = ({
  user,
  premiumSubscription
}: SubscriptionRowProps) => {
  const { goToBillingPortal } = useStripeCheckout()

  if (premiumSubscription) {
    const subscriptionNote =
      getSubscriptionState(premiumSubscription) === 'failing'
        ? {
            text: m.settings_subscription_payment_failing(),
            className: 'text-destructive'
          }
        : {
            text: formatSubscriptionEnding(
              getSubscriptionEnding(premiumSubscription),
              getLocale()
            ),
            className: 'text-info'
          }

    return (
      <SettingsRow
        label={m.settings_current_subscription()}
        description={
          <>
            {getPremiumPlan().title} -{' '}
            {
              getSubscriptionDisplayInfo({
                billingInterval: premiumSubscription.billingInterval,
                locale: getLocale()
              }).displayPrice
            }
            {subscriptionNote.text ? (
              <>
                {' '}
                -{' '}
                <span className={subscriptionNote.className}>
                  {subscriptionNote.text}
                </span>
              </>
            ) : null}
          </>
        }
        action={
          <Button
            variant="outline"
            onClick={(event) => {
              event.preventDefault()
              void goToBillingPortal()
            }}
          >
            <CreditCard />
            {m.nav_manage_subscription()}
          </Button>
        }
      />
    )
  }

  if (matchIsPremiumGranted(user)) {
    return (
      <SettingsRow
        label={m.settings_current_subscription()}
        description={
          <>
            {getPremiumPlan().title} -{' '}
            <span className="text-info">{m.premium_granted_for_life()}</span>
          </>
        }
      />
    )
  }

  return (
    <SettingsRow
      label={m.settings_current_subscription()}
      description={`${getFreePlan().title} - ${m.pricing_free_label()}`}
      action={
        <Link
          to="/pricing"
          className={cn(
            buttonVariants({
              className:
                'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-400/30 dark:bg-amber-400/15 dark:text-amber-400 dark:hover:bg-amber-400/25'
            })
          )}
        >
          <Sparkles />
          {m.nav_upgrade_premium()}
        </Link>
      }
    />
  )
}

export const ProfileContent = ({
  user,
  premiumSubscription
}: ProfileContentProps) => {
  const [isUpdatePasswordOpened, setIsUpdatePasswordOpened] =
    React.useState(false)
  const [isDeleteAccountOpened, setIsDeleteAccountOpened] =
    React.useState(false)

  const exportMutation = useMutation({
    mutationFn: async () => {
      const data = await exportUserData()
      const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: 'application/json'
      })
      const filename = `${m.settings_data_export_filename()}.json`
      downloadBlob(blob, filename)
    },
    onSuccess: () => {
      toast.success(m.settings_data_exported())
    },
    onError: (error) => {
      captureWithFeature(error, 'data-export')
      toast.error(m.settings_data_export_error())
    }
  })

  return (
    <>
      <UpdatePasswordDialog
        open={isUpdatePasswordOpened}
        onOpenChange={setIsUpdatePasswordOpened}
        user={user}
      />
      <DeleteAccountDialog
        open={isDeleteAccountOpened}
        onOpenChange={setIsDeleteAccountOpened}
        user={user}
      />
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>{m.settings_account_title()}</CardTitle>
            <CardDescription>
              {m.settings_account_description()}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <SubscriptionRow
              user={user}
              premiumSubscription={premiumSubscription}
            />
            <Separator />
            <SettingsRow
              label={m.common_password()}
              description={m.settings_password_description()}
              action={
                <Button
                  variant="outline"
                  onClick={() => {
                    setIsUpdatePasswordOpened(true)
                  }}
                >
                  <Key />
                  {m.settings_change_password()}
                </Button>
              }
            />
            <Separator />
            <SettingsRow
              label={m.settings_data_label()}
              description={m.settings_data_description()}
              action={
                <LoadingButton
                  variant="outline"
                  isLoading={exportMutation.isPending}
                  onClick={() => {
                    exportMutation.mutate()
                  }}
                >
                  <Download />
                  {m.settings_download_data()}
                </LoadingButton>
              }
            />
          </CardContent>
        </Card>
        <Card className="border-destructive/50">
          <CardHeader>
            <CardTitle className="text-destructive">
              {m.settings_danger_zone()}
            </CardTitle>
            <CardDescription>{m.settings_danger_description()}</CardDescription>
          </CardHeader>
          <CardContent>
            <SettingsRow
              label={m.settings_delete_account()}
              description={m.settings_delete_account_description()}
              action={
                <Button
                  variant="destructive"
                  onClick={() => {
                    if (
                      premiumSubscription &&
                      !matchIsCancellationPending(premiumSubscription)
                    ) {
                      toast.error(m.settings_cancel_subscription_first())

                      return
                    }

                    setIsDeleteAccountOpened(true)
                  }}
                >
                  <Trash />
                  {m.settings_delete_account()}
                </Button>
              }
            />
          </CardContent>
        </Card>
      </div>
    </>
  )
}

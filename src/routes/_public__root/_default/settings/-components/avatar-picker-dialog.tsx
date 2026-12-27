import type React from 'react'
import type { DialogTriggerRender } from '~/@types/dialog'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from '~/components/animate-ui/base/dialog'
import {
  RadioToggleGroup,
  RadioToggleGroupItem
} from '~/components/ui/radio-toggle-group'
import { Separator } from '~/components/ui/separator'
import {
  AVATAR_CATALOG,
  AVATAR_PROVIDER_SELECTION,
  type AvatarSelection
} from '~/constants/avatar'
import { SELECTED_TILE_RING_CLASS_NAME } from '~/constants/ui'
import { resolveAvatarPath } from '~/helpers/avatar'
import type { SessionUser } from '~/helpers/role'
import { cn } from '~/lib/utils'
import { m } from '~/paraglide/messages'
import { useUpdateAvatar } from '~/routes/_public__root/_default/settings/-components/use-update-avatar'

const AVATAR_TILE_CLASS_NAME = cn(
  'aspect-square size-auto min-w-11 flex-none rounded-full p-0 first-of-type:rounded-full last-of-type:rounded-full',
  SELECTED_TILE_RING_CLASS_NAME
)

type AvatarSectionProps = {
  label: string
  children: React.ReactNode
}

const AvatarSection = ({ label, children }: AvatarSectionProps) => {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs text-muted-foreground">{label}</p>
      <div className="grid grid-cols-4 gap-3 sm:grid-cols-6">{children}</div>
    </div>
  )
}

type AvatarTileProps = {
  selection: AvatarSelection
  image: string
  label: string
  isSelected: boolean
}

const AvatarTile = ({
  selection,
  image,
  label,
  isSelected
}: AvatarTileProps) => {
  return (
    <RadioToggleGroupItem
      value={selection}
      aria-label={label}
      data-active={isSelected || undefined}
      className={AVATAR_TILE_CLASS_NAME}
    >
      <img
        src={image}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        loading="lazy"
        decoding="async"
        className="size-full rounded-full object-cover"
      />
    </RadioToggleGroupItem>
  )
}

type AvatarPickerDialogProps = {
  user: SessionUser
  trigger: DialogTriggerRender
}

export const AvatarPickerDialog = ({
  trigger,
  user
}: AvatarPickerDialogProps) => {
  const updateAvatarMutation = useUpdateAvatar()

  const providerAvatar = user.providerAvatar ?? null
  const selectedSlot = AVATAR_CATALOG.find((slot) => {
    return resolveAvatarPath(slot.id) === user.image
  })

  const resolveCurrentSelection = (): AvatarSelection | null => {
    if (selectedSlot) {
      return selectedSlot.id
    }

    return user.image === providerAvatar ? AVATAR_PROVIDER_SELECTION : null
  }

  return (
    <Dialog>
      <DialogTrigger render={trigger} />
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{m.settings_avatar_change()}</DialogTitle>
          <DialogDescription>
            {m.settings_avatar_description()}
          </DialogDescription>
        </DialogHeader>
        <RadioToggleGroup
          value={resolveCurrentSelection()}
          onValueChange={(selection) => {
            if (selection !== null) {
              updateAvatarMutation.mutate(selection)
            }
          }}
          aria-label={m.settings_avatar_change()}
          aria-busy={updateAvatarMutation.isPending}
          className="flex max-h-(--max-height-dvh-60) w-full flex-col items-stretch gap-4 overflow-y-auto overscroll-contain p-1"
        >
          {providerAvatar ? (
            <>
              <AvatarSection label={m.settings_avatar_provider_label()}>
                <AvatarTile
                  selection={AVATAR_PROVIDER_SELECTION}
                  image={providerAvatar}
                  label={m.settings_avatar_provider_label()}
                  isSelected={user.image === providerAvatar}
                />
              </AvatarSection>
              <Separator />
            </>
          ) : null}
          <AvatarSection label={m.settings_avatar_catalog_label()}>
            {AVATAR_CATALOG.map((slot, index) => {
              const image = resolveAvatarPath(slot.id)

              return (
                <AvatarTile
                  key={slot.id}
                  selection={slot.id}
                  image={image}
                  label={m.settings_avatar_slot_label({
                    number: String(index + 1)
                  })}
                  isSelected={user.image === image}
                />
              )
            })}
          </AvatarSection>
        </RadioToggleGroup>
      </DialogContent>
    </Dialog>
  )
}

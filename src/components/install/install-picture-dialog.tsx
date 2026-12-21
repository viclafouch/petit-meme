import type React from 'react'
import { AppIcon } from '~/components/install/app-icon'
import { PictureDialog } from '~/components/ui/picture-dialog'

type InstallPictureDialogProps = Omit<
  React.ComponentProps<typeof PictureDialog>,
  'pictureSrc' | 'pictureOverlay'
>

export const InstallPictureDialog = (props: InstallPictureDialogProps) => {
  return (
    <PictureDialog
      {...props}
      pictureSrc="/images/invitations/install-app.webp"
      pictureOverlay={
        <div className="absolute inset-y-0 left-0 flex w-1/2 flex-col items-center justify-center gap-2">
          <AppIcon size={80} className="size-20" />
          <span className="text-sm font-medium text-white">Petit Meme</span>
        </div>
      }
    />
  )
}

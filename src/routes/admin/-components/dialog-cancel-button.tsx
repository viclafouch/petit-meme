import { Button } from '~/components/ui/button'
import { DialogClose } from '~/components/ui/dialog'

export const DialogCancelButton = () => {
  return (
    <DialogClose render={<Button type="button" variant="outline" />}>
      Annuler
    </DialogClose>
  )
}

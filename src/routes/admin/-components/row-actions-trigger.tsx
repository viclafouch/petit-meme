import { EllipsisVertical } from 'lucide-react'
import { Button } from '~/components/ui/button'
import { DropdownMenuTrigger } from '~/components/ui/dropdown-menu'
import { cn } from '~/lib/utils'

type RowActionsTriggerProps = {
  className?: string
}

export const RowActionsTrigger = ({
  className = 'ml-auto'
}: RowActionsTriggerProps) => {
  return (
    <DropdownMenuTrigger
      render={
        <Button
          variant="ghost"
          className={cn(
            'flex text-muted-foreground data-popup-open:bg-muted',
            className
          )}
          size="icon"
        />
      }
    >
      <EllipsisVertical />
      <span className="sr-only">Actions</span>
    </DropdownMenuTrigger>
  )
}

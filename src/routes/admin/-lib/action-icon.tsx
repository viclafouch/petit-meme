import {
  Ban,
  CircleSlash,
  Gift,
  SquarePen,
  FilePlus,
  RefreshCw,
  ShieldOff,
  Trash,
  Upload
} from 'lucide-react'

export function getActionIcon(action: string) {
  switch (action) {
    case 'create': {
      return <FilePlus className="size-4" />
    }

    case 'edit': {
      return <SquarePen className="size-4" />
    }

    case 'delete': {
      return <Trash className="size-4" />
    }

    case 'ban': {
      return <Ban className="size-4" />
    }

    case 'unban': {
      return <ShieldOff className="size-4" />
    }

    case 'status_change': {
      return <RefreshCw className="size-4" />
    }

    case 'watermark_upload': {
      return <Upload className="size-4" />
    }

    case 'premium_grant': {
      return <Gift className="size-4" />
    }

    case 'premium_revoke': {
      return <CircleSlash className="size-4" />
    }

    default: {
      return <SquarePen className="size-4" />
    }
  }
}

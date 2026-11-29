import { getRouteApi } from '@tanstack/react-router'
import { AlertDialogContent } from '~/components/ui/alert-dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel
} from '~/components/ui/dropdown-menu'
import { RowActionsTrigger } from '~/routes/admin/-components/row-actions-trigger'
import type { AdminUserListItem } from '~/server/admin/user/user.functions'
import {
  getUserActionPermissions,
  NO_USER_ACTION_REASON,
  useUserActions
} from './use-user-actions'
import { UserActionDialogs } from './user-action-dialogs'

const routeApi = getRouteApi('/admin')

type UserActionsCellProps = {
  user: AdminUserListItem
}

export const UserActionsCell = ({ user }: UserActionsCellProps) => {
  const { user: admin } = routeApi.useRouteContext()
  const userActions = useUserActions({ userId: user.id })

  const permissions = getUserActionPermissions({
    target: user,
    adminId: admin.id
  })

  const hasActions =
    permissions.canBan || permissions.canUnban || permissions.canDelete

  return (
    <>
      <DropdownMenu>
        <RowActionsTrigger />
        <DropdownMenuContent align="end" className="w-32">
          {permissions.canUnban ? (
            <DropdownMenuItem
              onClick={() => {
                userActions.openDialog('unban')
              }}
              {...AlertDialogContent.intent}
            >
              Débannir
            </DropdownMenuItem>
          ) : null}
          {permissions.canBan ? (
            <DropdownMenuItem
              variant="destructive"
              onClick={() => {
                userActions.openDialog('ban')
              }}
              {...AlertDialogContent.intent}
            >
              Bannir
            </DropdownMenuItem>
          ) : null}
          {permissions.canDelete ? (
            <DropdownMenuItem
              variant="destructive"
              onClick={() => {
                userActions.openDialog('delete')
              }}
              {...AlertDialogContent.intent}
            >
              Supprimer
            </DropdownMenuItem>
          ) : null}
          {hasActions ? null : (
            <DropdownMenuGroup>
              <DropdownMenuLabel className="font-normal text-muted-foreground">
                {NO_USER_ACTION_REASON}
              </DropdownMenuLabel>
            </DropdownMenuGroup>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <UserActionDialogs userName={user.name} userActions={userActions} />
    </>
  )
}

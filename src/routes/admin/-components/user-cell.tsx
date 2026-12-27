import { UserAvatar } from '~/components/user/user-avatar'

type UserCellProps = {
  user: {
    name: string
    image: string | null | undefined
  }
}

export const UserCell = ({ user }: UserCellProps) => {
  return (
    <div className="flex items-center gap-2">
      <UserAvatar name={user.name} image={user.image} />
      <span className="max-w-24 truncate font-medium">{user.name}</span>
    </div>
  )
}

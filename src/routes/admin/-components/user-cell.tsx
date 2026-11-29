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
      <span className="font-medium truncate max-w-24">{user.name}</span>
    </div>
  )
}

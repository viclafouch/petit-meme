type EmptyMessageProps = {
  children: React.ReactNode
}

export const EmptyMessage = ({ children }: EmptyMessageProps) => {
  return (
    <p className="py-6 text-center text-sm text-muted-foreground">{children}</p>
  )
}

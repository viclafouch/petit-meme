import type React from 'react'

type AuthCardProps = {
  children: React.ReactNode
}

export const AuthCard = ({ children }: AuthCardProps) => {
  return (
    <div className="flex justify-center">
      <div className="flex w-full max-w-sm min-w-md flex-col items-center gap-y-4 rounded-md border border-muted bg-background px-6 py-8 shadow-md">
        {children}
      </div>
    </div>
  )
}

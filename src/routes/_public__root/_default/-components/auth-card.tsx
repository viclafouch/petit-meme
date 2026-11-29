import type React from 'react'

type AuthCardProps = {
  children: React.ReactNode
}

export const AuthCard = ({ children }: AuthCardProps) => {
  return (
    <div className="flex justify-center">
      <div className="min-w-md border-muted bg-background flex w-full max-w-sm flex-col items-center gap-y-4 rounded-md border px-6 py-8 shadow-md">
        {children}
      </div>
    </div>
  )
}

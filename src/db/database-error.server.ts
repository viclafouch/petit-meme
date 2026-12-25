const POSTGRES_UNIQUE_VIOLATION = '23505'

export const matchIsUniqueViolation = (error: unknown) => {
  return (
    error instanceof Error &&
    'sqlState' in error &&
    error.sqlState === POSTGRES_UNIQUE_VIOLATION
  )
}

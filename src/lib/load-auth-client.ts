export const loadAuthClient = async () => {
  const { authClient } = await import('~/lib/auth-client')

  return authClient
}

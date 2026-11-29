import { useClientSnapshot } from '~/hooks/use-client-snapshot'
import { authClient } from '~/lib/auth-client'

const getLastLoginMethodSnapshot = () => {
  return authClient.getLastUsedLoginMethod() ?? null
}

export const useLastLoginMethod = () => {
  return useClientSnapshot(getLastLoginMethodSnapshot, null)
}

import { useClientSnapshot } from '~/hooks/use-client-snapshot'

export const useNeedsCssFallback = (supportCondition: string): boolean => {
  return useClientSnapshot(() => {
    return !CSS.supports(supportCondition)
  }, false)
}

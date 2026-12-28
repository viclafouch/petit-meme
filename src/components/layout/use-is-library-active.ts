import { useMatchRoute } from '@tanstack/react-router'

export const useIsLibraryActive = () => {
  const matchRoute = useMatchRoute()

  return (
    matchRoute({ to: '/memes', fuzzy: true }) !== false &&
    matchRoute({ to: '/memes/search' }) === false
  )
}

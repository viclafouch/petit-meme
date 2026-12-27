import { isMatch, useMatches } from '@tanstack/react-router'

export const useCrumbMatches = () => {
  return useMatches({
    select: (matches) => {
      const isPending = matches.some((match) => {
        return match.status === 'pending'
      })

      if (isPending) {
        return []
      }

      return matches
        .filter((match) => {
          return isMatch(match, 'loaderData.crumb')
        })
        .map((match) => {
          return { fullPath: match.fullPath, crumb: match.loaderData?.crumb }
        })
    }
  })
}

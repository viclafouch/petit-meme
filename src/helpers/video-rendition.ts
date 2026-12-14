type ResolveRenditionResolutionParams = {
  width: number
  height: number
}

export const resolveRenditionResolution = ({
  width,
  height
}: ResolveRenditionResolutionParams) => {
  return Math.min(width, height)
}

export const pickRenditionLevel = (
  levelResolutions: readonly number[],
  chosenResolution: number
) => {
  const levelsByResolution = levelResolutions
    .map((resolution, level) => {
      return { resolution, level }
    })
    .toSorted((first, second) => {
      return first.resolution - second.resolution
    })
  const closestLevelBelow = levelsByResolution.findLast(({ resolution }) => {
    return resolution <= chosenResolution
  })

  return (closestLevelBelow ?? levelsByResolution.at(0))?.level
}

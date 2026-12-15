const NAMED_RESOLUTION_FOLDER = /\/(?<resolution>\d+)p\/[^/]+$/u

type ResolveRenditionResolutionParams = {
  uri: string
  width: number
  height: number
}

const readNamedResolution = (uri: string) => {
  const resolution = NAMED_RESOLUTION_FOLDER.exec(new URL(uri).pathname)?.groups
    ?.resolution

  return resolution === undefined ? null : Number(resolution)
}

export const resolveRenditionResolution = ({
  uri,
  width,
  height
}: ResolveRenditionResolutionParams) => {
  return readNamedResolution(uri) ?? Math.min(width, height)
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

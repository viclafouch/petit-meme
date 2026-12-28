type MatchCanOfferInstallParams = {
  isInstallable: boolean
  isOnPhone: boolean
  isOverFullScreenPlayer: boolean
  wasInstallOffered: boolean
}

export const matchCanOfferInstall = ({
  isInstallable,
  isOnPhone,
  isOverFullScreenPlayer,
  wasInstallOffered
}: MatchCanOfferInstallParams) => {
  return (
    isInstallable && isOnPhone && !isOverFullScreenPlayer && !wasInstallOffered
  )
}

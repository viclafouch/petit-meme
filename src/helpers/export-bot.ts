type BotVerdict = {
  isBot: boolean
  isVerifiedBot: boolean
  verifiedBotName: string | undefined
}

type MatchIsExportBotRefusedParams = {
  verdict: BotVerdict
  allowedBotNames: readonly string[]
}

export const matchIsExportBotRefused = ({
  verdict,
  allowedBotNames
}: MatchIsExportBotRefusedParams) => {
  if (!verdict.isBot) {
    return false
  }

  const isAllowedBot =
    verdict.isVerifiedBot &&
    verdict.verifiedBotName !== undefined &&
    allowedBotNames.includes(verdict.verifiedBotName)

  return !isAllowedBot
}

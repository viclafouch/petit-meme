import { checkBotId } from 'botid/server'
import { createServerOnlyFn } from '@tanstack/react-start'
import { matchIsDeployed } from '~/env/server.server'

export const fetchBotVerdict = createServerOnlyFn(async () => {
  const verdict = await checkBotId({
    developmentOptions: { isDevelopment: !matchIsDeployed() }
  })

  const isDetailed = 'verifiedBotName' in verdict

  return {
    isBot: verdict.isBot,
    isHuman: verdict.isHuman,
    isVerifiedBot: verdict.isVerifiedBot,
    isBypassed: verdict.bypassed,
    verifiedBotName: isDetailed ? verdict.verifiedBotName : undefined,
    verifiedBotCategory: isDetailed ? verdict.verifiedBotCategory : undefined
  }
})

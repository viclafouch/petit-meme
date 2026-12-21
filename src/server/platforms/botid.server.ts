import { checkBotId } from 'botid/server'
import { z } from 'zod'
import { createServerOnlyFn } from '@tanstack/react-start'
import { matchIsDeployed } from '~/env/server.server'

const IS_BOT_SCHEMA = z.boolean('BotID answered without a verdict')

export const fetchBotVerdict = createServerOnlyFn(async () => {
  const verdict = await checkBotId({
    developmentOptions: { isDevelopment: !matchIsDeployed() }
  })

  const isDetailed = 'verifiedBotName' in verdict

  return {
    isBot: IS_BOT_SCHEMA.parse(verdict.isBot),
    isHuman: verdict.isHuman,
    isVerifiedBot: verdict.isVerifiedBot,
    isBypassed: verdict.bypassed,
    verifiedBotName: isDetailed ? verdict.verifiedBotName : undefined,
    verifiedBotCategory: isDetailed ? verdict.verifiedBotCategory : undefined
  }
})

import { describe, expect, it } from 'vitest'
import { matchIsExportBotRefused } from '~/helpers/export-bot'

const ALLOWED_BOT_NAMES = ['petit-meme-agent']

const HUMAN = {
  isBot: false,
  isVerifiedBot: false,
  verifiedBotName: undefined
}

describe('matchIsExportBotRefused', () => {
  it('should let a human export', () => {
    expect(
      matchIsExportBotRefused({
        verdict: HUMAN,
        allowedBotNames: ALLOWED_BOT_NAMES
      })
    ).toBe(false)
  })

  it('should refuse a bot that proves no identity', () => {
    expect(
      matchIsExportBotRefused({
        verdict: {
          isBot: true,
          isVerifiedBot: false,
          verifiedBotName: undefined
        },
        allowedBotNames: ALLOWED_BOT_NAMES
      })
    ).toBe(true)
  })

  it('should refuse a verified AI agent the Creator never allowed', () => {
    expect(
      matchIsExportBotRefused({
        verdict: {
          isBot: true,
          isVerifiedBot: true,
          verifiedBotName: 'chatgpt-operator'
        },
        allowedBotNames: ALLOWED_BOT_NAMES
      })
    ).toBe(true)
  })

  it('should let a verified bot the Creator allowed export', () => {
    expect(
      matchIsExportBotRefused({
        verdict: {
          isBot: true,
          isVerifiedBot: true,
          verifiedBotName: 'petit-meme-agent'
        },
        allowedBotNames: ALLOWED_BOT_NAMES
      })
    ).toBe(false)
  })

  it('should refuse a bot that claims an allowed name without proving it', () => {
    expect(
      matchIsExportBotRefused({
        verdict: {
          isBot: true,
          isVerifiedBot: false,
          verifiedBotName: 'petit-meme-agent'
        },
        allowedBotNames: ALLOWED_BOT_NAMES
      })
    ).toBe(true)
  })
})

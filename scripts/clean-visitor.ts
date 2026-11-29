import { getCleanVisitor } from './lib/clean-visitor'

process.stdout.write(
  JSON.stringify(
    getCleanVisitor({ isAnalyticsAccepted: false, now: Date.now() })
  )
)

import { E2E_ENV } from '../../env'
import { answerPreflight, type Emulator } from '../emulator'
import { buildIndexingHandlers } from './indexing'
import { buildInsightsHandler, type ReceivedEvent } from './insights'
import { buildRecommendHandler } from './recommend'
import { buildSearchHandler } from './search'
import { createAlgoliaStore } from './store'
import { buildUsageHandler } from './usage'

export const buildAlgoliaEmulator = (): Emulator => {
  const store = createAlgoliaStore()
  const receivedEvents: ReceivedEvent[] = []

  return {
    name: 'Algolia',
    origin: E2E_ENV.VITE_ALGOLIA_ORIGIN,
    handlers: [
      answerPreflight,
      buildInsightsHandler(receivedEvents),
      buildRecommendHandler(store),
      buildSearchHandler(store),
      buildUsageHandler(store),
      ...buildIndexingHandlers(store)
    ]
  }
}

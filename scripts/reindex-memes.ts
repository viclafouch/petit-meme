import { replaceAllIndicesWithMemes } from '~/server/meme/meme-index-sync.server'
import { findAllMemeRecordRows } from '~/server/meme/meme-rows.server'
import { resolveAlgoliaIndexName } from '~/server/platforms/algolia.server'
import { logEnvironmentInfo } from './lib/env-guard'

const reindexMemes = async () => {
  logEnvironmentInfo()

  const results = await replaceAllIndicesWithMemes(
    await findAllMemeRecordRows()
  )

  for (const { locale, count } of results) {
    console.log(`Index ${resolveAlgoliaIndexName(locale)}: ${count} records`)
  }

  process.exit(0)
}

void reindexMemes()

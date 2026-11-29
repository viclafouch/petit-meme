import {
  ALGOLIA_ATTRIBUTES_FOR_FACETING,
  ALGOLIA_PRIMARY_INDEX_SETTINGS,
  ALGOLIA_REPLICA_CUSTOM_RANKINGS
} from '~/constants/algolia'
import { locales, type Locale } from '~/paraglide/runtime'
import {
  getAlgoliaAdminClient,
  getAlgoliaIndexPrefix,
  resolveAlgoliaIndexName,
  resolveAlgoliaReplicaCreated,
  resolveAlgoliaReplicaPopular,
  resolveAlgoliaReplicaRecent
} from '~/server/platforms/algolia.server'
import { logEnvironmentInfo } from './lib/env-guard'

type ReplicaConfig = {
  name: string
  customRanking: string[]
}

const buildReplicaConfigs = (locale: Locale): ReplicaConfig[] => {
  return [
    {
      name: resolveAlgoliaReplicaPopular(locale),
      customRanking: ALGOLIA_REPLICA_CUSTOM_RANKINGS.popular
    },
    {
      name: resolveAlgoliaReplicaRecent(locale),
      customRanking: ALGOLIA_REPLICA_CUSTOM_RANKINGS.recent
    },
    {
      name: resolveAlgoliaReplicaCreated(locale),
      customRanking: ALGOLIA_REPLICA_CUSTOM_RANKINGS.created
    }
  ]
}

const configureReplica = async (replica: ReplicaConfig) => {
  console.log(`  Configuring replica: ${replica.name}`)

  const replicaResponse = await getAlgoliaAdminClient().setSettings({
    indexName: replica.name,
    indexSettings: {
      attributesForFaceting: ALGOLIA_ATTRIBUTES_FOR_FACETING,
      customRanking: replica.customRanking
    }
  })

  await getAlgoliaAdminClient().waitForTask({
    indexName: replica.name,
    taskID: replicaResponse.taskID
  })

  console.log(`    Done`)
}

const configureLocaleIndices = async (locale: Locale) => {
  const indexName = resolveAlgoliaIndexName(locale)
  const indexSettings = ALGOLIA_PRIMARY_INDEX_SETTINGS[locale]
  const replicaConfigs = buildReplicaConfigs(locale)

  const replicas = replicaConfigs.map(({ name }) => {
    return name
  })

  console.log(`\nConfiguring primary index: ${indexName}`)
  console.log(`  Languages: ${indexSettings.queryLanguages.join(', ')}`)
  console.log(`  Replicas: ${replicas.join(', ')}`)

  const { taskID } = await getAlgoliaAdminClient().setSettings({
    indexName,
    indexSettings: { ...indexSettings, replicas }
  })

  await getAlgoliaAdminClient().waitForTask({ indexName, taskID })
  console.log(`  Primary index configured`)

  for (const replica of replicaConfigs) {
    // oxlint-disable-next-line no-await-in-loop -- Algolia applies the replicas one after the other, after their primary exists
    await configureReplica(replica)
  }
}

const setupAlgoliaIndices = async () => {
  logEnvironmentInfo()

  for (const locale of locales) {
    // oxlint-disable-next-line no-await-in-loop -- the locales run one after the other so the logs stay readable and the task queue stays small
    await configureLocaleIndices(locale)
  }

  const mode = import.meta.env.MODE

  console.log('\nAll indices configured successfully!')
  console.log('\nNext steps:')
  console.log(
    `1. Run reindex: pnpm exec vite-node --mode ${mode} scripts/reindex-memes.ts`
  )
  console.log(
    `2. Delete old index "${getAlgoliaIndexPrefix()}" and its replicas from Algolia dashboard`
  )

  process.exit(0)
}

void setupAlgoliaIndices()

import { parseArgs } from 'node:util'
import { and, not } from '@prisma/orm-postgres/orm-client'
import { AVATAR_CATALOG, AVATAR_DIRECTORY } from '~/constants/avatar'
import { db } from '~/db/client.server'
import { countRows } from '~/db/count-rows.server'
import { toLikeText } from '~/db/like-pattern.server'
import { getAvatarSlotIdForEmail, resolveAvatarPath } from '~/helpers/avatar'
import { logEnvironmentInfo } from './lib/env-guard'

const archiveProviderAvatars = async (isDryRun: boolean) => {
  const archivableUsers = db.orm.public.User.where({
    providerAvatar: null,
    isAnonymized: false
  }).where(({ image }) => {
    return and(
      image.isNotNull(),
      not(image.like(`${toLikeText(AVATAR_DIRECTORY)}/%`))
    )
  })

  if (isDryRun) {
    return countRows(archivableUsers)
  }

  return archivableUsers.updateAndCount(({ image }) => {
    return { providerAvatar: image }
  })
}

const assignMissingAvatars = async (isDryRun: boolean) => {
  const users = await db.orm.public.User.where({
    image: null,
    isAnonymized: false
  })
    .select('id', 'email')
    .all()

  const usersBySlotId = Object.groupBy(users, ({ email }) => {
    return getAvatarSlotIdForEmail(email)
  })

  const slotAssignments = AVATAR_CATALOG.map(({ id: slotId }) => {
    const userIds = (usersBySlotId[slotId] ?? []).map(({ id }) => {
      return id
    })

    return { slotId, userIds }
  }).filter(({ userIds }) => {
    return userIds.length > 0
  })

  if (!isDryRun) {
    await db.transaction(async (transaction) => {
      for (const { slotId, userIds } of slotAssignments) {
        // oxlint-disable-next-line no-await-in-loop -- writes in one transaction run one after the other
        await transaction.orm.public.User.where(({ id }) => {
          return id.in(userIds)
        }).updateAndCount({ image: resolveAvatarPath(slotId) })
      }
    })
  }

  return { assignedCount: users.length, slotAssignments }
}

const backfillProviderAvatars = async () => {
  const { values } = parseArgs({
    options: { 'dry-run': { type: 'boolean', default: false } }
  })

  const isDryRun = values['dry-run']

  logEnvironmentInfo()

  if (isDryRun) {
    console.log('Mode simulation : aucune écriture.\n')
  }

  const archivedCount = await archiveProviderAvatars(isDryRun)
  const { assignedCount, slotAssignments } =
    await assignMissingAvatars(isDryRun)

  console.log(`ProviderAvatars archivés : ${archivedCount}`)
  console.log(`AvatarSlots attribués : ${assignedCount}`)

  for (const { slotId, userIds } of slotAssignments) {
    console.log(`  ${slotId} : ${userIds.length}`)
  }

  process.exit(0)
}

void backfillProviderAvatars()

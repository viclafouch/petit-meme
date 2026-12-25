import type { Prisma } from '~/db/generated/prisma/client'
import { type MemeContentLocale, MemeStatus } from '~/db/generated/prisma/enums'

export const buildVisibleMemeWhere = (contentLocales: MemeContentLocale[]) => {
  return {
    status: MemeStatus.PUBLISHED,
    contentLocale: { in: contentLocales }
  } satisfies Prisma.MemeWhereInput
}

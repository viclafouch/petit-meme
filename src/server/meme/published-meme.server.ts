import { and } from '@prisma/orm-postgres/orm-client'
import { type MemeContentLocale, MemeStatus } from '~/db/enums'
import type { FilterFields } from '~/db/types'

export const buildVisibleMemeFilter = (contentLocales: MemeContentLocale[]) => {
  return (meme: FilterFields<'Meme'>) => {
    return and(
      meme.status.eq(MemeStatus.PUBLISHED),
      meme.contentLocale.in(contentLocales)
    )
  }
}

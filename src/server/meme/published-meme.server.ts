import { MEME_BUNNY_ID_SELECT, MEME_TRANSLATION_SELECT } from '~/constants/meme'
import { prismaClient } from '~/db/client.server'
import type { Prisma } from '~/db/generated/prisma/client'
import { type MemeContentLocale, MemeStatus } from '~/db/generated/prisma/enums'

export const buildVisibleMemeWhere = (contentLocales: MemeContentLocale[]) => {
  return {
    status: MemeStatus.PUBLISHED,
    contentLocale: { in: contentLocales }
  } satisfies Prisma.MemeWhereInput
}

export const findPublishedMeme = (memeId: string) => {
  return prismaClient.meme.findFirst({
    where: { id: memeId, status: MemeStatus.PUBLISHED },
    select: {
      title: true,
      description: true,
      contentLocale: true,
      translations: { select: MEME_TRANSLATION_SELECT },
      ...MEME_BUNNY_ID_SELECT
    }
  })
}

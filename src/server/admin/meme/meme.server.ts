import { MEME_BUNNY_ID_SELECT } from '~/constants/meme'
import { prismaClient } from '~/db/client.server'
import type { Meme } from '~/db/generated/prisma/client'
import { throwNotFound } from '~/server/http/http.server'

export const throwMemeNotFound = () => {
  return throwNotFound('Mème introuvable')
}

export const findMemeBunnyId = async (memeId: Meme['id']) => {
  const meme = await prismaClient.meme.findUnique({
    where: { id: memeId },
    select: MEME_BUNNY_ID_SELECT
  })

  if (!meme) {
    return throwMemeNotFound()
  }

  return meme.video.bunnyId
}

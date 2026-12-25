import { HTTP_STATUS } from '~/constants/http'
import { MEME_BUNNY_ID_SELECT } from '~/constants/meme'
import { prismaClient } from '~/db/client.server'
import type { Meme } from '~/db/generated/prisma/client'
import { throwNotFound, throwWithStatus } from '~/server/http/http.server'

export const throwMemeNotFound = () => {
  return throwNotFound('Mème introuvable')
}

export const throwMemeStillCached = (retryLabel: 'Rejeter' | 'Supprimer') => {
  return throwWithStatus(
    HTTP_STATUS.BAD_GATEWAY,
    new Error(
      `Le Meme est archivé, mais sa page est peut-être encore en ligne. Clique sur « ${retryLabel} » pour réessayer, sinon la synchro de la nuit la retire.`
    )
  )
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

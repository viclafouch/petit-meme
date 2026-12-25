import { HTTP_STATUS } from '~/constants/http'
import { db } from '~/db/client.server'
import type { Meme } from '~/db/types'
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
  const meme = await db.orm.public.Meme.whereUnique({ id: memeId })
    .select('id')
    .include('video')
    .first()

  if (!meme) {
    return throwMemeNotFound()
  }

  return meme.video.bunnyId
}

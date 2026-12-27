import { Client, Pool } from 'pg'
import { vi } from 'vitest'
import { BUNNY_STATUS } from '~/constants/bunny'
import { db } from '~/db/client.server'
import type { NewRow } from '~/db/types'
import { FRENCH_USER } from '~/server/user/__tests__/user.fakes'

export const storeUser = async (overrides: Partial<NewRow<'User'>> = {}) => {
  return db.orm.public.User.create({ ...FRENCH_USER, ...overrides })
}

type StoreMemeParams = Partial<
  Omit<NewRow<'Meme'>, 'id' | 'video' | 'videoId'>
> & {
  id: string
  video?: Partial<NewRow<'Video'>>
}

export const storeMeme = async ({ id, video, ...meme }: StoreMemeParams) => {
  const { id: videoId } = await db.orm.public.Video.create({
    bunnyId: `video-of-${id}`,
    duration: 9,
    bunnyStatus: BUNNY_STATUS.FINISHED,
    ...video
  })

  return db.orm.public.Meme.create({
    id,
    title: 'Titre du mème',
    videoId,
    ...meme
  })
}

export const spyOnSqlStatements = () => {
  return vi.spyOn(Client.prototype, 'query')
}

export const cutDatabase = () => {
  return vi
    .spyOn(Pool.prototype, 'connect')
    .mockRejectedValue(new Error('Connection reset'))
}

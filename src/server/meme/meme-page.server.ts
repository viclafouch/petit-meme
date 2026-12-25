import { createServerOnlyFn } from '@tanstack/react-start'
import type { MemeFullData } from '~/constants/meme'
import { db } from '~/db/client.server'
import { toMemeRecordRow, withRecord } from '~/server/meme/meme-rows.server'

export const findMemePageData = createServerOnlyFn(
  async (memeId: string): Promise<MemeFullData | null> => {
    const row = await db.orm.public.Meme.with(withRecord)
      .include('bookmarkedBy', (bookmarks) => {
        return bookmarks.count()
      })
      .where({ id: memeId })
      .first()

    if (!row) {
      return null
    }

    const { bookmarkedBy, ...meme } = row

    return { ...toMemeRecordRow(meme), bookmarkCount: bookmarkedBy }
  }
)

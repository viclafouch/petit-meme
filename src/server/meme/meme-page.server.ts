import { createServerOnlyFn } from '@tanstack/react-start'
import type { MemeFullData } from '~/constants/meme'
import { db } from '~/db/client.server'
import { prepareOnFirstRun } from '~/db/prepared-query.server'
import { toMemeRecordRow, withRecord } from '~/server/meme/meme-rows.server'

const prepareMemePage = prepareOnFirstRun(() => {
  return db.prepare({ memeId: 'pg/text@1' }, ({ memeId }) => {
    return db.orm.public.Meme.with(withRecord)
      .include('bookmarkedBy', (bookmarks) => {
        return bookmarks.count()
      })
      .where((meme) => {
        return meme.id.eq(memeId)
      })
      .prepared.first()
  })
})

export const findMemePageData = createServerOnlyFn(
  async (memeId: string): Promise<MemeFullData | null> => {
    const memePage = await prepareMemePage()
    const row = await memePage.query(db.runtime(), { memeId })

    if (!row) {
      return null
    }

    const { bookmarkedBy, ...meme } = row

    return { ...toMemeRecordRow(meme), bookmarkCount: bookmarkedBy }
  }
)

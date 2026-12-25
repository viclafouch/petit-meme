import { db } from '~/db/client.server'
import { MemeStatus } from '~/db/enums'
import type { DatabaseClient, Transaction } from '~/db/types'

export const withLatestFirst = db.orm.public.Bookmark.fragment((bookmarks) => {
  return bookmarks.orderBy([
    (bookmark) => {
      return bookmark.createdAt.desc()
    },
    (bookmark) => {
      return bookmark.id.desc()
    }
  ])
})

export const buildVisibleBookmarks = (
  database: DatabaseClient | Transaction,
  userId: string
) => {
  return database.orm.public.Bookmark.where({ userId }).where((bookmark) => {
    return bookmark.meme.some({ status: MemeStatus.PUBLISHED })
  })
}

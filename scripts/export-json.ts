import fs from 'node:fs/promises'
import { db } from '~/db/client.server'
import { logEnvironmentInfo } from './lib/env-guard'

const exportJson = async () => {
  logEnvironmentInfo()

  const [categories, videos, memes, memeCategories, userBookmarks] =
    await Promise.all([
      db.orm.public.Category.all(),
      db.orm.public.Video.all(),
      db.orm.public.Meme.all(),
      db.orm.public.MemeCategory.all(),
      db.orm.public.Bookmark.all()
    ])

  const data = {
    exportedAt: new Date().toISOString(),
    counts: {
      categories: categories.length,
      videos: videos.length,
      memes: memes.length,
      memeCategories: memeCategories.length,
      userBookmarks: userBookmarks.length
    },
    categories,
    videos,
    memes,
    memeCategories,
    userBookmarks
  }

  await fs.writeFile('./backup.json', JSON.stringify(data, null, 2))

  console.log('Backup exported to ./backup.json')
  console.log(`  Categories: ${categories.length}`)
  console.log(`  Videos: ${videos.length}`)
  console.log(`  Memes: ${memes.length}`)
  console.log(`  MemeCategories: ${memeCategories.length}`)
  console.log(`  UserBookmarks: ${userBookmarks.length}`)

  process.exit(0)
}

void exportJson()

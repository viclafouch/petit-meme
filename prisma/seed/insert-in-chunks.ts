import { processOneByOne } from '~/helpers/promise'

const INSERT_CHUNK_SIZE = 1000

export const insertInChunks = async <TRow>(
  rows: TRow[],
  insert: (chunk: TRow[]) => Promise<number>
) => {
  const chunks = Array.from(
    { length: Math.ceil(rows.length / INSERT_CHUNK_SIZE) },
    (_, index) => {
      return rows.slice(
        index * INSERT_CHUNK_SIZE,
        (index + 1) * INSERT_CHUNK_SIZE
      )
    }
  )

  await processOneByOne(chunks, insert)
}

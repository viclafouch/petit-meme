const INSERT_CHUNK_SIZE = 1000

export const insertInChunks = async <TRow>(
  rows: TRow[],
  insert: (chunk: TRow[]) => Promise<number>
) => {
  for (let start = 0; start < rows.length; start += INSERT_CHUNK_SIZE) {
    // oxlint-disable-next-line no-await-in-loop -- chunks land one after the other
    await insert(rows.slice(start, start + INSERT_CHUNK_SIZE))
  }
}

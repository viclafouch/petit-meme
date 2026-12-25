import { Client, escapeIdentifier } from 'pg'

export const truncateTables = async (databaseUrl: string) => {
  const client = new Client({ connectionString: databaseUrl })
  await client.connect()

  try {
    const { rows } = await client.query<{ tablename: string }>(
      "SELECT tablename FROM pg_tables WHERE schemaname = 'public'"
    )
    const tables = rows.map(({ tablename }) => {
      return `"public".${escapeIdentifier(tablename)}`
    })

    await client.query(
      `TRUNCATE TABLE ${tables.join(', ')} RESTART IDENTITY CASCADE`
    )
  } finally {
    await client.end()
  }
}

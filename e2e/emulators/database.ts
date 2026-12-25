import { execFile } from 'node:child_process'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import EmbeddedPostgres from 'embedded-postgres'

// oxlint-disable-next-line typescript/strict-void-return -- util.promisify picks execFile's custom promisified form, not the callback overload the rule compares against
const execFileAsync = promisify(execFile)

export const startDatabase = async (databaseUrl: string) => {
  const { hostname, port, username, password, pathname } = new URL(databaseUrl)
  const database = new EmbeddedPostgres({
    databaseDir: await mkdtemp(path.join(tmpdir(), 'petit-meme-test-db-')),
    port: Number(port),
    user: username,
    password,
    persistent: false,
    postgresFlags: ['-c', `listen_addresses=${hostname}`],
    onLog: () => {}
  })

  await database.initialise()
  await database.start()
  await database.createDatabase(pathname.slice(1))
  // oxlint-disable-next-line node/no-process-env -- the migration inherits the shell minus DIRECT_URL, which prisma.config.ts prefers and could name another database
  const { DIRECT_URL: _directUrl, ...processEnv } = process.env
  await execFileAsync(
    'pnpm',
    ['exec', 'prisma', 'db', 'migrate', '--no-advance-ref'],
    { env: { ...processEnv, DATABASE_URL: databaseUrl } }
  )

  return database
}

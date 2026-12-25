import { definePrismaConfig } from 'prisma/config'
import { defineConfig } from '@prisma/orm-postgres/config'

// oxlint-disable-next-line node/no-process-env -- the Prisma CLI runs outside the app: the migrations take the direct connection when the environment has one
const { DIRECT_URL, DATABASE_URL } = process.env
const connection = DIRECT_URL ?? DATABASE_URL

export default definePrismaConfig({
  orm: defineConfig({
    contract: './prisma/contract.prisma',
    output: './src/db/generated',
    migrations: { dir: './prisma/migrations' },
    ...(connection ? { db: { connection } } : {})
  }),
  skills: { agents: [] }
})

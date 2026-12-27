# Migrations

After a change in `contract.prisma`:

```bash
pnpm exec prisma contract emit
pnpm exec prisma migration plan --name descriptive_name
pnpm run prisma:migrate:dev
pnpm exec prisma migration ref set production db
```

1. Read the planned SQL before anything runs: a migration that looks additive can still rewrite rows.
2. Hand Victor the commands in order, with the environment each one hits and what happens to the rows that already exist.
3. Production migrates before the code that needs it ships, otherwise the new code reads a missing column. The previews and the end-to-end tests migrate their own database.

A migration from a branch that never merges stays in the preview database: reset the Neon branch `preview` to its parent, then reseed. The seed copies the Memes listed in `prisma/seed-memes.json` from production, and stops on one that left it: replace its id.

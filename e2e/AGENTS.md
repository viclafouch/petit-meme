# End-to-end tests

- The suite runs offline. Each run, local or CI, writes its own throwaway Postgres, started by Playwright on `DATABASE_URL` of `.env.e2e`, and never touches Neon.
- Every outside service the suite reaches answers from `e2e/emulators`, MSW handlers holding their state in memory for one run. A new outside call needs its emulator route, shaped and typed like the real API: the network guard fails any request that leaves the machine, and an emulator refuses, by name, a call it does not know.
- The video of the library is `e2e/emulators/bunny/fixture`, three seconds long. `generate.ts` rebuilds its files.
- Each role is one shared account, so `--repeat-each` runs with `--workers=1`.
- Two seeds: `seed.setup.ts` prepares the database and runs before everything else. `seed.spec.ts` puts the browser in the state every scenario starts from, and the Playwright agents replay it.
- Reduced motion stays on: it keeps the suite fast.
- A flaky test that blocks a PR gets fixed in that PR.

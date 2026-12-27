# End-to-end tests

- An outside service answers from `e2e/emulators`. A new outside call needs its emulator route, shaped like the real API.
- Each role is one shared account, so `--repeat-each` runs with `--workers=1`.

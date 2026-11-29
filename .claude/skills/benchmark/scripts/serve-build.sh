#!/usr/bin/env bash
set -euo pipefail

usage='usage: serve-build.sh <git-ref | .> <port>'
ref="${1:?$usage}"
port="${2:?$usage}"
root="$(git rev-parse --show-toplevel)"

if [ "$ref" = "." ]; then
  dir="$root"
else
  sha="$(git -C "$root" rev-parse --short "$ref")"
  dir="${TMPDIR:-/tmp}/petit-meme-builds/$sha"
  if [ ! -d "$dir" ]; then
    git -C "$root" worktree add --detach "$dir" "$sha" >/dev/null
  fi
  cp "$root/.env.e2e" "$dir/.env.e2e"
  (cd "$dir" && pnpm install --frozen-lockfile --prefer-offline >/dev/null)
fi

cd "$dir"
pnpm build:e2e >/dev/null
echo "serving $ref ($(git rev-parse --short HEAD)) on http://127.0.0.1:$port"
exec pnpm exec dotenv run --override -f .env.e2e -- sh -c "PORT=$port exec node .output/server/index.mjs"

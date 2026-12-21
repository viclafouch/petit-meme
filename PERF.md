# Performance of the hot endpoints

December 2026. The goal: make the hot public endpoints faster without changing what they return, scored by p95 and p99.

## What was measured

**Hot endpoints**, from 14 days of production traces in Sentry (to December 20, 2026), all public reads:

| Endpoint | Calls in 14 days | Production p50 | p95 | p99 |
| --- | --- | --- | --- | --- |
| `getMemeWithPlaybackUrl` (a Meme opened on the client) | 19,975 | 52 ms | 201 ms | 1,125 ms |
| `listMemes` (library pages after the first) | 13,240 | 36 ms | 239 ms | 1,133 ms |
| SSR of `/memes/category/*` | ~15,000 | 55 ms | 287 ms | 1,364 ms |
| `listRelatedMemes` | 5,440 | 27 ms | 105 ms | 1,006 ms |
| `getMemePlaybackUrl` | 2,035 | 30 ms | 218 ms | 1,112 ms |
| `getMeme` (SSR of a Meme page) | 675 | 190 ms | 1,214 ms | 1,382 ms |
| SSR of `/` | ~1,800 | 199 ms | 827 ms | 1,623 ms |

The administration and every write (views, exports) stay out: nothing that writes is load-tested.

**Where production's p99 goes.** A 1.2 s sample of `getMemeWithPlaybackUrl`: about 700 ms before the handler runs (a cold start loading the code), 180 ms of initialisation, a new TLS connection to Neon (195 ms), then a second one opened in parallel (70 ms) because Prisma's `include` spreads its six queries over three connections. Every query is a 10 ms round trip: the functions ran in Vercel's `cdg1` (Paris), Neon runs in `aws-eu-central-1` (Frankfurt). The pool closed idle connections after 10 s, so at this site's traffic most requests opened a new one: 60,000 `pg.connect` in 14 days, p50 70 ms.

## The bench

`pnpm perf` runs everything offline, on the production build (`pnpm build:e2e`):

- the e2e emulators for Algolia, Bunny, Stripe, Resend and Anthropic, and a throwaway Postgres 17;
- a library generated in `perf/dataset.ts` with production's shape: 560 Memes (548 Published), the 24 real Categories, 0 to 5 Categories per Meme, the same share of French, English and universal Memes, views skewed the same way. Nothing is copied from production, so the public repository holds no record and every machine replays the same bytes;
- a TCP proxy in front of Postgres that holds each packet for a fixed delay: 5 ms each way models `cdg1` → Frankfurt, 1 ms each way models `fra1` → Frankfurt (`--db-delay`);
- k6 at a fixed arrival rate. Each request draws among many paths of its endpoint (725 Memes × 2 languages, 450 library pages and their category pages), from its own visitor address, so no cache wins by repetition and the rate limit stays out of the way. "Together" runs every endpoint at production's mix, 45 requests a second for 60 s after a 10 s warm-up; "alone" runs one endpoint at 20 a second; "quiet" sends one request every 15 s, the gaps production really has.

Commands: `pnpm perf verify` (contract, then contract under load), `pnpm perf mixed <label>`, `pnpm perf load <label>` (each endpoint alone, then together), `pnpm perf quiet <label>`, `pnpm perf record` (once, see below). `--build=<dir>` measures another build; `pnpm perf:report --compare <base…> <head…>` compares runs.

### The contract lock

`perf/contract.lock.json` holds, for 4,595 paths, the status, the key headers, the cookie names and a hash of the body: every hot path in both languages, the same paths as two signed-in Users, without auth, with unknown ids, Pending and Archived Memes, and bad input. It was recorded on the code before any change, then checked again after every change, once quietly and once under load.

Two runs of the same, unchanged code must give the same lock, so the comparison ignores only what changes between such runs: signed playback tokens and their expiry, Algolia query IDs, build asset hashes, render timestamps, dates (read relative to the day the bench seeds), and the wording of a `<time>` (its `dateTime` stays compared). Calibrating it surfaced behaviour production already has:

- `listMemes` returns `highlightedTitle: undefined` on a cache miss and drops the key on a hit. The lock reads both the same.
- A page's hydration scripts race: a query the loader does not await dehydrates as pending or as done, and React streams a Suspense boundary inline or as a late segment depending on timing. The lock compares the rendered markup and the JSON-LD, with streamed segments put back where they go; the data behind the markup is locked byte for byte through the server functions that serve it.
- The order of a Meme's Categories has no `ORDER BY`: it is whatever the scan returns. In production the scan returns physical row order; in a freshly loaded table the planner sometimes picks the index, which gives another order.

On December 21 the lock was re-hashed once from the bodies recorded on the baseline, to stop comparing the `<time>` wording that moves with the day: all 4,595 recorded bodies still matched their original hashes, nothing was fetched again.

### Noise

Two runs of the same build, back to back: p99 of all endpoints together moved by 1%. An A/A test of four runs of one build showed more: per endpoint, p99 moved by up to 28 ms on category pages and 71 ms on the SSR Meme page, whose p99 rests on a handful of samples. Every decision below compares three base runs with three head runs, interleaved, and calls a change real only past the spread of the three base runs and past 5%.

## Before and after

Original code with `cdg1` latency, against the final code with `fra1` latency, three interleaved runs each, all endpoints together:

| Endpoint | p50 (ms) | p95 (ms) | p99 (ms) |
| --- | --- | --- | --- |
| `getMemeWithPlaybackUrl` | 52 → 5 | 77 → 24 (-69%) | 94 → 34 (-63%) |
| `ssrCategoryPage` | 14 → 14 | 27 → 29 (7%) | 68 → 73 (6%) |
| `listMemes` | 2 → 2 | 28 → 30 (7%) | 98 → 89 (-10%) |
| `ssrMemePage` | 98 → 38 | 231 → 174 (-25%) | 270 → 239 (-12%) |
| `listRelatedMemes` | 33 → 23 | 163 → 147 (-10%) | 216 → 186 (-14%) |
| `ssrHome` | 38 → 29 | 55 → 50 (-10%) | 67 → 66 (0%) |
| `getMemePlaybackUrl` | 41 → 16 | 75 → 55 (-27%) | 82 → 70 (-14%) |
| `getMeme` | 73 → 14 | 99 → 50 (-49%) | 113 → 64 (-44%) |
| **all together** | 45 → 11 | 123 → 84 (-32%) | 221 → 166 (-25%) |

Base: the two clean runs of the original build. Two more base runs stalled, for 0.6 s and 2.3 s, which put their p99 at 632 ms and 2,286 ms; none of the twelve runs on `fra1` did. The cause is not traced: waiting on the five-connection pool, at 10 ms a round trip and three connections per Meme, is the first candidate. Category pages and `listMemes` hold no database round trip on a warm cache, and their ±7% stays inside the noise of the A/A test.

The quiet regime, one `getMemeWithPlaybackUrl` every 15 s: p50 91 → 26 ms, p95 96 → 37 ms, p99 97 → 42 ms.

What the bench cannot show: the cold starts that make production's p99 above one second, and the TLS handshake to Neon (the bench connects without TLS). Both are measured after deployment, see [After the deployment](#after-the-deployment).

## Changes kept

| Change | Predicted | Measured |
| --- | --- | --- |
| **Functions in `fra1`**, beside Neon (`vercel.json`) | p50 −30 to −60 ms on `getMeme` | `getMeme` p50 −40 ms; all endpoints p95 −33%, p99 −21% |
| **Pool keeps idle connections 60 s** instead of 10 s (`src/db/client.server.ts`), below Neon's 5 minutes before suspending a compute | p95/p99 −70 to −200 ms in production | quiet regime p50 −71%, p99 −56%; no change under load, as expected |
| **A Meme page in one query** (`src/server/meme/meme-page.server.ts`): one round trip and one connection instead of six queries over three connections, and the bookmark count read for that Meme instead of grouped over every bookmark | `getMemeWithPlaybackUrl` p99 52 → 40 ms, `getMeme` p99 56 → 40 ms | `getMemeWithPlaybackUrl` p95 −40%, p99 −38%; `getMeme` p95 −25%, p99 −21% |

The single query returns the same object as the Prisma `include`, key for key. Its Categories come in the order the scan of `meme_category` gives them, as the include does: the scan runs on its own in a materialized CTE, so Postgres plans it exactly like the include's query, and `row_number() OVER ()` keeps its order. Category translations keep their physical order, as the include's seq scan of that small table returns them.

## Small fixes, done without a gate

Fixes that cannot change a response and cost little; the contract lock checked each one, no load comparison was asked of them.

- **One `Intl` formatter per language** for `formatCount` and `formatClockDuration`, instead of one per Meme card. The CPU profile under load ranked `formatClockDuration` first among the app's own functions: a new `Intl.DurationFormat` costs 43 µs against 10 µs for a reused one. On the bench the gain stays inside the noise (category pages p95 −7.5% within ±19%); the server and the phone's hydration both do less work.
- **Expired recommendations deleted once a day** by the `cleanup` cron, instead of by a `DELETE` after every write to the recommend cache. Reads already ignore expired entries.
- **The first trending page loads its Memes in one query** instead of two waves (Memes, then their videos and translations): two round trips instead of three on the library's default page.

## Tried and reverted

- **Measuring the cdg1 and fra1 builds with different procedures** gave a false regression: the first baseline ran each endpoint alone before running them together, which warmed the recommend and search caches. Every comparison since starts from a fresh stack with the same warm-up.

Not attempted, predicted below the noise: a bigger pool (since the single query, one request holds one connection).

## Waiting for Victor

Ranked by expected p99 gain in production.

1. **Cold starts, about 700 ms on production's p99.** Vercel sells no minimum instances: production pre-warming and bytecode caching are automatic. The lever left is a scheduled ping that keeps one instance warm without touching the database (`/health` reads no table): one call every 5 minutes is about 8,600 invocations a month, the database keeps sleeping. Two limits: Fluid compute may still start new instances under bursts, and the first call of each server function still loads its chunk. Expected: most of the p99 above one second, on the endpoints the ping's instance serves.
2. **Recommend cache misses, `listRelatedMemes` p99 160–200 ms on the bench.** A miss waits on Algolia Recommend (50 ms average, 87 ms p95 in production). Serving an expired entry while refreshing it in the background removes the wait for every expired entry, but the request that triggers the refresh gets the older list: that changes what one request returns, so it is Victor's call. Precomputing every list on a schedule removes misses entirely, for about 1,100 Recommend calls per refresh.
3. **CDN cache for public reads.** Approved in principle, not done: the server functions read the language from the `PARAGLIDE_LOCALE` cookie, and Vercel's CDN does not cache a response that varies on `Cookie`. It needs the language in the request (a change to every call site), and the playback rate limit, which guards the videos, would no longer see cached hits. Expected: library and related-Meme requests answered at the edge in about 20 ms, without a function invocation.

## API changes recommended, not made

They change responses, so they wait for a decision.

- **`getMeme` returns every Category translation**, both languages, although the page shows one. Returning the localized Category only would shrink the payload and the SSR dehydration.
- **`getMemeWithPlaybackUrl` and `getMemePlaybackUrl` overlap**: the client asks for the Meme with its link, then the playback link again to warm the video. One call could return both.
- **`listRelatedMemes` takes the title** to build Algolia's fallback query, so it can only start once the Meme has loaded. Taking the id only, and reading the title on the server, would let the page ask for both at once.
- **Library pages carry every field of a Meme** (keywords, counts, dates) for a card that shows a title, a duration and a view count. A card-sized selection would cut the payload.
- **The language in the request** instead of the cookie, which the CDN cache above needs.

## After the deployment

What only production can confirm, in Sentry, on `environment:production`:

1. `pg.connect` spans: count and p50, expected far below 60,000 in 14 days and 70 ms.
2. Database spans: p50 per query, expected about 1–2 ms instead of 10 ms.
3. `GET /_serverFn/…` transactions of `getMemeWithPlaybackUrl`, `getMeme`, `listMemes`: p95 and p99 against the table at the top.
4. A Visitor in France now reaches `fra1`: Speed Insights TTFB, expected about +8 ms, offset by every round trip saved.

## CI

- **Every pull request, and every push to `main`**: the `contract` job of the e2e workflow builds the app, checks the contract lock quietly then under load, beside the e2e shards. The `e2e` check that branch protection and Vercel wait for needs it, so a change to what a hot endpoint returns blocks the pull request and production, without lengthening the run (about the time of the slowest shard).
- **After each push to `main`**: `.github/workflows/perf.yml` builds the new commit and the one before it, then one runner loads them in turn, three times each, and fails when a p95 or p99 rises past the spread of the three runs before and past 5%, or when a request fails. GitHub emails the red run; Vercel does not wait for it, so a noisy runner never holds production. It takes about 10 minutes, outside the pull request.

A pull request that means to change a hot endpoint's response records the lock again on its head with `pnpm perf record`: the diff of `perf/contract.lock.json` then names every path whose answer changed, for review.

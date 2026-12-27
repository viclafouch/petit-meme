<!-- intent-skills:start -->
## Skill Loading

Use the repository’s installed Intent. If it is unavailable, report the missing dependency instead of downloading a replacement.
Before editing files for a substantial task:
- Run `pnpm exec intent list` from the workspace root to see available local skills.
- If a listed skill matches the task, run `pnpm exec intent load <package>#<skill>` before changing files.
- Use the loaded `SKILL.md` guidance while making the change.
- Monorepos: when working across packages, run the skill check from the workspace root and prefer the local skill for the package being changed.
- Multiple matches: prefer the most specific local skill for the package or concern you are changing; load additional skills only when the task spans multiple packages or concerns.
<!-- intent-skills:end -->

# Petit Meme

A video meme library, live with real accounts, subscriptions and invoices, and no staging: `main` deploys to production once its end-to-end tests pass. Victor, the Creator, is its only developer. The site is small, so a breaking change is cheap and the clean fix beats the compatible one.

`knowledge/` is Victor's product brain. When the task changes what a person sees, reads, pays or receives, open the pages it touches before the first edit, from [the index](knowledge/README.md).

## Product

Raw video URLs stay out of the DOM, the sitemap, the structured data and every API response. One exception: the structured data gives a verified Googlebot a signed stream.

## Cost

Before anything that runs on a schedule, holds a connection or calls a paid API on a hot path, answer out loud: does the database still sleep, and how many calls a month does it cost. Cache before paying per call.

Each route ships the least JS and CSS it can.

## Environments

- **A change a person can see is done once `verify` has passed.** The skill lists every surface the change reaches, then opens the real app for each audience, on phone and desktop. You own what it finds, accessibility and Core Web Vitals included: fix it in the same task.
- **Victor's phone is his.** Never connect to it on your own. When only a real phone can settle a check (software keyboard, viewport, touch, PWA), recommend that Victor runs `/phone`.
- **Read production freely, write it only when Victor asks.** Production migrations stay Victor's. A platform setting changes in development first, then in preview, then in production. Before a write, say which environment the command hits: database tooling aims at production by default.
- **The repository is public.** Issues, PRs and commits carry no account ID, key or threshold.
- `pnpm build` validates the production env, which lives on Vercel only. Build locally with `pnpm build:e2e`.
- **Vercel never gives a secret back**: `vercel env pull` returns it empty. The development and preview values live in `.env.development` and `.env.preview`, out of Git. Those of production live on Vercel only, except the few the seed reads from `.env.production`.
- **A preview answers `429` to a script**, `vercel curl` included. Open a share link in a real browser, then call the app from the page.

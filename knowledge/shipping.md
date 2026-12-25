# Shipping

Petit Meme has no staging environment. A change reaches production only when the automated checks pass.

## How a change reaches production

1. **The checks run.** Types, lint, unused code and unit tests, plus the end-to-end tests in a real browser, with no network.
2. **Production follows.** Vercel builds every change, but holds production on the previous version until every check is green. A red check leaves production untouched.

These checks stay short: a few minutes, not more. A check that needs longer, like the speed comparison with the version before, runs once the change is live and never holds it back.

The end-to-end tests never reach the outside. Each run brings its own empty database and a stand-in for every outside service, so two runs never get in each other's way, and a slow service never slows them down.

## Previews

Each change gets a preview on Vercel, open to the Creator only. A preview is isolated from production: it runs on its own database, with real Memes copied from production and made-up accounts and activity. It has test payments, its own search and its own video storage, and every email it sends goes to the Creator. Nothing a preview does reaches a real account, a real payment or the live library.

The Creator signs in to a preview with an email and a password. A test payment turns the account Premium, but what the payment service and the video host report afterwards never comes back to a preview: a cancellation, a renewal, or a new video's first frame.

## What the Creator hears about

- **Each sign-up and each payment**: a notification from the Stripe app.
- **Each week**: the weekly recap by email. It holds tables only, with this week's figures and the change from the week before. The rows cover accounts, views, exports, subscriptions, money and searches.
- **Regularly**: a reminder of the Meme proposals waiting for a decision.
- **Search costs**: an email when searches near the [search limit](glossary.md#the-creators-tools), another when the library leaves Algolia for its own search, and another when the search count cannot be read.
- **Unusual exports**: an email when one person takes far more Memes in a day than anyone does.
- **Speed**: an email from GitHub when a change makes Petit Meme slower.
- **Errors**: Sentry.

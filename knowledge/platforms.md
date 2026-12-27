# Platforms

Petit Meme runs on a handful of outside services. Each one has one job.

## How they get picked

- **Free tier and comfort.** At Petit Meme's size, most services cost nothing or almost nothing, and they have to be pleasant to build with.
- **Portable over locked in.** A service that only works on one host gets weighed against that lock. A plain scheduled call beats a host's own workflow engine.
- **Cost stays visible.** Hosting draws on a monthly credit, then bills. Every other service sits on a free or near free tier, where an overage bills in silence. A page refreshes itself only while it waits for a video or for AI Assist, since each refresh keeps the database awake. One stored answer replaces a call on every page view. Search results stay out of what crawlers follow, and search holds a [search limit](glossary.md#the-creators-tools).

## The services

### Vercel: hosting

Runs the site, the scheduled jobs, and the preview of each change. The site runs in the same city as its database, because a page asks it several questions and each trip counts.

It also checks, with no visible step, that an export comes from a person's browser. That check is Vercel-only, and earns its place because nothing else does it without a challenge or a script from another host: see [content rules](content-rules.md#protecting-the-files).

Its plan includes a usage credit, and it is pleasant to work with. What bothers the Creator is the lock: moving away would mean changing code. The site's framework runs on other hosts too, which keeps that door open, and it is why a Vercel-only feature has to earn its place.

### Neon: the database

Production, previews and local work each have their own copy. The automated tests use none: see [shipping](shipping.md#how-a-change-reaches-production). The database sleeps when nobody uses it, and that is what keeps it cheap: nothing should wake it for no reason. Meme pages and the trending Memes answer from a stored copy, renewed each night. Reels and each counted view still reach the database.

### Bunny: the videos

Receives each video, encodes it, stores it and serves it to every screen, and keeps the files people export. Picked for its price, and because encoding, storage, delivery and signed links sit in one place.

### Stripe: payments

Runs the checkout, the subscriptions, the invoices and the customer portal where people cancel. The login page of that portal stays on: without it, Stripe refuses the link of the payment failed email, and the email never leaves. Stripe is the truth about money: Petit Meme keeps only what it needs to open Premium, and reads the rest from Stripe.

### Algolia: search

Powers the search and the related Memes. It also counts what people export, to learn which results lead somewhere. Petit Meme ranks the trending Memes itself, from what people watched, saved, captioned and took away during the past week.

Petit Meme is on Algolia's Grow plan, which bills searches past a free monthly allowance. Browsing the library costs searches, not only typing in the search field. The billing period starts in the middle of the month. Local development and [the preview of each change](shipping.md#previews) search inside the same Algolia account as production, so their searches land on the same bill.

Algolia's budgets only send an email and never stop the spending, so the search limit lives in Petit Meme. Past it, the library answers from its own database until the next billing period. Grow Plus adds AI ranking and AI synonyms, which Petit Meme's size does not call for.

### Resend: email

Sends every email Petit Meme writes, to people and to the Creator.

### Google Gemini: AI Assist

Runs AI Assist. It is the one model that takes video and sound together, and it searches Google to confirm where a clip comes from. When Google's service is saturated, AI Assist gives up after a set time instead of hanging.

Gemini 3.8 Flash writes records as good as Gemini 4 Argon, and answers faster, where Argon sometimes never answers. Maximum video settings make the records slower and dearer, not better. A sharper prompt makes them better. Models change from month to month: the right one gives the best record at the lowest cost.

### Anthropic Claude: AI search

Turns a description in plain words into a search. Picked because it answers fast and holds a strict answer format, which a search needs.

### Sentry: errors

Collects the errors from the site and the server. Expected errors and browser noise are filtered out, so a real error stands out. Some signals stay visible on purpose: blocked scraping attempts, and Gemini timing out.

### Vercel Web Analytics: audience

Counts the visitors and the pages they open. It sets no cookie, so it needs no consent. The administration is not counted.

### GitHub: code and decisions

Holds the code, the issues and the pull requests, and runs the checks.

### X and Discord: sign-in

The two social accounts people sign up with.

### Google Search Console: visibility

Shows how Google indexes the Memes in video search.

---
name: verify
description: See a change to Petit Meme work in the real app, as a Visitor, a User and a Premium, on phone and desktop. Use once a change that a person can see or do is written, before its commit or pull request, and when asked to check, try or look at a page.
---

# Verify

The proof is what you saw: the page open in a browser, the button pressed, the screenshot read. Green tests and types are where this starts.

A change that reaches no person, such as tooling, docs or a type, ends here in one line. An email and a link preview reach one.

## 1. List the views

The most common defect here is a change that works on the tested path and is missing everywhere else. A **view** is a page, an audience and a width. From the whole diff against `origin/main`, committed or not, write the list before you open anything:

- **The path**: what the change lets a person do, from the page they start on to the end, then the way back. A dialog that opens meets one already open.
- **The audiences**: Visitor, User and Premium. Add the Creator when the administration changes. A gate for one needs a state for the others.
- **The widths**: phone (`390x844x3,mobile,touch`) and desktop (`1440x900x1`). A layout that changes also gets `1024x768x1`, where columns are tightest. A colour that changes also gets the light theme.
- **The neighbours**: one other page for each shared component, style or helper the diff touches.
- **The languages**: French and English, emails, metadata and legal pages included.
- **The emails**: a flow that changes an account state usually sends one.
- **The way in from outside**: a new public route needs its metadata, structured data and OG image.
- **The pictures of Petit Meme**: the OG images, the phones on `/app` and the home, the install dialog screenshots and the Studio demo all show the site. A page whose look changes gets every picture of it matched to production, in both languages: redrawn in code (OG images with `OG_VERSION` bumped), or recaptured with `pnpm screens` once the change is live.

Done when each changed file that reaches a person has its view, and each surface that applies has its line.

## 2. Hold the app

Playwright builds the working tree, starts the offline stack, seeds it and signs every role in. A spec that never ends keeps all of it open. Git ignores that spec.

```sh
cat > e2e/evidence.spec.ts <<'SPEC'
import { test } from '@playwright/test'

test('holds the app', async () => {
  test.setTimeout(0)
  console.log('app held')
  await new Promise(() => {})
})
SPEC
mkdir -p e2e/.logs
exec pnpm exec playwright test e2e/evidence.spec.ts --project=chromium --global-timeout=0 > e2e/.logs/hold.log 2>&1
```

Run it in the background. The app answers on the `VITE_SITE_URL` of `.env.e2e` about half a minute later. The ports are fixed, so one app is held at a time on this Mac: when the port is taken, another session is verifying, and you wait for it to finish.

Done when `e2e/.logs/hold.log` says `app held`.

## 3. Look

Open one page per audience with the `chrome-devtools` MCP, each in its own `isolatedContext`, so the three stay signed in side by side.

- **Sign in** from the page, with a `fetch` POST to `/api/auth/sign-in/email`. The roles and their password are in `e2e/constants.ts`: `free`, `premium` and `creator`, or the role made for the state you need, such as a cap already reached or a Stripe customer.
- **Quiet the banners** with the cookies and storage that `pnpm -s clean-visitor` prints. Leave one Visitor without them: a first visit is a view too.
- **English** takes an `isolatedContext` of its own: the language sticks in a cookie, and `/en/` sends a French visitor back.

In each view:

1. Do the action with real clicks and typing, to its end.
2. Take the screenshot and read it as a picky stranger: what overlaps, is cut, jumps, reads badly, or is missing for this audience?
3. Read the console and the failed requests. On a page the change reshapes, run the Lighthouse audit for accessibility, and read the layout shifts with a buffered `PerformanceObserver`, since that audit leaves performance out.

Then the phone views in Safari's engine, which renders apart from Chrome:

```sh
pnpm exec playwright screenshot --browser=webkit --device="iPhone 15" --load-storage=e2e/.auth/premium.json --wait-for-timeout=1500 <url> .artifacts/<branch>/<view>.png
```

The banners stay in these captures.

An email never opens in the held app. Render it as step 4 of `create-pull-request` shows, in both languages.

The seeded library shows one three-second video under placeholder titles: that is the test data.

Done when every view of the list has its screenshot read.

## 4. Fix, then look again

What you find is yours to fix, in the same task. The held app serves the build it started with, so stop it and hold it again after a fix. Look again at the views the fix can reach.

Done when a full pass finds nothing left to fix.

## 5. Close

Stop the background run, delete `e2e/evidence.spec.ts`, and close the pages you opened. Keep in `.artifacts/<branch>/` only the screenshots the pull request will show.

Report the views seen, the surfaces above that applied, what you fixed, the pictures still to recapture once the change is live, and what this app cannot show: a real phone's keyboard, touch and share sheet, or a real payment. For those, say what Victor should try, in order.

Done when the port is free and the report names every view.

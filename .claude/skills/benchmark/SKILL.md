---
name: benchmark
description: 'Measure whether a change makes Petit Meme slower against main, on a phone or a desktop: frame rate, missed frames, first paint, video start. Use before shipping motion, decoration, a new layout or a heavier page, or when asked to compare performance, FPS or loading between two versions.'
---

# Benchmark

A verdict is an **A/B** comparison that beats the **noise floor**: two versions served the same way, the same **clean visitor**, alternating runs, measured in the page on the device, read as medians and full distributions.

The stakes come from the product: on a phone, a Meme's video starts at once ([`knowledge/vision.md`](../../../knowledge/vision.md), [`knowledge/browsers.md`](../../../knowledge/browsers.md)). Weight is already guarded by `pnpm bundle-size` and `e2e/first-view.spec.ts`; this skill measures what weight cannot show.

## 1. Frame the scenarios and the alarm

A **scenario** is a path, an action (`idle`, `scroll`, `video`) and a device. Take:

- the page the change renders on, at rest and scrolled;
- the heaviest page it touches;
- a Meme page with `video`, every time: the video is the product.

Write the **alarm** before measuring. Defaults, on the median and beyond the noise floor:

- missed frames: +2 points;
- a new stall: a worst frame over 100 ms that A never shows;
- first or largest paint: +100 ms;
- video start: +150 ms.

Done when every scenario has its path, action, device and alarm.

## 2. Serve both versions

Two production builds on the e2e data. The dev server's React dev mode and unbundled modules drown the difference.

```sh
.claude/skills/benchmark/scripts/serve-build.sh main 3201
.claude/skills/benchmark/scripts/serve-build.sh . 3200
```

`.` builds the working tree; any git ref builds in a worktree under `$TMPDIR/petit-meme-builds`. Run each in the background with the longest timeout: the background time limit stops a server mid-series. For a phone, expose each port with the `phone` skill's step 2, one free port per version.

Done when both answer `/health` from the device's network.

## 3. Clean visitor

```sh
pnpm -s clean-visitor > /tmp/clean-visitor.json
```

The cookies and storage the e2e fixtures give every visitor: consent given, banners dismissed, reminders quiet. Pass the file as `--state`, and the bench applies it once per origin. Without it, the consent banner plays its own video on every load, beside the one being measured.

## 4. Noise floor

Run the bench as **A/A**, both sides on main, 10 runs. The spread between two identical versions is the noise floor; over Wi-Fi and Tailscale, video start alone swings by about 200 ms.

## 5. A/B

```sh
node .claude/skills/benchmark/scripts/bench.ts --driver iphone \
  --a <main origin> --label-a main --b <branch origin> --label-b branch \
  --path /app --action scroll --runs 10 --state /tmp/clean-visitor.json
```

- `iphone` and `android` drive the `phone` skill's scripts, with the phone connected through its step 1.
- `chromium` runs Playwright on the Mac; `--cpu 4` stands in for a mid-range CPU, `--viewport 1440x900` for a desktop.

The bench warms each version once, alternates the order every run, and prints the medians, the B − A delta and the full distributions. A `FAILED` run, a network drop or the offline page, is logged and left out.

Done when every scenario has 10 runs or more on both versions.

## 6. Verdict

A difference is a regression when it beats both the noise floor and its alarm, and holds on a second series. Report one table: scenario, A, B, delta, verdict.

When an alarm rings, bisect: build a variant carrying one ingredient of the change, serve it on a third port, and measure it A/B against the branch. The ingredient whose removal brings B back to A is the cause.

## 7. Clean up

Stop the servers, turn off each port with `tailscale serve --https=<port> off`, remove the build worktrees (`git worktree list`, then `git worktree remove` each one under `$TMPDIR/petit-meme-builds`), then the `phone` skill's step 4.

## How the bench measures

Every timestamp is taken in the page, on the device: polled from the Mac, a timing lands on the next poll, a grain of about 350 ms.

- **Frames**: `requestAnimationFrame` intervals at 60 Hz, Safari's cap. An interval of n × 16.7 ms misses n − 1 frames.
- **First and largest paint**: read through `PerformanceObserver`, since a cached reload fires `load` before its first paint.
- **Video start**: `performance.now() − video.currentTime`, exact whatever the polling.
- **Warm-up**: the first visit of a version is cold, so it is not counted.

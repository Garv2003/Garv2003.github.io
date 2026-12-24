---
title: "Wataru: One AI Endpoint That Keeps Working When a Provider Fails"
date: "2026-12-24"
description: "How my LLM gateway picks a provider, and what happened when I broke one on purpose: 120 local test requests, 120 answers."
tags: ["ai-infrastructure", "typescript", "cloudflare-workers", "reliability"]
---

## The problem

My side projects all call AI models, mostly through free provider keys. Those keys hit rate limits and providers
go down, and every project had to handle that itself. I wanted one endpoint that picks a working key and hides
the failure from the app.

## How it works

Wataru is an OpenAI-compatible gateway on Cloudflare Workers. An app asks for a class of model, such as `fast`,
and Wataru chooses the provider, model and key.

1. **Filter.** Drop routes that can't serve the request: missing feature, limit reached, provider switched off
   after repeated failures, or a paid route over the spending cap.
2. **Rank.** Prefer my chosen order, then free over paid, more budget left, lower latency and fewer recent errors.
3. **Reserve.** Take the budget before sending. Each key has its own Durable Object, which handles one operation at
   a time, so two requests can't both spend the last slot.
4. **Fail over.** On a rate limit, server error or dropped connection, try the next route within the same request,
   up to three attempts.

## What happens when a provider breaks

I tested this on 24 December 2026. I gave the gateway two fake providers that answer in about 200 ms, sent it healthy traffic, then broke the
preferred one and sent 40 more requests, one at a time. Each failure type started from a fresh database.

| Failure | Requests that succeeded | Sent to the broken provider | Median before | Median during |
|---|---|---|---|---|
| Server error (500) | 40 of 40 | 2 | 331 ms | 329 ms |
| Rate limit (429) | 40 of 40 | 1 | 314 ms | 255 ms |
| Dropped connection | 40 of 40 | 2 | 253 ms | 241 ms |

- **No request failed.** All 120 were answered while the preferred provider was down.
- **The gateway stopped trying it quickly.** Only 5 of the 120 requests reached the broken provider. The rest went
  straight to the healthy one, because recent errors lower a route's rank and a 429 pauses that key.
- **Failing over was cheap.** Those 5 failed attempts took 11 to 50 ms each.

The medians differ between rows because the laptop's speed varied between runs. They show that latency did not get
worse, not that failure makes it faster.

**What this does not show.** It ran on a laptop with Cloudflare's local runtime and fake providers that fail
instantly, not on real traffic. A provider that hangs is harder: an attempt can wait up to 120 seconds before it
is abandoned. Optional hedging, which starts a second request after a delay, is meant for that, and I have not
measured it.

## What the gateway adds

In the same runs, the gateway's own work took a median of 14 to 39 ms per request, on top of the provider's time.
I have not measured this on Cloudflare's network.

## Cost

I designed it to fit Cloudflare's free plan, so the limit was operations per day, not money.

- Each chat first made about 9 to 12 Durable Object calls, which capped the free plan at roughly 9,000 chats a day.
- Ranking from short-lived cached state cut that to about 3 calls. The reservation still checks the real budget, so
  old cached data can cost one refused reservation but never an over-limit request.

These counts come from my design notes, not from a bill. I have no measured savings yet.

## What I would do next

- Measure a hanging provider, with and without hedging.
- Shorten the 120-second timeout for requests that don't stream.
- Publish real latency, failover and spend numbers from the deployed gateway.

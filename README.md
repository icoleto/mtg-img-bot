<div align="center">
  <img src="public/logo.jpeg" alt="MTG Image Bot logo" width="180">
  <h1>MTG Image Bot</h1>
  <p>Magic cards, ready to share in your Discord server.</p>
  <p>
    <img src="https://img.shields.io/badge/Node.js-%3E%3D%2020.9-339933?logo=nodedotjs&logoColor=white" alt="Node.js 20.9 or later">
    <img src="https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white" alt="TypeScript 5.9">
    <img src="https://img.shields.io/badge/Discord.js-v14-5865F2?logo=discord&logoColor=white" alt="Discord.js 14">
  </p>
</div>

---

A Discord bot that detects card names written in brackets, looks up their images on [Scryfall](https://scryfall.com/), and shares them in the chat. When you include multiple cards, it combines them into a single horizontal image in the same order.

## Contents

- [Features](#features)
- [Requirements](#requirements)
- [Getting started](#getting-started)
- [Discord setup](#discord-setup)
- [Usage](#usage)
- [Configuration](#configuration)
- [Healthcheck](#healthcheck)
- [Logging](#logging)
- [Deploy on Render](#deploy-on-render)
- [Architecture](#architecture)
- [Development and testing](#development-and-testing)
- [Status](#status)
- [Limits and decisions](#limits-and-decisions)

## Features

| | |
|---|---|
| 🃏 **Find cards** | Resolves names using Scryfall's fuzzy search. |
| 🖼️ **Share images** | Sends one card as an attachment or combines several into a horizontal PNG. |
| 🔗 **Scryfall links** | Linked card names, plus a linked "All cards" search for several cards. |
| ↔️ **Preserve order** | Keeps the first appearance of each printing in order. |
| ♻️ **Skip duplicates** | Sends each printing once, even when fuzzy text differs. |
| 🧠 **Cache results** | Stores cards and images in memory to reduce repeated requests. |
| 🛡️ **Manage limits** | Respects Scryfall's request rate and limits attachment sizes. |

## Requirements

- Node.js **20.9.0 or later** and npm.
- A Discord application with a bot and its token.
- Network access to `api.scryfall.com` and `cards.scryfall.io`.

No database, Docker, or other services are needed.

## Getting started

```bash
npm install
cp .env.example .env
```

Add the bot token to `.env`:

```dotenv
DISCORD_TOKEN=your_token
```

Then build, run the tests, and start the bot:

```bash
npm run build
npm test
npm start
```

`npm start` loads a `.env` file automatically **if it exists**. If it does not exist, the process still starts using only injected environment variables, so the same command works in production. `npm run start:local` is kept as an alias with the same behavior.

Values already present in the environment always win over `.env`, so a host can override any local value. The `.env` file is excluded from Git; never share or publish your token.

## Discord setup

1. Create an application in the [Discord Developer Portal](https://discord.com/developers/applications).
2. In the **Bot** tab, copy the token to `DISCORD_TOKEN` in `.env`.
3. Under **Bot → Privileged Gateway Intents**, enable **Message Content Intent**. Without this intent, Discord does not deliver message content.
4. Invite the bot with the `bot` scope and these minimum permissions:
   - View Channel
   - Read Message History
   - Send Messages
   - Attach Files

Invitation URL (replace `YOUR_APPLICATION_ID` with your application's ID):

```text
https://discord.com/oauth2/authorize?client_id=YOUR_APPLICATION_ID&scope=bot&permissions=101376
```

`101376` is the sum of the four permissions listed above. Bots with more than 10,000 users need Discord's approval to use privileged intents; this does not affect use in a private server.

## Usage

Write a card name in brackets:

```text
I think [lightning bolt] is one of the best red cards.
```

You can also request several at once:

```text
My combo would be [black lotus] + [ancestral recall] + [time walk].
```

**Behavior**

- One card: sends its image, then a short message with just the card name linked to its Scryfall page.
- Multiple cards: creates a horizontal PNG, ordered from left to right as in the message, then a compact linked list below it.
- Repeated references: each printing is sent once, keeping the position of its first appearance. Different printings of the same card are kept.
- Names not found: reports them once without discarding valid images.
- Messages without references, or messages from bots or webhooks: does not respond.

Links are sent **after the image** so the chat stays readable, with link previews suppressed so they do not flood the chat. One card shows only its linked name:

```text
[Black Lotus](https://scryfall.com/card/vma/4/black-lotus)
```

Several cards show a linked `All cards` header pointing to a Scryfall search with every printing, followed by one linked name per card:

```text
[All cards](https://scryfall.com/search?q=s:vma+cn:4+or+s:vma+cn:1+or+s:vma+cn:2&order=color&unique=prints):
- [Black Lotus](https://scryfall.com/card/vma/4/black-lotus)
- [Ancestral Recall](https://scryfall.com/card/vma/1/ancestral-recall)
- [Time Walk](https://scryfall.com/card/vma/2/time-walk)
```

The search uses `s:<set> cn:<number>` clauses joined by `or`, with `order=color&unique=prints`. Duplicates are detected by Scryfall card id, falling back to set and collector number, so `[daze] [daze]` and two different fuzzy names resolving to the same printing produce a single image and a single link. If a card has no set or collector number, its exact name is searched instead. No link is added when nothing could be resolved.

## Configuration

Any option can be provided as an environment variable. In local development they usually come from an optional `.env` file; in deployment they are injected by the platform:

| Variable | Default | Description |
|---|---:|---|
| `DISCORD_TOKEN` | — | **Required.** Bot token. |
| `HOST` | `0.0.0.0` | Interface for the HTTP server. Use `0.0.0.0` so external hosts can reach it. |
| `PORT` | `3000` | Port for the HTTP healthcheck. Usually injected by the hosting platform. |
| `SCRYFALL_USER_AGENT` | `MTGImgBot/1.0` | Identifier sent to Scryfall. |
| `CARD_IMAGE_SIZE` | `small` | `small` or `normal`; `normal` offers higher resolution. |
| `MAX_CARDS_PER_MESSAGE` | `10` | Maximum number of references processed per message. |
| `CACHE_TTL_MS` | `86400000` | Cache lifetime (24 hours). |
| `CACHE_MAX_ENTRIES` | `500` | Maximum number of entries per in-memory cache. |
| `COMPOSITE_GAP_PX` | `8` | Space between cards in the composite image. |
| `MAX_ATTACHMENT_BYTES` | `18874368` | Attachment limit: 18 MiB, below Discord's limit. |
| `LOG_LEVEL` | `info` | Minimum level to emit: `debug`, `info`, `warn`, or `error`. |

The cache is kept in memory only and is cleared on restart.

## Healthcheck

The process starts an HTTP server built with Node's `node:http` module. It listens on `HOST` (default `0.0.0.0`) and `PORT` (default `3000`, usually injected by the host).

```bash
curl http://localhost:3000/health
# {"status":"ok"}
```

- `GET /health` → `200` with `{"status":"ok"}` and `Cache-Control: no-store`.
- `HEAD /health` → `200` with the same headers and no body, for probes that use `HEAD`.
- `/health/`, with a trailing slash, is treated as `/health`.
- Any other route, and `POST /health`, → `404` with `{"error":"not_found"}`.

This is a **liveness** check: it confirms the process is running, not that Discord is connected. Use it as the health check path on your host, or ping it from an external uptime service to keep a free instance awake.

## Logging

`LOG_LEVEL` filters messages (`debug` < `info` < `warn` < `error`). Every line includes an ISO timestamp and its level. Real output looks like this:

```text
2026-11-27T21:11:09.588Z [INFO] [http] GET /health 200 2ms
2026-11-27T21:11:09.595Z [INFO] [http] GET /nope 404 0ms
2026-11-27T21:11:09.600Z [INFO] [discord] mensaje recibido author=123 canal=456 guild=789 refs=3 procesadas=3
2026-11-27T21:11:09.800Z [INFO] [image] adjunto cards.png 454x204 193456 bytes
```

- HTTP: method, path, status and duration. Query strings are stripped from the logged path.
- Discord: author, channel, guild and number of references. Full message content is never logged.
- With `LOG_LEVEL=debug`, the extracted card names are added; still not the whole message.
- Images: filename, bytes and dimensions (when readable) are logged just before each attachment is sent.
- The Discord token is redacted from every log line, including error stacks.

## Deploy on Render

| Setting | Value |
|---|---|
| Build Command | `npm ci && npm run build` |
| Start Command | `npm start` |
| Health Check Path | `/health` |

Set these environment variables in the Render dashboard (no `.env` file is needed there):

- `DISCORD_TOKEN`: your real bot token, marked as a secret.
- `PORT`: Render injects it for web services; do not hardcode it. If it is missing, the bot falls back to `10000` on Render (`3000` locally).
- `LOG_LEVEL=info` (optional).

Render also injects `RENDER=true`. The bot uses it to force `0.0.0.0` as the bind host, so you do **not** need to define `HOST` in the dashboard. The startup log shows the effective bind target:

```text
[http] entorno render=true PORT=10000 HOST=(sin definir) -> bind 0.0.0.0:10000
[http] escuchando en http://0.0.0.0:10000/health
```

`npm start` runs plain `node dist/src/index.js`. It picks up a `.env` file only if one is present; otherwise it relies entirely on injected variables. Never commit `.env`; Render passes secrets through `process.env`.

**Troubleshooting**

- `Cannot find module dist/src/index.js` → the Build Command is missing or failed; it must be `npm ci && npm run build`.
- `Falta DISCORD_TOKEN` or `TokenInvalid` → add or fix the `DISCORD_TOKEN` secret.
- `EADDRNOTAVAIL` → an invalid `HOST` was set; remove it. On Render it is forced to `0.0.0.0`.
- Health check fails → confirm the log contains `GET /health 200` (or `HEAD /health 200`) and that Health Check Path is exactly `/health`. A request to `/health/` is accepted too, but Render's own checks use `GET /health`.

Note: a free plan may still suspend the service for inactivity. Render's health check alone may not keep it warm; configure an external ping to `/health` if you need that.

## Architecture

```text
src/
├── index.ts       Startup, HTTP server, shutdown, global error handling
├── env.ts         Optional .env loader without overriding injected variables
├── config.ts      Environment variable reading and validation
├── log.ts         Level filtering and secret redaction
├── http.ts        /health server and request logging
├── types.ts       Shared types
├── extractRefs.ts Extraction and normalization of [name] references
├── scryfall.ts    Scryfall client, cache, throttling, and errors
├── images.ts      Image selection, download, and cache
├── compose.ts     Horizontal composition with Sharp
├── links.ts       Scryfall card and search links
└── discord.ts     Discord events, image size logging, and responses
```

Images are kept as `Buffer` objects until the attachment is created; no temporary files are generated.

## Development and testing

```bash
npm run build       # Compile src/ and test/ into dist/
npm test            # Build and run tests with node --test
npm start           # Start the bot (optional .env, injected vars win)
npm run start:local # Alias of npm start
```

Tests mock `fetch`, so they do not need an Internet connection or a Discord token.

## Status

- [x] Analysis and planning
- [x] Minimal bot and reference extraction
- [x] Scryfall integration
- [x] Image composition and delivery
- [x] Finishing touches and documentation
- [x] Request logging, generated image size reporting, and HTTP healthcheck

Automated checks and integration checks without Discord are complete. Final testing in a server is still pending token and permission configuration.

## Limits and decisions

- Scryfall recommends a maximum of 2 requests to `/cards/named` per second. The client waits 500 ms between calls and deduplicates identical queries.
- `429` responses are reported to the user; they are not retried aggressively.
- Double-faced cards show the front face; there is no syntax for requesting the back face.
- A card without an image is treated as unresolved.
- Fuzzy search may resolve a different printing than expected. The cache keeps the result for the lifetime of the process.
- Images are composed without cropping, stretching, or adding watermarks, in accordance with Scryfall's policy.

### Manual Discord checklist

- [ ] The bot connects and appears online.
- [ ] `GET http://localhost:3000/health` returns `200 {"status":"ok"}`.
- [ ] `[lightning bolt]` responds with an image.
- [ ] `[black lotus] + [ancestral recall] + [time walk]` responds with a horizontal PNG in that order.
- [ ] `[lightning bolt] [lightning bolt] [lightning bolt]` preserves all three copies.
- [ ] `[fakecard xyz] + [lightning bolt]` reports the missing name and sends the valid image.
- [ ] A message without brackets produces no response.
- [ ] Messages from the bot itself and other bots are ignored.

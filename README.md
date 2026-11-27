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
- [Architecture](#architecture)
- [Development and testing](#development-and-testing)
- [Status](#status)
- [Limits and decisions](#limits-and-decisions)

## Features

| | |
|---|---|
| 🃏 **Find cards** | Resolves names using Scryfall's fuzzy search. |
| 🖼️ **Share images** | Sends one card as an attachment or combines several into a horizontal PNG. |
| ↔️ **Preserve order** | Keeps the original order and repeated references. |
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

`npm start` loads `.env` using `node --env-file`, available since Node.js 20.6. The `.env` file is excluded from Git; never share or publish your token.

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

- One card: sends its image as an attachment.
- Multiple cards: creates a horizontal PNG, ordered from left to right as in the message.
- Repeated references: preserves every occurrence.
- Names not found: reports them without discarding valid images.
- Messages without references, or messages from bots or webhooks: does not respond.

## Configuration

All options are defined in `.env`:

| Variable | Default | Description |
|---|---:|---|
| `DISCORD_TOKEN` | — | **Required.** Bot token. |
| `SCRYFALL_USER_AGENT` | `MTGImgBot/1.0` | Identifier sent to Scryfall. |
| `CARD_IMAGE_SIZE` | `small` | `small` or `normal`; `normal` offers higher resolution. |
| `MAX_CARDS_PER_MESSAGE` | `10` | Maximum number of references processed per message. |
| `CACHE_TTL_MS` | `86400000` | Cache lifetime (24 hours). |
| `CACHE_MAX_ENTRIES` | `500` | Maximum number of entries per in-memory cache. |
| `COMPOSITE_GAP_PX` | `8` | Space between cards in the composite image. |
| `MAX_ATTACHMENT_BYTES` | `18874368` | Attachment limit: 18 MiB, below Discord's limit. |
| `LOG_LEVEL` | `info` | Reserved for future logging configuration. |

The cache is kept in memory only and is cleared on restart.

## Architecture

```text
src/
├── index.ts       Startup, login, and global handling of unhandled errors
├── config.ts      Environment variable reading and validation
├── types.ts       Shared types
├── extractRefs.ts Extraction and normalization of [name] references
├── scryfall.ts    Scryfall client, cache, throttling, and errors
├── images.ts      Image selection, download, and cache
├── compose.ts     Horizontal composition with Sharp
└── discord.ts     Discord events and response construction
```

Images are kept as `Buffer` objects until the attachment is created; no temporary files are generated.

## Development and testing

```bash
npm run build   # Compile src/ and test/ into dist/
npm test        # Build and run tests with node --test
npm start       # Start the bot using .env
```

Tests mock `fetch`, so they do not need an Internet connection or a Discord token.

## Status

- [x] Analysis and planning
- [x] Minimal bot and reference extraction
- [x] Scryfall integration
- [x] Image composition and delivery
- [x] Finishing touches and documentation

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
- [ ] `[lightning bolt]` responds with an image.
- [ ] `[black lotus] + [ancestral recall] + [time walk]` responds with a horizontal PNG in that order.
- [ ] `[lightning bolt] [lightning bolt] [lightning bolt]` preserves all three copies.
- [ ] `[fakecard xyz] + [lightning bolt]` reports the missing name and sends the valid image.
- [ ] A message without brackets produces no response.
- [ ] Messages from the bot itself and other bots are ignored.

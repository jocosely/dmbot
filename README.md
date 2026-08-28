# dmbot — free Discord DM bot, hosted on GitHub Actions

Slash-command Discord bot (`/ask` for free zero-key LLM chat, `/image` for free
image generation). Everything runs on **free, cardless infrastructure** — no
Render card, no VPS, no PC of yours.

## Architecture

```
Discord (/ask)
   └─> Cloudflare Worker "doorbell"   (free, verifies Discord signature)
          ├─ replies "thinking…"        (defers, type 5)
          └─ fires repository_dispatch ──> GitHub Actions workflow (free)
                                              └─ node script calls free LLM gateways
                                                  └─ PATCHes the answer back to Discord
```

`/image` never touches the runner — the doorbell replies instantly with the
image embed URL.

## What's in here

- `worker/index.js` — the Cloudflare Worker doorbell (Ed25519 signature check,
  PING, deferred `/ask`, instant `/image`, dispatch → GitHub)
- `worker/wrangler.toml` — worker config
- `.github/workflows/ask.yml` — GitHub Actions job that does the LLM work
- `scripts/run-ask.mjs` — LLM failover chain + reply (runs on the runner)
- `scripts/register.mjs` — one-shot slash command registration
- `index.js` — the old gateway version (Render blueprint path, kept for reference)
- `render.yaml` — the abandoned Render Blueprint (Render now requires a card)

## Setup

**1. Discord (developer portal)**
- Grab **Application ID** and **Public Key** from General Information.
- Register commands once:
  ```
  DISCORD_TOKEN=<bot token> DISCORD_APPLICATION_ID=<app id> node scripts/register.mjs
  ```

**2. Cloudflare (no card)**
- `npm i` then `npx wrangler login` (opens browser, email-only signup)
- `npx wrangler secret put GITHUB_TOKEN` — a GitHub PAT with `repo` scope that
  can fire `repository_dispatch` (classic token from the repo owner is fine)
- `npx wrangler secret put DISCORD_PUBLIC_KEY` — the public key (not secret,
  but store it as a secret anyway)
- Deploy: `npx wrangler deploy` from the `worker/` directory.

**3. Wire Discord → Worker**
- In the developer portal → General Information → set **Interactions Endpoint
  URL** to your deployed worker URL (e.g. `https://dmbot-doorbell.<you>.workers.dev`)
- Discord pings it; if the signature check passes, it saves.

**4. Enjoy**
- `/ask <message>` → “thinking…” → answer in ~5–30s (GitHub spin-up + LLM)
- `/image <prompt>` → instant embed

## Notes & limits

- Replies can take up to ~15 min before Discord drops the interaction token.
  The workflow is capped at 12 min.
- GitHub Actions free: 2,000 min/month (~2,000+ asks on a 30s average).
- The doorbell needs `GITHUB_TOKEN` (plain PAT, `repo` scope) — set via
  `wrangler secret put` so it's never in the repo.
- `index.js` / `render.yaml` are the card-needing Render path from an earlier
  design; they're safe to delete if you never want them.
- Never commit `DISCORD_TOKEN` or the GitHub PAT.
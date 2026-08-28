# dmbot — free Discord DM bot on Render

Slash-command Discord bot (`/ask` for free zero-key LLM chat, `/image` for free
image generation) that lives on **Render's free tier** + an **UptimeRobot**
heartbeat so it stays 24/7. No hosting costs, no credit card, no server of yours.

## Deploy on Render (5 min)

1. **Push this repo** to your GitHub (already done if you cloned it from one).
2. Go to https://render.com → **New → Blueprint** → pick this repo. The
   `render.yaml` auto-configures the web service, free plan, and keyless LLM env
   vars. *(Or: New → Web Service → connect repo → runtime Node → start command
   `npm start`.)*
3. Render builds and boots it. You'll see `dummy HTTP server up` and
   `Logged in as ...` in the logs once Discord accepts the token.
4. **Add `DISCORD_TOKEN`** under the service's **Environment → Env Vars**:
   paste your current bot token from
   https://discord.com/developers/applications → your app → Bot. Save, and
   Render redeploys automatically.
5. Add **`SLASH`** = `true` if `/ask` and `/image` don't appear (commands are
   registered on first boot).

> Free instances recycle occasionally. `discord.js` reconnects on its own —
> nothing to do.

## Keep it awake 24/7 (UptimeRobot)

Free Render instances idle-sleep. A heartbeat stops that.

1. Go to https://uptimerobot.com → **New monitor**.
2. Type **HTTP(s)**, every **5 minutes**, URL = your Render service URL
   (e.g. `https://dmbot.onrender.com`).
3. Save. It pings every 5 min → the instance is never "inactive" → never spins
   down.

## Chat & image on the free zero-key gateway

The `/ask` command fails over through, in order:

1. Kilo Gateway `kilo-auto/small` (zero-key, ~200 req/hr/IP)
2. Pollinations `text.pollinations.ai` (`openai`, unlimited anonymous)
3. OVH anonymous `Qwen3-Coder-30B-A3B-Instruct` (last resort)

Set a real key to leave zero-key mode (see `.env.example`).

## Files

- `index.js` — bot + dummy HTTP port so Render/UptimeRobot can see it's alive
- `render.yaml` — Render Blueprint (web service, free plan, env vars)
- `.env.example` — what your Render Env Vars should contain
- `package.json` — discord.js + dotenv

## Notes

- Bot is **DM-only** by design (`/ask`, `/image`). Slash commands also work in
  group DMs and via user-install.
- No database. Stateless. Nothing to back up.
- Token lives only in Render's env vars — never commit it.
# WISHBOT-MD
https://cdn.crysnova.qzz.io/files/1798147203297-14238d5d-4255-4dd3-b49c-37e3d33ffa08.jpeg
Official deployment repo for **WISHBOT**, a WhatsApp bot with AI chat, media
downloads (songs and video), group management, stickers, games and more.

This repo is a small loader. When it starts, it downloads the current WISHBOT
source, installs what it needs on first run, and starts the bot with your
settings. That means you always run the latest WISHBOT after a restart — no
need to fork or re-deploy for updates.

## Step 1: Get your SESSION_ID

Pair your WhatsApp number on the official pairing site:

**https://wish-545c1be248ca.herokuapp.com/**

Choose QR code or pairing code, link your number, and your SESSION_ID will be
sent to your own WhatsApp and shown once on the site. Copy the whole value.
It is plain Base64 with no prefix — paste it exactly as shown, with no
quotes and no spaces.

> Never share your SESSION_ID with anyone. It is the key to your WhatsApp
> account. The owner will never ask you for it.

## Step 2: Deploy

### Heroku

[![Deploy to Heroku](https://www.herokucdn.com/deploy/button.svg)](https://www.heroku.com/deploy?template=https://github.com/abongothomas89-netizen/WISHBOT-MD)

The button reads this repo's `app.json`. Paste your SESSION_ID when Heroku
asks, set OWNER_NUMBER to your number, and deploy. First start takes a few
minutes while the bot source and dependencies are downloaded.

### Render

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/abongothomas89-netizen/WISHBOT-MD)

Render reads `render.yaml` in this repo. Fill in SESSION_ID when asked.
Note: free Render services sleep when idle and restart with a clean disk, so
the first start after sleep re-downloads the bot source.

### Railway, Fly.io, SadeNet and panels

Create a new app/service from this repository
(`abongothomas89-netizen/WISHBOT-MD`), root directory = repo root, then:

- Install command: `npm install`
- Start command: `npm start`
- Node version: 22
- Environment variables: see the table below

The host must allow outbound internet access (to download the bot source from
GitHub) and have the `tar` command available, which is standard on
Heroku, Render, Railway, Fly.io and most panels.

## Environment variables

| Variable | Required | Description |
| --- | --- | --- |
| `SESSION_ID` | Yes | Whole plain-Base64 session value from the pairing site, no prefix, no quotes, no spaces |
| `OWNER_NUMBER` | Yes | Your WhatsApp number with country code, no `+` (owner: `254136114450`) |
| `BOT_NAME` | No | Display name, defaults to `WISHBOT` |
| `BOT_PREFIX` | No | Command prefix, defaults to `.` |
| `BOT_MODE` | No | `public`, `private`, `group`, `solo`, `sudo`, `super`, `buttons` or `channel` |
| `BOT_TIMEZONE` | No | Example `Africa/Nairobi` |
| `DATABASE_URL` | No | PostgreSQL connection string for persistent storage; blank uses SQLite |
| `OWNER_FEATURE_SECRET` | No | Shared secret required for owner-managed feature updates between registered bots |
| `WISHBOT_FORCE_UPDATE` | No | Set to `true` to re-download the bot source on every start |
| `WISHBOT_BRANCH` | No | Source branch to load, defaults to `main` |

## How the loader works

1. **Fork guard.** If the deployment exposes a repository identity (git
   remote, `GITHUB_REPOSITORY`, or Render's repo slug) and it is not
   `abongothomas89-netizen/WISHBOT-MD`, the loader stops with a message
   pointing to the official repo. Honest limitation: some hosts, such as
   Heroku template deploys, expose no repository identity at runtime, so a
   fork deployed that way cannot be distinguished — the guard catches
   git-based and Render-style deploys that do expose identity.
2. **Download.** The current bot source is fetched as a tarball from the
   public WISHBOT source repo on GitHub and extracted into
   `.wishbot-runtime/`. A cache younger than 6 hours is reused; if a
   download fails, the cached copy is used so the bot still starts.
3. **Install and start.** Dependencies are installed on first run if they are
   not already present, local runtime overlays are applied, then the bot starts
   with your environment variables. The overlays include the owner-DM feature
   manager and automatic view-once forwarding command.

Set the same strong `OWNER_FEATURE_SECRET` on every bot before registering
those bots with `.owneradd`. Keep the value private; it authorizes feature
updates and restart requests between registered bot instances.

## Updating

Restart the app. If the cached source is older than 6 hours it is refreshed
automatically; set `WISHBOT_FORCE_UPDATE=true` and restart to force an
immediate update.

## Support

- Pairing site: https://wish-545c1be248ca.herokuapp.com/
- Owner: +254136114450

## Warning

WISHBOT is an unofficial WhatsApp bot. Use a number you can afford to lose,
do not spam, and never share your SESSION_ID. Deploying modified or forked
copies is not supported.

# Training Log

A personal gym training log that installs on your phone as an app (PWA). It has the full training plan built in: 4 sessions plus a home shoulder routine, with sets, reps and cues for every exercise.

- **Log:** enter kg and reps for each set and tick sets off. Each exercise shows what you did last time, and tells you to add weight once you've hit the top of the rep range on every set.
- **Rest timer:** starts when you tick a set (2:30 for big lifts, 1:15 for smaller ones) and beeps when the rest is over.
- **Effort rule:** shows the week number and the rule for that week (weeks 1–3: stop with 2–3 reps left; weeks 4–8: stop with 1–2 left).
- **Shoulder check:** rate the left-shoulder burn from 0 to 10 on upper days and see the trend over time.
- **Photos and videos:** attach your own to any exercise, for example a clip of your form.
- **History and Progress:** past sessions, a chart of the best set for each lift, and a bodyweight and waist log.
- **Works offline at the gym:** changes sync to your server when you're back online, so your phone and laptop stay in step.

## How it works

```
client/   React + Vite + TypeScript PWA
          IndexedDB (Dexie) stores everything on the device first; a service worker caches the app
server/   Fastify + SQLite (built into Node, nothing to compile)
          /api/sync    last-write-wins document sync with a cursor
          /api/media   photo/video upload and streaming (with range requests, which iOS needs for video)
          /api/login   one password, httpOnly session cookie, rate-limited
```

Every change is saved locally with a timestamp and flagged as not yet synced. The sync loop pushes those changes and pulls everything newer than the last cursor. It runs at startup, every 60 s, when the app comes back to the foreground, when the connection returns, and shortly after each edit. If two devices edit the same thing, the newest edit wins. Photos and videos are uploaded in the background. Photos stay cached on the device; videos stream from the server.

The training plan is in `client/src/lib/plan.ts`. Edit that file to change exercises, sets or days.

## Run locally

```bash
npm install
```

```bash
cp .env.example .env
```

Then edit `.env`: set `APP_PASSWORD`, and set `COOKIE_SECURE=false` for local http.

```bash
npm run dev
```

The app runs at http://localhost:5173, and Vite proxies `/api` to the server on port 3000.

Other commands: `npm test` runs the server tests, `npm run typecheck` checks types, and `npm run build` creates a production build.

## Deploy (any VPS with Docker)

The app must be served over **HTTPS** to install on an iPhone. Caddy takes care of that automatically.

1. Point a domain or subdomain (for example `training.yourdomain.com`) at the server's IP.
2. On the server:
   ```bash
   git clone <your repo> training-log && cd training-log
   ```
   ```bash
   cp .env.example .env
   ```
   Edit `.env` and set a long `APP_PASSWORD`. Keep `COOKIE_SECURE=true`.
3. Put your domain in `Caddyfile` in place of `training.example.com`.
4. The container runs as uid 1000, so create the data folder with that owner:
   ```bash
   mkdir -p data && sudo chown 1000:1000 data
   ```
5. Start everything:
   ```bash
   docker compose up -d --build
   ```

To update after pulling new code:

```bash
git pull && docker compose up -d --build
```

### Without Docker

Install Node 22.13 or newer (24 recommended) and run `npm ci && npm run build`. Then start `node server/dist/index.js` with the variables from `.env`, using systemd or pm2, behind any reverse proxy that handles HTTPS. Set the proxy's upload limit to at least 310 MB.

### Backups

All data is in `data/`: `app.db` plus the `media/` folder. Copy that folder somewhere safe, for example with a nightly `rsync` or `restic`. The app's Settings page can also download a JSON backup of your logs (photos and videos not included).

## Install on iPhone

Open your domain in **Safari**, then tap **Share → Add to Home Screen**. The app opens full-screen, works offline, and keeps its data. iOS doesn't clear storage for apps installed to the home screen.

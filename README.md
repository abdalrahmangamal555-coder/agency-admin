# Agency Admin

Internal agency dashboard. Runs entirely on **Cloudflare**: a single Worker serves the React app (static assets) and the Hono API at `/api/*`, backed by D1 (database), R2 (files) and KV (cache).

## Stack
- Frontend: React + Vite + TypeScript + Tailwind CSS v4 (custom "liquid glass" design tokens in `src/styles.css`)
- Backend: Hono on Cloudflare Workers (`worker/`)
- Database: Cloudflare D1, SQL migrations in `migrations/`
- Storage: R2 (`FILES`), KV (`CACHE`)

## Run locally
```bash
npm install
npm run db:migrate:local
npm run dev
```
Open http://localhost:5173. Local D1/R2/KV are emulated automatically (stored in `.wrangler/`).

## Deploy to Cloudflare (first time)
```bash
npx wrangler login
npx wrangler d1 create agency-admin        # copy database_id into wrangler.jsonc
npx wrangler kv namespace create CACHE      # copy id into wrangler.jsonc
npx wrangler r2 bucket create agency-admin-files
npm run db:migrate:remote
npm run deploy
```
Subsequent deploys: `npm run db:migrate:remote && npm run deploy`.

## Project layout
```
migrations/        D1 schema (SQL)
worker/            API (Hono) — /api/*
src/components/    Layout, Sidebar, TopBar, GlassCard, Background
src/pages/         Tab pages
src/lib/           nav config, theme, helpers
```

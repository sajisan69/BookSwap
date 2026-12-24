# BookSwap

A community library: upload books to earn points, spend points to download books others share.

Plain HTML/CSS/JavaScript — no build step. Works in two modes:

| Mode | When | Data |
|------|------|------|
| **Demo** | `config.js` has no Supabase keys | Saved in your browser only (localStorage). Demo login: `admin@test.com` / `123` |
| **Live** | `config.js` has Supabase keys | Shared database + real accounts via [Supabase](https://supabase.com) |

## Run locally

Open the folder in VS Code and click **Go Live** (Live Server extension), or run any static server, e.g. `npx serve .`

## Connect the real backend (Supabase)

1. Create a free project at [supabase.com](https://supabase.com).
2. In the dashboard open **SQL Editor → New query**, paste all of [`supabase/schema.sql`](supabase/schema.sql) and click **Run**. This creates the tables, security rules and the starter books.
3. Open **Project Settings → API** and copy the **Project URL** and the **anon public** key into [`config.js`](config.js).
4. Open **Authentication → URL Configuration** and set **Site URL** to your Vercel URL (e.g. `https://bookswap.vercel.app`) so confirmation emails link back to your site.
5. Optional: under **Authentication → Providers → Email** you can turn off "Confirm email" while testing.

**Cover image uploads:** `schema.sql` also creates a public `covers` storage bucket. If your database was set up before cover uploads existed, run [`supabase/migrations/002_cover_uploads.sql`](supabase/migrations/002_cover_uploads.sql) once in the SQL Editor.

The anon key is meant to be public. Security comes from Row Level Security in the database: users can only read their own data, download links are only revealed after paying points, and points can only change through server-side functions.

## Deploy to Vercel

1. Push this repo to GitHub.
2. Go to [vercel.com/new](https://vercel.com/new), import the GitHub repo.
3. Framework preset: **Other**. Leave build command and output directory empty. Click **Deploy**.

Every push to `main` redeploys automatically.

## Project structure

```
index.html          page markup
style.css           styles (light/dark, responsive)
config.js           Supabase keys (empty = demo mode)
api.js              data layer: Supabase or localStorage
seed.js             starter catalogue for demo mode
script.js           UI logic
supabase/schema.sql database schema, security rules, seed data
images/             book covers
```

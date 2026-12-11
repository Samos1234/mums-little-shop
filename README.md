# Mum's Little Shop

*Your personal selling helper.*

A private financial tracker for an eBay second-hand reselling side hustle:
automatic sales/fee/postage import, profit calculation, dispatch reminders,
and a daily morning summary email. Built so the only regular manual task is
entering each sold item's purchase cost.

## Local development

The database is a Neon Postgres project linked to this repo (see
`.neon`/`neon.ts`); local dev runs against its own `dev` branch so it never
touches real data. Already set up, with demo orders seeded:

```bash
npm install
npm run dev
```

Then open `http://localhost:3000` and log in (`demo@example.com` /
`demo12345`). No real eBay/Gmail/Resend account is touched yet — only the
database is real so far. See [SETUP.md](SETUP.md#0-what-you-already-have) if
the `dev` branch has expired and needs recreating.

## Deploying for real

See [SETUP.md](SETUP.md) for creating the real eBay Developer app, Google
Cloud OAuth app (for reading Australia Post receipt emails), Resend account,
and deploying to Vercel against the Neon project's `production` branch.

## Stack

Next.js (App Router) · TypeScript · Tailwind CSS · Prisma/Postgres ·
custom JWT auth · eBay Sell Fulfillment & Finances APIs · Gmail API ·
Resend · Vercel Cron.

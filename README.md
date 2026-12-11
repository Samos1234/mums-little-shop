# Mum's Little Shop

*Your personal selling helper.*

A private financial tracker for an eBay second-hand reselling side hustle:
automatic sales/fee/postage import, profit calculation, dispatch reminders,
and a daily morning summary email. Built so the only regular manual task is
entering each sold item's purchase cost.

## Local development

```bash
npm install
npm run db:dev       # starts a local Postgres (leave running in its own terminal)
npm run db:migrate    # applies the schema
npm run db:seed       # loads demo orders
npm run create-user    # creates a login
npm run dev
```

Then open `http://localhost:3000` and log in with the account you just
created. This runs entirely against local demo data — no real eBay/Gmail
account is touched.

## Deploying for real

See [SETUP.md](SETUP.md) for creating the real eBay Developer app, Google
Cloud OAuth app (for reading Australia Post receipt emails), Neon database,
Resend account, and deploying to Vercel.

## Stack

Next.js (App Router) · TypeScript · Tailwind CSS · Prisma/Postgres ·
custom JWT auth · eBay Sell Fulfillment & Finances APIs · Gmail API ·
Resend · Vercel Cron.

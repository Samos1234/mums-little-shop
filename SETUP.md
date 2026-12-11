# Setup & deployment guide

This app runs entirely on free-tier services. Everything below only needs to be
done **once**, to get from "running locally with demo data" to "live for mum,
with real eBay/Gmail data." Each section says what account to create and what
to paste into `.env.local` (locally) / Vercel's environment variables
(production).

Follow the sections in order — later ones (Vercel) need values from earlier
ones (eBay, Google, Resend, Neon).

---

## 0. What you already have

Local development is fully working against a throwaway local Postgres
database and demo/seed data:

```bash
npm install
npm run db:dev      # starts a local Postgres (keep this running in its own terminal)
npm run db:migrate   # applies the schema
npm run db:seed      # loads 5 demo orders
npm run create-user   # creates a login — follow the prompts
npm run dev
```

Then visit `http://localhost:3000` and log in. None of this talks to real
eBay/Gmail/Neon/Resend — it's all local and safe to experiment with.

The rest of this guide is about replacing that with the real thing.

---

## 1. Neon Postgres (production database)

1. Go to [neon.tech](https://neon.tech) and sign up (free tier is plenty for
   this app's data volume).
2. Create a new project — region `ap-southeast-2` (Sydney) if offered, for the
   lowest latency from Vercel's Australian edge.
3. On the project's **Connection Details** panel, copy two connection strings:
   - **Pooled connection** (has `-pooler` in the hostname) → this is
     `DATABASE_URL`.
   - **Direct connection** (no `-pooler`) → this is `DIRECT_DATABASE_URL`.
4. Both strings need `?sslmode=require` at the end — Neon's UI usually
   includes it already.

You won't run migrations against Neon until step 7, after the Vercel project
exists (so `DIRECT_DATABASE_URL` is available there too).

---

## 2. eBay Developer account + application

eBay's **Sell Finances API** (which supplies the real fee and eBay-label
postage amounts) has no sandbox — it only works against eBay's production
environment, using mum's real seller account. The **Sell Fulfillment API**
(orders) does have a sandbox, but since Finances needs production anyway,
it's simplest to configure the app for production from the start and just be
careful during testing.

1. Go to [developer.ebay.com](https://developer.ebay.com) and sign up (use
   mum's eBay login, since the integration is authorized against her seller
   account — or your own, if you're setting this up together).
2. Once approved, go to **Application Keys** → create a **Production**
   keyset. Note the **Client ID (App ID)** and **Client Secret (Cert ID)**.
3. Go to **User Tokens** → **Get a Token from eBay via Your Application** and
   set up a **RuName** (eBay's redirect-URI alias). When asked for your
   **Auth Accepted URL**, enter:
   - Local testing: `http://localhost:3000/api/integrations/ebay/callback`
   - Production: `https://<your-vercel-domain>/api/integrations/ebay/callback`

   You'll likely need to redo this step with the real Vercel domain once you
   have one (step 8) — RuName can only point at one URL at a time, so decide
   whether you're testing locally or against production before connecting.
4. Copy the **RuName** value — eBay confusingly calls this the "redirect_uri"
   in its OAuth flow even though it's not a URL. That's what goes in
   `EBAY_REDIRECT_URI`.
5. Fill in `.env.local`:
   ```
   EBAY_CLIENT_ID="<App ID>"
   EBAY_CLIENT_SECRET="<Cert ID>"
   EBAY_REDIRECT_URI="<RuName>"
   EBAY_ENVIRONMENT="PRODUCTION"
   ```
6. Once the app is deployed and you're logged in, connect eBay from the
   **Settings** page — mum does the OAuth consent herself on eBay's site, so
   her credentials never pass through this app or through you.

---

## 3. Google Cloud OAuth app (Gmail, read-only)

This is only used to read the `gmail.readonly` scope on the single Gmail
label mum applies to Australia Post receipt emails. The app never sends,
deletes, or reads anything else in her inbox.

1. Go to [console.cloud.google.com](https://console.cloud.google.com), create
   a new project (e.g. "mums-little-shop").
2. **APIs & Services → Library** → enable the **Gmail API**.
3. **APIs & Services → OAuth consent screen**:
   - User type: **External**.
   - App name: "Mum's Little Shop", your email as support/developer contact.
   - Scopes: add `https://www.googleapis.com/auth/gmail.readonly`.
   - Test users: add mum's Gmail address (and yours, if different).
   - **Publish the app to "In production"** (button on the consent screen
     summary). Normally a `gmail.readonly` scope needs Google's CASA security
     review before you can do this — but Google documents an exception for
     apps used only by people you personally know (see "Google's exemption
     for apps with limited use" in their
     [OAuth verification FAQ](https://support.google.com/cloud/answer/9110914)).
     Since this app is only ever used by you and mum, publishing without
     review is appropriate here. Skipping verification is what keeps this
     free and avoids eBay/Google review turnaround; the trade-off is a
     scarier-than-usual "Google hasn't verified this app" consent screen —
     that's expected and safe to click through for this project.
   - Without publishing to production, Google forces "Testing" mode, which
     expires refresh tokens after 7 days — the integration would silently
     stop working every week.
4. **APIs & Services → Credentials** → **Create Credentials → OAuth client
   ID** → type **Web application**.
   - Authorized redirect URI:
     - Local: `http://localhost:3000/api/integrations/gmail/callback`
     - Production: `https://<your-vercel-domain>/api/integrations/gmail/callback`
5. Copy the **Client ID** and **Client Secret** into `.env.local`:
   ```
   GOOGLE_CLIENT_ID="..."
   GOOGLE_CLIENT_SECRET="..."
   GOOGLE_REDIRECT_URI="http://localhost:3000/api/integrations/gmail/callback"
   ```

### Gmail filter + label (mum sets this up in her own Gmail)

1. In Gmail, open **Settings → Filters and Blocked Addresses → Create a new
   filter**.
2. Match on sender — AusPost/MyPost Business receipt emails typically come
   from an `auspost.com.au` address. Search mum's inbox for a past postage
   receipt to confirm the exact sender address, and use that.
3. Under "Choose what to do with matching messages", tick **Apply the
   label** → **New label** → name it exactly what you'll put in
   `GMAIL_RECEIPT_LABEL` (default suggestion: `AusPost Receipts`).
4. Apply the filter to existing matching emails too, so historical receipts
   since 1 Dec 2026 get labelled retroactively.
5. Set `.env.local`:
   ```
   GMAIL_RECEIPT_LABEL="AusPost Receipts"
   ```

The parsing logic in [src/lib/gmail/parseReceipt.ts](src/lib/gmail/parseReceipt.ts)
is written defensively (it fails safely rather than guessing a cost), but it
hasn't been checked against a real AusPost receipt email yet. **The first
real receipt that comes through is worth checking** — log in, open the
matching order, and confirm the postage cost the app extracted matches the
real receipt. If it doesn't parse, the order's postage will show "Pending"
rather than a wrong number, and mum can enter it manually from the Settings
page `Postage cost` field on that order.

---

## 4. Resend (outbound email)

1. Go to [resend.com](https://resend.com) and sign up (free tier: 3,000
   emails/month — this app sends one per day).
2. **Domains** → add and verify a domain you control (add the DNS records it
   gives you). If you don't have a domain handy, Resend also lets you send
   from their shared `onboarding@resend.dev` sender for testing, but that's
   not suitable long-term — get a real domain verified before relying on
   this for mum's daily summary.
3. **API Keys** → create a key with "Sending access".
4. Set in `.env.local`:
   ```
   RESEND_API_KEY="re_..."
   EMAIL_FROM="Mum's Little Shop <reports@yourdomain.com>"
   NOTIFICATION_EMAIL="mums-real-email@example.com"
   ```
   (`NOTIFICATION_EMAIL` can also be changed later from the in-app Settings
   page without redeploying.)

---

## 5. Generate the app's own secrets

Run these once and paste the output into `.env.local`:

```bash
openssl rand -base64 32   # → AUTH_SECRET
openssl rand -base64 32   # → ENCRYPTION_KEY
openssl rand -base64 32   # → CRON_SECRET
```

- `AUTH_SECRET` signs login session cookies.
- `ENCRYPTION_KEY` encrypts the stored eBay/Google refresh tokens at rest in
  the database.
- `CRON_SECRET` is the bearer token the daily cron job must present — without
  it, anyone who finds the cron URL could trigger a sync.

---

## 6. Push this repo to GitHub

Vercel deploys from a git repository.

```bash
git add -A
git commit -m "Build Mum's Little Shop"
```

Then create a new (private) GitHub repository and push to it — ask if you'd
like help with this step, since it's the first time this project leaves your
machine.

---

## 7. Deploy to Vercel

1. Go to [vercel.com](https://vercel.com), sign up with GitHub, and import
   this repository.
2. Framework preset: Next.js (auto-detected).
3. Before the first deploy, add every environment variable from
   `.env.local` under **Settings → Environment Variables** (Production
   environment). That's: `DATABASE_URL`, `DIRECT_DATABASE_URL`,
   `AUTH_SECRET`, `ENCRYPTION_KEY`, `CRON_SECRET`, `APP_BASE_URL`,
   `EBAY_CLIENT_ID`, `EBAY_CLIENT_SECRET`, `EBAY_REDIRECT_URI`,
   `EBAY_ENVIRONMENT`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`,
   `GOOGLE_REDIRECT_URI`, `GMAIL_RECEIPT_LABEL`, `RESEND_API_KEY`,
   `EMAIL_FROM`, `NOTIFICATION_EMAIL`.
   - Set `APP_BASE_URL` to the real `https://<your-vercel-domain>` — not
     `localhost`.
   - Update `EBAY_REDIRECT_URI`'s RuName (step 2) and `GOOGLE_REDIRECT_URI`
     (step 3) to point at the production domain, not localhost, before
     connecting the integrations for real.
4. Deploy.
5. Once deployed, run the production migration **once**, from your own
   machine, pointed at Neon:
   ```bash
   DIRECT_DATABASE_URL="<neon direct url>" npx prisma migrate deploy
   ```
6. Create mum's real login against the production database:
   ```bash
   DATABASE_URL="<neon pooled url>" npm run create-user
   ```
7. Vercel's free (Hobby) tier only allows **once-per-day** cron jobs — this
   is already accounted for in [vercel.json](vercel.json) (`/api/cron/daily`
   at 20:00 UTC = 7am or 8am Melbourne time depending on DST). That single
   daily run does both the eBay/Gmail sync and sends the summary email, so
   no separate paid cron add-on is needed.
8. Log in at the production URL, go to **Settings**, and connect eBay and
   Gmail for real (mum does the OAuth consent on eBay's and Google's own
   sites — this app never sees her password).

---

## 8. Verify before handing it over

- [ ] Log in at the production URL with mum's login.
- [ ] Connect eBay in Settings — confirm the "Sync now" button pulls in real
      recent orders.
- [ ] Connect Gmail in Settings.
- [ ] Open a recent real order, enter an item cost, confirm profit
      recalculates.
- [ ] Check tomorrow morning that the daily summary email arrives at
      `NOTIFICATION_EMAIL`.
- [ ] Confirm the dashboard's financial-year and month figures look sane
      against what mum expects from her actual sales.

## Ongoing notes

- **Financial tracking start date** is 1 Dec 2026 (`Settings.financialTrackingStartDate`
  in the database) — the first eBay sync will pull everything from that date
  forward. If this ever needs changing, it's a single row in the `Settings`
  table (`npm run db:studio` against the production `DIRECT_DATABASE_URL`).
- **eBay refresh tokens** don't expire on a fixed schedule the way Google's
  do, but if eBay ever reports an auth error, just reconnect from Settings.
- **Unparsed AusPost receipts** show up as `EmailReceipt` rows with
  `parseStatus: UNMATCHED` or `FAILED` rather than being silently dropped —
  worth an occasional look via `npm run db:studio` if postage costs seem to
  be going "Pending" more than expected.

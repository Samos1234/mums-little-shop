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

The database is a real Neon Postgres project — **"Mothers App"**
(`icy-dew-26835956`, org `org-wispy-dream-54919363`, region
`ap-southeast-2`/Sydney) — linked to this repo via the Neon CLI (see `.neon`
and `neon.ts`). Local development runs against a **`dev` branch** of that same
project (not the real `production` branch), so nothing you do locally can
touch mum's eventual real data. The schema is applied and seeded with 5 demo
orders.

```bash
npm install
npm run dev
```

Then visit `http://localhost:3000` and log in (`demo@example.com` /
`demo12345` — change this, see below). None of this talks to real
eBay/Gmail/Resend yet — only the database is real so far.

The `dev` branch auto-expires 7 days after creation (see `neon.ts`'s branch
policy). When it does, recreate it:
```bash
npx neon@latest checkout dev --create
npx prisma migrate deploy --config prisma.config.ts
npm run db:seed
```

The rest of this guide is about wiring up the remaining real accounts
(eBay, Google, Resend) and deploying.

---

## 1. Neon Postgres — already linked

Nothing to do here — this repo is already linked to the real Neon project
above. For reference, this is how it got set up (useful if you ever need to
redo it, e.g. in a fresh clone):

```bash
npx neon@latest login     # one-time browser sign-in
npx neon@latest init -y --agent claude-code \
  --org-id org-wispy-dream-54919363 --project-id icy-dew-26835956
npx neon@latest checkout dev --create   # isolated branch for local dev
```

`neon init` wrote `neon.ts` (Neon's infrastructure-as-code file — leave it
alone unless you're adding Neon Auth/Storage/Functions later), added
`@neon/config`/`@neon/env`, and pulled `DATABASE_URL`/`DATABASE_URL_UNPOOLED`
into `.env.local`. It also installed the Neon Claude Code plugin (skills +
an MCP server at `https://mcp.neon.tech/mcp`) at the user level — restart
Claude Code and authorize it via `/mcp` if you want to drive Neon from chat
instead of the CLI.

### Deploying the real "production" branch (step 7 below)

When you deploy to Vercel, **don't** point it at the `dev` branch. Use the
project's `production` branch instead — either set Vercel's env vars to the
`production` branch's connection strings (`neon branches list` /
`console.neon.tech` to find them), or run `neon checkout production` locally
just long enough to copy the values, then switch back to `dev`
(`neon checkout dev`).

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
   ```
5. Where the summary actually gets sent is set from the **in-app Settings
   page** after logging in (stored in the database, not an env var) — do
   this once the app is deployed and mum's login exists (step 7).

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
   environment), **except** use the `production` branch's `DATABASE_URL` /
   `DATABASE_URL_UNPOOLED` instead of the `dev` branch's — run
   `npx neon@latest checkout production` locally first to pull those values
   into `.env.local` temporarily (then `npx neon@latest checkout dev` to
   switch back once you've copied them). The full variable list: `DATABASE_URL`,
   `DATABASE_URL_UNPOOLED`, `AUTH_SECRET`, `ENCRYPTION_KEY`, `CRON_SECRET`,
   `EBAY_ACCOUNT_DELETION_TOKEN`, `APP_BASE_URL`, `EBAY_CLIENT_ID`,
   `EBAY_CLIENT_SECRET`, `EBAY_REDIRECT_URI`, `EBAY_ENVIRONMENT`,
   `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`,
   `GMAIL_RECEIPT_LABEL`, `RESEND_API_KEY`, `EMAIL_FROM`. (There's no
   `NOTIFICATION_EMAIL` var — that's set from the in-app Settings page, step 8.)
   - Set `APP_BASE_URL` to the real `https://<your-vercel-domain>` — not
     `localhost`.
   - Update `EBAY_REDIRECT_URI`'s RuName (step 2) and `GOOGLE_REDIRECT_URI`
     (step 3) to point at the production domain, not localhost, before
     connecting the integrations for real.
4. Deploy.
5. Once deployed, run the production migration **once**, from your own
   machine, pointed at the `production` branch:
   ```bash
   DATABASE_URL_UNPOOLED="<production branch's unpooled url>" npx prisma migrate deploy --config prisma.config.ts
   ```
6. Create mum's real login against the production database:
   ```bash
   DATABASE_URL="<production branch's pooled url>" npm run create-user -- --email=mum@example.com --name="Mum" --password="a-strong-password"
   ```
7. Vercel's free (Hobby) tier only allows **once-per-day** cron jobs — this
   is already accounted for in [vercel.json](vercel.json) (`/api/cron/daily`
   at 20:00 UTC = 7am or 8am Melbourne time depending on DST). That single
   daily run does both the eBay/Gmail sync and sends the summary email, so
   no separate paid cron add-on is needed.
8. **Finish eBay's Marketplace Account Deletion step** (required before eBay
   activates the production keyset — see "eBay Marketplace Account Deletion
   webhook" below) — this needs the real domain, which is why it waited
   until now.
9. Log in at the production URL, go to **Settings**, set the notification
   email, and connect eBay and Gmail for real (mum does the OAuth consent on
   eBay's and Google's own sites — this app never sees her password).

---

## eBay Marketplace Account Deletion webhook

eBay disables a new production keyset until the developer either subscribes
to "Marketplace Account Deletion/Closure" notifications or is granted an
exemption. **The exemption doesn't apply here** — it's only for apps that
store no eBay data at all, and this app stores orders, buyer usernames, and
raw order payloads to compute profit. So this app subscribes instead: see
[the webhook route](src/app/api/webhooks/ebay/account-deletion/[token]/route.ts),
which answers eBay's URL-ownership challenge and, when eBay notifies it that
a buyer deleted their account, clears that buyer's username and raw payload
from this app's orders (never the order/profit data itself).

To register it, once deployed with a real domain:

1. In the eBay Developer Portal, go to your app's **Application Keys**
   page → click **Notifications** next to the production App ID.
2. Select **Marketplace Account Deletion**.
3. Alert email: your own email (eBay only uses it to warn if the endpoint
   goes down).
4. Notification endpoint URL:
   `https://<your-vercel-domain>/api/webhooks/ebay/account-deletion/<EBAY_ACCOUNT_DELETION_TOKEN value>`
5. Verification token: the same `EBAY_ACCOUNT_DELETION_TOKEN` value.
6. Click **Save** — eBay immediately sends a GET challenge to the URL; if it
   succeeds, the keyset activates. If it fails, double-check the URL/token
   match exactly what's in Vercel's env vars and that the deploy succeeded.

---

## 8. Verify before handing it over

- [ ] Log in at the production URL with mum's login.
- [ ] eBay's Application Keys page shows the production keyset as active
      (not "disabled").
- [ ] Connect eBay in Settings — confirm the "Sync now" button pulls in real
      recent orders.
- [ ] Connect Gmail in Settings.
- [ ] Open a recent real order, enter an item cost, confirm profit
      recalculates.
- [ ] Set the notification email in Settings, then check tomorrow morning
      that the daily summary email arrives.
- [ ] Confirm the dashboard's financial-year and month figures look sane
      against what mum expects from her actual sales.

## Ongoing notes

- **Financial tracking start date** is 1 Dec 2026 (`Settings.financialTrackingStartDate`
  in the database) — the first eBay sync will pull everything from that date
  forward. If this ever needs changing, it's a single row in the `Settings`
  table (`npx neon@latest checkout production && npm run db:studio`, then
  `npx neon@latest checkout dev` to switch back).
- **eBay refresh tokens** don't expire on a fixed schedule the way Google's
  do, but if eBay ever reports an auth error, just reconnect from Settings.
- **Unparsed AusPost receipts** show up as `EmailReceipt` rows with
  `parseStatus: UNMATCHED` or `FAILED` rather than being silently dropped —
  worth an occasional look via `npm run db:studio` if postage costs seem to
  be going "Pending" more than expected.
- **Neon dashboard**: [console.neon.tech/app/projects/icy-dew-26835956](https://console.neon.tech/app/projects/icy-dew-26835956).

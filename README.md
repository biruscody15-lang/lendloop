# LendLoop

LendLoop is a community tool-lending application built with **Next.js 16** (App Router, `cacheComponents`, `partialPrefetching`), **Clerk** (`@clerk/nextjs`), **Convex**, and **n8n** (self-hosted with Docker Compose and exposed via a Cloudflare Quick Tunnel for server-to-server email notifications).

Users can browse **available** public tool titles and categories before signing in. Once authenticated, they can list tools, filter all tools by category (with live server-computed `Available` / `On loan` status), request borrows with dates, accept/reject/mark loans returned, and (for admins) view all loans, force-delete listings, and toggle **Trusted Lender** status.

## Architecture

```mermaid
flowchart LR
  User["Browser (User / Admin)"]
  Next["Next.js 16 App\nproxy.ts + ClerkProvider\nConvexProviderWithClerk"]
  Clerk["Clerk\n(Auth & JWT)"]
  Convex["Convex Backend\nusers / tools / loans\noverdueReminders"]
  Tunnel["cloudflared\nQuick Tunnel"]
  N8N["n8n (Docker)\nnotification.json\noverdue.json / error.json"]
  Gmail["Gmail SMTP\n(credentials in n8n UI)"]

  User --> Next
  Next -->|"Sign in / session"| Clerk
  Clerk -->|"JWT (aud: convex)"| Next
  Next -->|"Queries & Mutations"| Convex
  Convex -->|"POST signed HMAC\n(sendLoanNotification)"| Tunnel
  Tunnel -->|"http://n8n:5678"| N8N
  N8N -->|"POST signed HMAC\n/n8n/overdue-loans\n/n8n/reminder-sent"| Convex
  N8N -->|"SMTP send"| Gmail
```

## Tech Stack

- **Frontend**: Next.js `16.5.3`, React `19.3.1`, TypeScript `5`, Tailwind CSS `4.3.3`
- **Authentication**: Clerk (`@clerk/nextjs` `^7.15.3`) with `proxy.ts` (`clerkMiddleware`)
- **Backend & Database**: Convex (`^1.52.0`) — schema in `convex/schema.ts`, HTTP routes in `convex/http.ts`
- **Automation & Email**: n8n (`n8nio/n8n:latest`) with persistent volume `n8n_data`, Cloudflare Quick Tunnel (`cloudflare/cloudflared:latest`), and Gmail configured as SMTP credentials inside n8n

## Environment Variables

Copy `.env.example` to `.env` (for Docker Compose / n8n) and configure your Next.js environment in `.env.local`. Never commit `.env` or `.env.local`. Both are ignored by `.gitignore`, while `.env.example` is explicitly kept tracked via `!.env.example`.

| Variable | Where it is used | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Next.js (`.env.local`) | Clerk publishable key for the frontend |
| `CLERK_SECRET_KEY` | Next.js (`.env.local`) | Clerk secret key for `clerkMiddleware` |
| `CLERK_JWT_ISSUER_DOMAIN` | Convex env (`convex.config.ts`, `auth.config.ts`) | Clerk Frontend API URL used by Convex to validate JWTs |
| `NEXT_PUBLIC_CONVEX_URL` | Next.js (`.env.local`) | Convex cloud URL for `ConvexReactClient` |
| `CONVEX_SITE_URL` | n8n (`.env` / Docker Compose) | Convex `.convex.site` base URL called by `overdue.json` |
| `N8N_WEBHOOK_URL` | Convex env (`convex.config.ts`, `n8n.ts`) | Full n8n webhook URL (`https://<tunnel>/webhook/lendloop-notification`) |
| `N8N_WEBHOOK_BASE_URL` | n8n (`.env` / Docker Compose) | Public base URL of the Cloudflare tunnel for n8n `WEBHOOK_URL` (defaults to `http://localhost:5678`) |
| `N8N_HMAC_SECRET` | Convex env **and** n8n (`.env`) | Shared secret used to sign and verify HMAC-SHA256 requests |
| `SMTP_FROM_EMAIL` | n8n (`.env` / Docker Compose) | Sender address referenced by n8n SMTP email nodes |
| `TZ` | n8n (`.env` / Docker Compose) | Optional timezone for n8n schedules (defaults to `Europe/Paris`) |

## Local Setup

### Prerequisites

- Node.js `>=20.9.0` and npm
- Docker Desktop / Docker Compose
- A Clerk application with the **Convex integration** enabled
- A Convex account and project deployment
- A Gmail account configured with SMTP access (e.g. App Password) for n8n

### 1. Install dependencies

```bash
npm install
```

### 2. Configure Clerk & Next.js

1. In the Clerk Dashboard, enable the **Convex integration** and copy your Frontend API URL.
2. Create `.env.local` with `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, and `NEXT_PUBLIC_CONVEX_URL` (never commit this file).
3. `proxy.ts` already registers `clerkMiddleware()` for Next.js 16, and `app/layout.tsx` wraps the app with `ClerkProvider` and `ConvexClientProvider`.

### 3. Configure & sync Convex

1. Initialize and sync the Convex project first so the deployment exists (pushing schema, config, HTTP routes, and functions):
   ```bash
   npx convex dev
   ```
   *(Once synced, you can stop the watcher or run `npx convex dev --once` on subsequent pushes.)*
2. Set the Clerk issuer domain on your Convex deployment:
   ```bash
   npx convex env set CLERK_JWT_ISSUER_DOMAIN "<your-clerk-frontend-api-url>"
   ```
3. To promote your first admin user: sign in once in the app (so `users.syncUser` creates your row), then open the Convex Dashboard → `users` table and manually change your `role` field from `"user"` to `"admin"`.

### 4. Generate the HMAC secret & start n8n with Cloudflare Quick Tunnel

1. Generate a shared random secret:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
2. Copy `.env.example` to `.env` and fill in `N8N_HMAC_SECRET`, `CONVEX_SITE_URL` (your `.convex.site` deployment URL), `SMTP_FROM_EMAIL`, and optionally `TZ`.
3. Start n8n and the quick tunnel:
   ```bash
   docker compose up -d
   docker compose logs -f cloudflared
   ```
4. Copy the generated `https://*.trycloudflare.com` URL from the `cloudflared` logs.
5. Set `N8N_WEBHOOK_BASE_URL` in `.env` to that tunnel base URL and recreate the `n8n` container so it picks up the new `WEBHOOK_URL`:
   ```bash
   docker compose up -d n8n
   ```
6. Configure the Convex environment variables for outbound webhooks and inbound verification:
   ```bash
   npx convex env set N8N_HMAC_SECRET "<same-hmac-secret>"
   npx convex env set N8N_WEBHOOK_URL "https://<your-tunnel-subdomain>.trycloudflare.com/webhook/lendloop-notification"
   ```

> **Note**: `docker-compose.yml` sets `NODE_FUNCTION_ALLOW_BUILTIN=crypto` and `N8N_BLOCK_ENV_ACCESS_IN_NODE=false` so n8n Code nodes can compute HMAC signatures with Node's built-in `crypto` module and read `$env`.

### 5. Import and activate the n8n workflows

Open `http://localhost:5678` and create your local n8n owner account, then:

1. Import `n8n/error.json` (**LendLoop - Error Handler**) and save it.
2. Import `n8n/notification.json` (**LendLoop - Loan Notifications**) and `n8n/overdue.json` (**LendLoop - Daily Overdue Reminders**).
3. In both `notification.json` and `overdue.json`, open the email node (**Send Email (SMTP)** / **Send Overdue Email (SMTP)**) and bind your Gmail SMTP credentials in the n8n UI (credentials are never stored in the exported JSON files).
4. In **Workflow Settings → Error Workflow** of both `notification.json` and `overdue.json`, select **LendLoop - Error Handler** (re-selecting is required on a fresh n8n instance because internal workflow IDs change on import).
5. Ensure both workflows are set to **Active**.

### 6. Run the app

```bash
npm run dev
```

Open `http://localhost:3000`.

## Security & Data Protection

### Roles & authorization in Convex

- `convex/auth.config.ts` validates Clerk JWTs using `env.CLERK_JWT_ISSUER_DOMAIN` and `applicationID: "convex"`.
- Shared helpers in `convex/model/auth.ts` (`requireIdentity`, `requireCurrentUser`, `requireAdmin`, `requireOwner`, `requireOwnerOrAdmin`) always derive the caller from `ctx.auth.getUserIdentity()` and the `users.by_token` index — never from a client-supplied user ID.
- On sign-in, `components/LendLoopApp.tsx` calls `users.syncUser` before mounting any authenticated query. `syncUser` always assigns `role: "user"` and `trustedLender: false` to new users and only patches `name` and `email` for existing users. No public mutation can change a user's `role`.
- `tools.update` is strictly owner-only. `tools.remove` allows owners (blocked if an `accepted` loan exists) and admins (allowed to delete even with an active `accepted` loan, removing linked loans in batches of 200 and scheduling `internal.tools.cleanupDeletedToolLoans` if more remain).
- `loans.accept`, `loans.reject`, and `loans.markReturned` are strictly owner-only and enforce valid status transitions (`pending` → `accepted`/`rejected`, `accepted` → `returned`).
- `loans.request` blocks borrowing your own tool, validates real ISO `YYYY-MM-DD` dates (`startDate >= today UTC`, `startDate <= endDate`), and checks `loans.by_tool_status_end` in a transaction to reject overlaps with `accepted` loans. `loans.accept` re-checks overlaps before committing.
- `loans.listAll`, `users.listForAdmin`, and `users.setTrustedLender` require `requireAdmin`.
- All public queries and mutations use Convex object syntax with explicit `args` and `returns` validators (`convex/values`, no `v.any()`).

### Data minimization & email handling

- `tools.listPublic` requires no login, includes only **available** tools (no unreturned `accepted` loan), and returns only `{ name, category }` with no owner, borrower, or loan data.
- `tools.listAll` computes `availability` (`"available"` or `"on_loan"`) server-side from unreturned `accepted` loans via the `loans.by_tool_status_end` index (overdue `accepted` loans remain `"on_loan"` until marked `"returned"`), without exposing any borrower data or loan dates.
- `tools.listAll`, `loans.myRequests`, `loans.incomingRequests`, `loans.listAll`, and `users.listForAdmin` never return other users' `email` addresses or `tokenIdentifier`.
- Only `users.getMe` and `users.getCurrentIdentity` return the signed-in caller's own email.
- Recipient emails for notifications and overdue reminders are read strictly server-to-server inside `internalQuery` functions (`internal.n8n.getNotificationPayload`, `internal.n8n.getOverdueLoans`), sent to n8n over HTTPS, and dispatched via Gmail SMTP using credentials stored only inside n8n's local database/volume.

### HMAC, timestamp window & replay protection

- Both outbound Convex → n8n webhooks (`convex/n8n.ts`) and inbound n8n → Convex HTTP routes (`convex/http.ts`: `POST /n8n/overdue-loans`, `POST /n8n/reminder-sent`) sign `"<timestamp>.<rawBody>"` with **HMAC-SHA256** (lowercase hex).
- Convex uses Web Crypto (`crypto.subtle`) in `convex/model/hmac.ts`; n8n uses Node's built-in `crypto` module (`createHmac` + `timingSafeEqual`).
- Requests carry `X-LendLoop-Timestamp` (Unix seconds) and `X-LendLoop-Signature` (plus `X-LendLoop-Event-Id` on outbound events).
- Both sides reject missing/malformed headers, invalid signatures (constant-time check), and timestamps outside a **5-minute (300 s)** window.
- `n8n/notification.json` enables `rawBody: true` on the Webhook node and verifies the exact raw body bytes without re-serializing JSON.

### Deduplication & failure handling

- **Loan status notifications**: each transition emits a unique, stable `eventId` (`loan:<loanId>:requested|accepted|rejected|returned`). `sendLoanNotification` retries up to **3 attempts** (5 s, then 20 s backoff) on network errors, `429`, or `5xx`. In `n8n/notification.json`, `processedEvents` is checked before sending the email, and written **only after** SMTP succeeds (entries older than 7 days are pruned). A failed email send never marks an event as processed.
- **Daily overdue reminders**: Convex stores sent reminders in `overdueReminders` indexed by `(loanId, reminderDate)`. `getOverdueLoans` skips any loan already reminded on that UTC day. In `n8n/overdue.json`, `POST /n8n/reminder-sent` is called **only after** SMTP succeeds for that loan, and `markReminderSent` is idempotent. Loan queries (`loans.myRequests`, `loans.incomingRequests`, and `loans.listAll`) read the latest entry via `overdueReminders.by_loan_and_date` and return an optional `lastReminderDate` (displayed in UTC as `"Reminder sent today"` or `"Reminder sent N days ago"`, or hidden when no reminder has been sent).
- **Error workflow**: `n8n/error.json` catches execution errors via `Error Trigger` and logs structured error metadata without secrets.

## Known Limitations

- The Cloudflare Quick Tunnel (`trycloudflare.com`) assigns a new random URL each time the `cloudflared` container restarts, requiring manual updates to `N8N_WEBHOOK_BASE_URL` and `N8N_WEBHOOK_URL`.
- Deduplication in `n8n/notification.json` uses n8n's workflow static data (`processedEvents`, 7-day pruning) rather than a dedicated database or queue.
- List queries are capped at `.take(100)` without cursor pagination (`tools.listPublic` also filters availability within that 100-tool window, `tools.listAll`, `tools.myListings`, `loans.myRequests`, `loans.incomingRequests`, `loans.listAll`, `users.listForAdmin`, `n8n.getOverdueLoans`).
- Overdue checks evaluate `endDate < todayUtc` once daily at 09:00 (`TZ` default `Europe/Paris`) and notify borrowers only.
- `n8n/error.json` logs errors with `console.error` instead of sending an alert to email/chat.
- `users.syncUser` runs client-side inside `LendLoopApp` after login rather than via a Clerk webhook.
- There are no automated unit or end-to-end tests yet; checks currently consist of `tsc --noEmit`, `npm run lint`, and `npm run build`.
- The exported `n8n/*.json` files contain no passwords or API keys, but retain internal n8n reference IDs (`credential.id`, `errorWorkflow`, `instanceId`) from the local export instance, so those links must be re-selected when importing into a new n8n instance.

## What I would change for production

- Replace the Cloudflare Quick Tunnel with a named tunnel or a hosted n8n deployment on a fixed HTTPS domain with authentication, TLS, and uptime monitoring.
- Replace personal Gmail SMTP with a dedicated transactional email service (e.g. Resend, Postmark, or Amazon SES) with SPF, DKIM, and DMARC configured.
- Persist outbound notification delivery state and deduplication keys in a dedicated Convex table (or external queue) and wire `n8n/error.json` to real alerting.
- Add a signed Clerk webhook for user provisioning/updates (and deletion handling), plus audit logs for admin actions (forced tool deletions and Trusted Lender toggles).
- Replace `.take(100)` limits with cursor pagination (`paginate` / `usePaginatedQuery`) and add automated tests (`convex-test` for authorization, overlap detection, deletion rules, and HMAC verification).
- Pin Docker image versions instead of `:latest`, add rate limiting, enforce canonical tool categories, and set up secret rotation and automated backups.

## AI Assistance

This project was coded with the help of an AI.

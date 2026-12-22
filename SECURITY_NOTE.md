# LendLoop — Security Note

## Authentication & Access Control

- **Verified identity only**: Every protected Convex query and mutation derives the caller from `ctx.auth.getUserIdentity()` (Clerk JWT validated against `CLERK_JWT_ISSUER_DOMAIN`, `applicationID: "convex"`) and resolves the `users` document via `by_token`. No public function trusts a client-supplied caller ID.
- **No self-escalation**: `users.syncUser` always creates new accounts with `role: "user"` and `trustedLender: false`, and only updates `name`/`email` afterward. No public mutation can modify `role`; admins must be promoted directly in the Convex Dashboard.
- **Strict authorization matrix**:
  - `tools.update`: owner only.
  - `tools.remove`: owner (blocked if an `accepted` loan exists) or admin (can delete even with active loans; linked loans are cleaned up safely in batches).
  - `loans.accept`, `loans.reject`, `loans.markReturned`: owner only, with enforced state transitions.
  - `loans.request`: blocks borrowing your own tool, rejects invalid or past ISO dates and `startDate > endDate`, and prevents overlaps with `accepted` loans inside a serializable Convex transaction.
  - `loans.listAll`, `users.listForAdmin`, `users.setTrustedLender`: admin only (`requireAdmin`).
- **Validation**: All Convex functions use object syntax with explicit `args` and `returns` validators (no `v.any()`), plus string trimming and length limits.

## Privacy & Email Handling

- `tools.listPublic` returns only `{ name, category }` to unauthenticated visitors.
- Authenticated queries (`tools.listAll`, `loans.*`, `users.listForAdmin`) never return other users' email addresses or `tokenIdentifier`; only a user's own `getMe` / `getCurrentIdentity` queries expose their email.
- Emails used for notifications and overdue reminders are read strictly inside `internalQuery` functions (`internal.n8n.*`) and sent via n8n to Gmail SMTP using credentials stored only in n8n's local volume.

## Webhook & HTTP Security

- Both directions (Convex → n8n webhook and n8n → Convex `/n8n/overdue-loans` & `/n8n/reminder-sent`) sign `"<timestamp>.<rawBody>"` using **HMAC-SHA256** and a shared secret (`N8N_HMAC_SECRET`).
- Verification uses constant-time comparison (`timingSafeEqual` in n8n, XOR loop in `convex/model/hmac.ts`), checks the exact raw body (`rawBody: true` on the n8n Webhook node), and rejects timestamps outside a **5-minute (300 s)** window.
- Deduplication runs in both directions without losing failed sends: n8n records `eventId` in `processedEvents` only **after** SMTP succeeds, and Convex records `overdueReminders` (one per loan per UTC day) only when n8n calls `/n8n/reminder-sent` after SMTP succeeds.

## Secrets & Repository Hygiene

- `.env` and `.env.local` are ignored by `.gitignore` (`.env*`) and are not tracked in Git.
- `.env.example` is tracked (`!.env.example`) and contains variable names only, with zero values.
- Exported `n8n/*.json` workflows contain no passwords, API keys, or SMTP credentials (only local internal n8n IDs for workflow/credential linkage that should be re-bound on a fresh import).

## Residual Risks (Local Setup)

- The Cloudflare Quick Tunnel URL is ephemeral and changes on restart.
- Gmail SMTP and n8n workflow static-data deduplication are suitable for local/demo use, not production; production should use a fixed HTTPS domain, a dedicated transactional email provider, durable delivery logs, pinned container versions, and automated tests.

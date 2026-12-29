# Architecture rules

- Stack: TanStack Start (React + Node server functions) with SQL Server via `mssql`. Server-only code lives in `src/server/*.server.ts` and is loaded with `await import(...)` inside server functions; schema changes go in `database/schema.sql` and must stay idempotent.
- Permissions are enforced on the server by `requireApproved` / `requireAdmin` (`src/lib/auth-middleware.ts`); every server function or API route that touches records must check access, and UI hiding is cosmetic only. Why: viewers must never be able to write even via direct API calls.
- Deposit status (Active / Due soon / Overdue / Returned) is derived from amount, returns and return date in `src/lib/deposits.ts`, never stored. Why: avoids stale status and scheduled jobs.
- While no admin exists, the next account to sign up becomes admin; later accounts get no role and can read nothing until an admin approves them on the Users page (`user` role = approved viewer). Why: open sign-up must not expose financial records.
- Loan schedules are derived monthly in `src/lib/loans.ts`; recorded payments snapshot their due date and scheduled amount so edits only change unpaid terms. Why: preserves repayment history without storing stale statuses.
- Limits on returns and payments (never more than what is outstanding) are checked in SQL inside a transaction that locks the parent row. Why: two people saving at once must not overpay a record.
- AI assistance (`src/server/assistance.server.ts`) requires a signed-in, approved user and performs no writes. Why: suggestions cannot bypass existing permissions or become autonomous actions.
- AI context omits stored emails, account identifiers and authentication data; financial results come from existing deterministic helpers. Why: minimizes disclosure and preserves authoritative calculations.

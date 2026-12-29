# DepositDesk — Deposits and Loans

Register refundable deposits and business loans, record returns and repayments, and see what is
due soon or overdue.

## Stack

| Layer     | Technology                                                                    |
| --------- | ----------------------------------------------------------------------------- |
| Framework | TanStack Start — React 19 with server-side rendering and **server functions** |
| UI        | TypeScript, Tailwind CSS v4, shadcn/ui (Radix), lucide icons, sonner (toasts) |
| Data (UI) | TanStack Query (caching), TanStack Router (file-based routes)                 |
| Database  | Microsoft SQL Server via the `mssql` driver                                   |
| Auth      | Own login: scrypt-hashed passwords + HTTP-only session cookie                 |
| Build     | Vite 8; Nitro packages the production build as a standalone Node.js server    |

## How it works

Frontend and backend live in one project and run as one Node.js process: pages in `src/routes`
call server functions in `src/lib/*.functions.ts`, which use `src/server/*.server.ts` to talk to
SQL Server. Server code is never sent to the browser.

- **Database setup is automatic:** at the first sign-in or sign-up the server connects to `DATABASE_URL`,
  creates the database if it does not exist, and applies `database/schema.sql` (safe to re-run).
- **Accounts:** the first account created on the sign-in page becomes the admin. Everyone who
  signs up later sees nothing until an admin approves them under **Users & roles**.
- **Access:** admins can add, edit, delete, record returns and payments, and export. Viewers can
  only look. This is checked on the server.
- **Loan documents** (PDF, max 10 MB each) are stored in SQL Server and can be downloaded by
  approved users only.
- **Reminders** are settings and an email preview only. The app does not send emails.

## Configuration (`.env`)

Copy `.env.example` to `.env` and fill it in.

| Variable                    | Purpose                                                                                                           |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`              | `sqlserver://HOST[\INSTANCE][:PORT];database=NAME;user=...;password=...;encrypt=true;trustServerCertificate=true` |
| `SESSION_COOKIE_SECURE`     | `true` when the site is served over HTTPS                                                                         |
| `PORT` (optional)           | Port to listen on (default 3000)                                                                                  |
| `OPENAI_API_KEY` (optional) | Turns on "AI assist". Without it the AI buttons are hidden                                                        |
| `OPENAI_MODEL` (optional)   | OpenAI reasoning model to use (default `gpt-6-astra`)                                                             |

The SQL login needs `CREATE DATABASE` permission the first time if the database does not exist.

## Run locally

Requires Node.js 20.12 or newer.

```sh
npm install        # once, or after package.json changes
npm run dev        # http://localhost:3000, reloads on code changes
```

## Build and host

```sh
npm run build      # creates .output/ (the complete server)
npm start          # runs .output/server/index.mjs with .env, on PORT (default 3000)
```

To deploy, copy `.output/`, `.env` and `package.json` to the server (it needs Node.js but not
`node_modules` or the source) and run `npm start` there. Keep it running with pm2 or as a
Windows service, and put IIS or nginx in front for HTTPS; then set `SESSION_COOKIE_SECURE=true`.

## Forgotten passwords

An admin sets a new password under **Users & roles → Set password**. If the only admin is locked
out, run this in SQL Server and then create a new account, which becomes the admin:

```sql
UPDATE dbo.users SET role = NULL WHERE role = N'admin';
```

Do it while nobody else can reach the site: the next account to sign up gets admin access.

## Other scripts

| Command          | What it does                       |
| ---------------- | ---------------------------------- |
| `npm test`       | Run the unit tests                 |
| `npm run lint`   | Check code with ESLint             |
| `npm run format` | Auto-format all code with Prettier |

# Supabase and Vercel setup

Infinite Rem uses Supabase for email/password authentication and private PostgreSQL workspace storage. Vercel hosts the static app at **https://infiniterem.com**. No Docker or local Supabase stack is required.

## 1. Supabase project

Create a dedicated project named `infinite-rem-production` in the **Rae Horizon Technologies Limited** organization. Review the region and billing before creation. Keep the project's secret and service-role keys private; the browser only needs its project URL and publishable key.

The connected organization currently has two active free projects and Supabase rejected a third project at its free-project limit. Do not put Infinite Rem tables into the existing Rae Orbit or Rae Pay project. Free a project slot or approve an organization upgrade before provisioning the dedicated project.

## 2. Database and privacy rules

Once the dedicated project is active, run [`supabase/schema.sql`](supabase/schema.sql) once in its SQL Editor. It creates a single workspace row per authenticated user and enables row-level security. Each policy checks `auth.uid()` against `user_id`; the browser cannot read or change another person's plan. The schema also adds private check-in schedule rows and a service-only event ledger for the future notification worker. Do not enable successor outreach until reminders, identity/evidence review, cancellation, idempotency, and audit handling have been deployed and verified.

The app stores its current plan as JSONB in `workspaces.state`. The data is not end-to-end encrypted. Do not store passwords, seed phrases, private keys, identity documents, or recovery codes. This schedule table and event ledger do not themselves send reminders or contact trusted people.

## 3. Supabase Auth configuration

In **Authentication → URL Configuration**:

- Site URL: `https://infiniterem.com`
- Add redirect URLs: `https://infiniterem.com/**`, `http://127.0.0.1:5173/**`, and `http://localhost:5173/**`.

Configure a production SMTP provider and test signup confirmation, resend confirmation, password recovery, and email changes. Supabase's default email service is intended for testing and has sending limits; do not launch relying on it for customer email.

## 4. Local development

Copy `.env.example` to `.env.local` and set:

```dotenv
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_YOUR_PUBLIC_KEY
```

Then run `npm ci` and `npm start`. Vite loads `.env.local`; `.gitignore` keeps it out of Git. The publishable key is designed for browser use. Never use a Supabase secret or service-role key in a `VITE_` variable.

## 5. Vercel and the custom domain

Connect `ntamauwe-cmyk/infinite-rem` to a Vercel project with `main` as the production branch. Use `npm run build` and `dist` as the output directory. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` for Production and Preview, then deploy.

Assign `infiniterem.com` to the Vercel project and confirm Vercel reports the domain and TLS as valid. The domain is already registered to the connected Vercel team. In Supabase Auth, keep the Site URL and production redirect allow-list aligned with the domain. The app constructs confirmation, recovery, and resend URLs from the active site origin.

## Launch checks

Before inviting customers, verify signup, email confirmation, login, reset-password, profile/email change, session restoration, per-user data isolation, export, and delete/clear behavior against the dedicated production project. Configure Supabase backups and account recovery, review Supabase security/performance advisors, configure Vercel production and preview variables, and complete independent security, privacy, legal, accessibility, and operational reviews.

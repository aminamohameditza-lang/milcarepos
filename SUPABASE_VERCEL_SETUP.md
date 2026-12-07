# Deploying milecarepos on Supabase + Vercel

This project is pre-wired for real production use with **Supabase** (PostgreSQL + Authentication + Row Level Security + Storage) and **Vercel** (Vite React SPA + Serverless `/api/*` functions).

## 1. Run Supabase SQL Migrations (Exact Order)
1. Open your Supabase project at [supabase.com](https://supabase.com/dashboard).
2. Open **SQL Editor -> New Query** and execute the scripts inside `supabase/sql/` **in order**:
   1. `supabase/sql/001_create_businesses.sql` — creates `public.businesses` (`owner_id` -> `auth.users(id)`).
   2. `supabase/sql/002_create_profiles.sql` — creates `public.profiles` (`id` -> `auth.users(id) ON DELETE CASCADE`, `business_id`, `role_id`, `account_status`).
   3. `supabase/sql/003_create_roles_permissions.sql` — creates `roles`, `permissions`, `role_permissions`, and `user_permissions`.
   4. `supabase/sql/004_create_database_relationships.sql` — attaches foreign keys, indexes, and `sales`/`inventory` views.
   5. `supabase/sql/005_create_functions_triggers.sql` — creates `set_updated_at()`, hardened RLS helpers (`get_auth_business_id`, `user_can_access_business`, `is_business_super_admin`, `user_has_permission`), `prevent_unauthorized_profile_escalation()`, and `protect_business_ownership()`.
   6. `supabase/sql/006_enable_rls.sql` — enables Row Level Security across all business tables.
   7. `supabase/sql/007_create_rls_policies.sql` — enforces Super Admin and Staff isolation policies by `business_id`.
   8. `supabase/sql/008_seed_default_permissions.sql` — seeds all 17 canonical module permissions.
   9. `supabase/sql/009_create_default_staff_roles.sql` — seeds `super_admin`, `manager`, `cashier`, `accountant`, `storekeeper`, `salesperson` and default `role_permissions`.
3. Optionally run `supabase/schema.sql` first if provisioning operational POS tables (`tenants`, `branches`, `products`, `orders`, `customers`, `employees`, `expenses`, `product-photos` storage bucket) in a fresh project.
4. Run `supabase/sql/verification_queries.sql` in the SQL Editor after creating your first Super Admin and staff accounts to verify 1:1 `auth.users` ↔ `profiles` UUID matching and RLS isolation.

## 2. Configure Supabase Auth & API Keys
1. In **Authentication -> Providers**, confirm **Email** is enabled (and optionally enable **Google**).
2. In **Authentication -> URL Configuration**, add your Vercel domain (e.g. `https://your-app.vercel.app`) to **Site URL** and **Redirect URLs**.
3. Go to **Project Settings -> API** and copy:
   - `SUPABASE_URL` / `VITE_SUPABASE_URL` — your Supabase Project URL
   - `SUPABASE_ANON_KEY` / `VITE_SUPABASE_ANON_KEY` — your Supabase Anon/Publishable Key
   - `SUPABASE_SERVICE_ROLE_KEY` — **REQUIRED server-side only** (needed for `POST /api/staff/create`, `/api/staff/update`, `/api/staff/deactivate`, and `/api/staff/reset-password` to execute `supabaseAdmin.auth.admin.*`).

## 3. Deploy to Vercel
1. Push this repository to GitHub/GitLab/Bitbucket and import it at [vercel.com/new](https://vercel.com/new).
2. Vercel detects Vite + `vercel.json` automatically (`npm run build` -> `dist/` + serverless `/api/*` endpoints).
3. In **Vercel -> Project Settings -> Environment Variables**, configure:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` *(Production/Preview/Development server-side secret — NEVER prefix with `VITE_` or expose to the browser)*
   - `GEMINI_API_KEY` *(optional for `/api/ai-advice`)*
4. Click **Deploy**.

## 4. Staff Account Lifecycle & Security Guarantees
- **Super Administrator Signup**: Creates a real `auth.users` account, creates a `businesses` row (`owner_id = auth.uid()`), creates a `profiles` row linked by UUID, and assigns the `super_admin` role.
- **Staff Registration (`POST /api/staff/create`)**: Verifies the caller's Supabase JWT + active `super_admin` status + `business_id` from the database, executes `supabaseAdmin.auth.admin.createUser({ email, password, email_confirm: true })`, inserts the 1:1 `profiles` record (rolling back the Auth user if profile insertion fails), and assigns `role_id` + `user_permissions`. If Auth user creation fails or `SUPABASE_SERVICE_ROLE_KEY` is missing, registration fails closed with an explicit error and never writes a fake local-only profile.
- **Staff Updates, Deactivation & Password Reset**:
  - `POST /api/staff/update` — updates role, profile metadata, status, and `user_permissions` (with cross-business isolation checks).
  - `POST /api/staff/deactivate` — sets `profiles.account_status` and bans/unbans the user in `auth.users`.
  - `POST /api/staff/reset-password` — updates staff login password directly in `auth.users`.
  - `POST /api/staff/delete` — permanently deletes staff account from `auth.users`, `profiles`, and `user_permissions`.

## 5. Diagnostic Ping Route (`GET /api/staff/debug`)
To test Supabase connectivity, service role key validity, and database table presence without leaking secrets, hit:
```bash
curl -i https://your-app.vercel.app/api/staff/debug
```
or click **"Supabase Diagnostics"** directly in the Staff Management header. It verifies:
- `SUPABASE_URL` syntax and host reachability.
- `SUPABASE_SERVICE_ROLE_KEY` format (flags if an anon/publishable key was mistakenly supplied instead of the service role secret).
- Live diagnostic ping to `supabase.auth.admin.listUsers()`.
- Database table existence check (`businesses`, `profiles`, `roles`, `permissions`, `user_permissions`, `tenants`, `employees`).
- Returns safe, sanitized diagnostics with step-by-step remediation guidance.

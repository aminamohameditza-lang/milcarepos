# Deploying milecarepos on Supabase + Vercel

This project is pre-wired for real production use with **Supabase** (PostgreSQL + Authentication + Storage for product photos) and **Vercel** (Vite React SPA + Serverless `/api/*` functions).

## 1. Set Up Supabase
1. Create a new project at [supabase.com](https://supabase.com/dashboard).
2. Open **SQL Editor -> New Query**, paste the contents of `supabase/schema.sql`, and click **Run**.
   - This creates all 11 multi-tenant tables (`tenants`, `branches`, `tenant_users`, `products`, `orders`, `customers`, `employees`, `expenses`, `discount_requests`, `promo_codes`, `discount_policies`) with unique SKU, Barcode, and QR constraints, Row Level Security (RLS), and the `product-photos` Storage bucket.
3. In **Authentication -> Providers**, confirm **Email** is enabled (and optionally enable **Google** with your OAuth credentials).
4. In **Authentication -> URL Configuration**, add your Vercel domain (e.g. `https://your-app.vercel.app`) to **Site URL** and **Redirect URLs**.
5. Go to **Project Settings -> API** and copy:
   - **Project URL** (`VITE_SUPABASE_URL`)
   - **Anon / Publishable Key** (`VITE_SUPABASE_ANON_KEY`)
   - *(Optional server-side)* **Service Role Key** (`SUPABASE_SERVICE_ROLE_KEY`)

## 2. Deploy to Vercel
1. Push this repository to GitHub/GitLab/Bitbucket and import it at [vercel.com/new](https://vercel.com/new).
2. Vercel detects Vite + `vercel.json` automatically (`npm run build` -> `dist/`, plus `/api/health` and `/api/ai-advice` serverless functions).
3. In **Vercel -> Project Settings -> Environment Variables**, add:
   - `VITE_SUPABASE_URL` = your Supabase Project URL
   - `VITE_SUPABASE_ANON_KEY` = your Supabase Anon/Publishable Key
   - `GEMINI_API_KEY` = *(optional)* your Gemini API key for the server-side `/api/ai-advice` Business Advisor proxy
4. Click **Deploy**.
5. Open your deployed Vercel URL, create your business owner account on the **Create Account** tab (or sign in), then go to **Settings & Setup -> Cloud Database (Supabase & Vercel)** to push your initial catalog and photos if migrating from local storage.

## 3. Row Level Security (RLS) & Multi-Tenant Data Isolation
Strict data isolation by `business_id` is enforced at the database engine level via Supabase RLS policies:
- **Migration script**: `supabase/migrations/20261206120000_enforce_business_id_rls_isolation.sql`
- **Unified Schema**: `supabase/schema.sql`
- **Enforced Tables**: `businesses`, `profiles`, `roles`, `permissions`, `role_permissions`, `user_permissions`, `products` (inventory), `orders` (sales), `customers`, `employees`, `expenses`, `branches`, `tenant_users`.
- **Views**: `public.sales` and `public.inventory` for standardized `business_id` queries.
- **Isolation Rule**: Staff members and managers can only read and mutate rows belonging to their verified `business_id`. Cross-tenant data access is blocked by PostgreSQL security definer policies.

-- =============================================================================
-- milecarepos Production PostgreSQL Schema & Storage Setup for Supabase
-- Run this script once in your Supabase Dashboard -> SQL Editor -> New Query
-- =============================================================================

create extension if not exists "pgcrypto";

-- 1. Tenants (Businesses)
create table if not exists public.tenants (
  id text primary key,
  name text not null,
  slug text not null unique,
  business_type text not null default 'retail',
  currency text not null default 'TZS',
  tax_rate numeric not null default 18,
  language text not null default 'en',
  logo_url text,
  phone text not null default '',
  email text not null default '',
  address text not null default '',
  subscription_plan text not null default 'professional',
  owner_user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 1B. Businesses (Direct Business organization representation)
create table if not exists public.businesses (
  id text primary key,
  business_name text not null,
  owner_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 2. Branches
create table if not exists public.branches (
  id text primary key,
  tenant_id text not null references public.tenants(id) on delete cascade,
  name text not null,
  location text not null default '',
  manager_name text not null default '',
  phone text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists idx_branches_tenant on public.branches(tenant_id);

-- 3. Tenant Users / RBAC Profiles
create table if not exists public.tenant_users (
  id text primary key,
  tenant_id text not null references public.tenants(id) on delete cascade,
  auth_user_id uuid references auth.users(id) on delete set null,
  name text not null,
  email text not null,
  role text not null default 'staff',
  branch_id text not null default 'all',
  avatar text,
  created_at timestamptz not null default now()
);
create index if not exists idx_tenant_users_tenant on public.tenant_users(tenant_id);
create index if not exists idx_tenant_users_email on public.tenant_users(lower(email));

-- 3B. Roles & Permissions Architecture
create table if not exists public.roles (
  id text primary key,
  role_name text not null,
  description text default '',
  business_id text references public.tenants(id) on delete cascade
);

create table if not exists public.permissions (
  id text primary key,
  permission_name text not null unique,
  description text default ''
);

create table if not exists public.role_permissions (
  id text primary key default gen_random_uuid()::text,
  role_id text not null references public.roles(id) on delete cascade,
  permission_id text not null references public.permissions(id) on delete cascade
);

-- 3C. Profiles (Direct mapping to auth.users.id)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text not null,
  phone text default '',
  business_id text not null,
  role_id text not null default 'cashier',
  account_status text not null default 'active',
  created_at timestamptz not null default now()
);
create index if not exists idx_profiles_business on public.profiles(business_id);
create index if not exists idx_profiles_email on public.profiles(lower(email));

create table if not exists public.user_permissions (
  id text primary key default gen_random_uuid()::text,
  user_id uuid not null references auth.users(id) on delete cascade,
  permission_id text not null references public.permissions(id) on delete cascade,
  granted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 4. Products (Unique SKU, Barcode, and QR Code per Tenant + Photo Refs)
create table if not exists public.products (
  id text primary key,
  tenant_id text not null references public.tenants(id) on delete cascade,
  branch_id text not null default 'b-1',
  name text not null,
  sku text not null,
  category text not null default 'General',
  description text,
  supplier text,
  price numeric not null default 0,
  cost_price numeric not null default 0,
  stock numeric not null default 0,
  min_stock_alert numeric not null default 10,
  unit text not null default 'Piece',
  barcode text,
  barcode_format text default 'EAN13',
  qr_code_id text,
  photos jsonb not null default '[]'::jsonb,
  image_url text,
  updated_at timestamptz not null default now(),
  constraint uq_products_tenant_sku unique (tenant_id, sku),
  constraint uq_products_tenant_barcode unique (tenant_id, barcode),
  constraint uq_products_tenant_qr unique (tenant_id, qr_code_id)
);
create index if not exists idx_products_tenant on public.products(tenant_id);
create index if not exists idx_products_barcode on public.products(barcode);
create index if not exists idx_products_qr on public.products(qr_code_id);

-- 5. Orders (POS & Invoices)
create table if not exists public.orders (
  id text primary key,
  tenant_id text not null references public.tenants(id) on delete cascade,
  branch_id text not null default 'b-1',
  customer_id text,
  customer_name text,
  items jsonb not null default '[]'::jsonb,
  subtotal numeric not null default 0,
  tax numeric not null default 0,
  discount numeric not null default 0,
  total numeric not null default 0,
  payment_method text not null default 'cash',
  payment_status text not null default 'paid',
  cashier_name text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists idx_orders_tenant_created on public.orders(tenant_id, created_at desc);

-- 6. Customers
create table if not exists public.customers (
  id text primary key,
  tenant_id text not null references public.tenants(id) on delete cascade,
  name text not null,
  phone text not null default '',
  email text not null default '',
  category text not null default 'retail',
  loyalty_points numeric not null default 0,
  outstanding_balance numeric not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists idx_customers_tenant on public.customers(tenant_id);

-- 7. Employees & Assigned Duties
create table if not exists public.employees (
  id text primary key,
  tenant_id text not null references public.tenants(id) on delete cascade,
  branch_id text not null default 'b-1',
  name text not null,
  email text not null,
  phone text not null default '',
  position text not null default 'Staff',
  salary numeric not null default 0,
  status text not null default 'active',
  joined_date text not null default '',
  duties jsonb,
  custom_duties jsonb,
  assigned_by text,
  duties_updated_at timestamptz
);
create index if not exists idx_employees_tenant on public.employees(tenant_id);
create index if not exists idx_employees_email on public.employees(lower(email));

-- 8. Expenses
create table if not exists public.expenses (
  id text primary key,
  tenant_id text not null references public.tenants(id) on delete cascade,
  branch_id text not null default 'b-1',
  category text not null,
  description text not null default '',
  amount numeric not null default 0,
  date text not null,
  paid_by text not null default ''
);
create index if not exists idx_expenses_tenant on public.expenses(tenant_id);

-- 9. Discount Requests
create table if not exists public.discount_requests (
  id text primary key,
  tenant_id text not null references public.tenants(id) on delete cascade,
  branch_id text not null default 'b-1',
  customer_name text not null default '',
  requested_by text not null default '',
  product_or_scope text not null default '',
  original_amount numeric not null default 0,
  cost_basis numeric,
  discount_type text not null default 'percentage',
  discount_value numeric not null default 0,
  discount_amount numeric not null default 0,
  final_amount numeric not null default 0,
  discount_percent numeric not null default 0,
  reason text not null default '',
  status text not null default 'pending',
  reviewed_by text,
  review_note text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists idx_discount_requests_tenant on public.discount_requests(tenant_id);

-- 10. Promo Codes
create table if not exists public.promo_codes (
  id text primary key,
  tenant_id text not null references public.tenants(id) on delete cascade,
  code text not null,
  description text not null default '',
  discount_type text not null default 'percentage',
  discount_value numeric not null default 0,
  min_spend numeric not null default 0,
  usage_count integer not null default 0,
  max_uses integer not null default 100,
  expires_at text not null,
  is_active boolean not null default true,
  constraint uq_promo_tenant_code unique (tenant_id, code)
);
create index if not exists idx_promo_codes_tenant on public.promo_codes(tenant_id);

-- 11. Discount Policies
create table if not exists public.discount_policies (
  tenant_id text primary key references public.tenants(id) on delete cascade,
  cashier_auto_max_percent numeric not null default 5,
  manager_max_percent numeric not null default 15,
  min_margin_percent numeric not null default 10,
  require_reason_above_percent numeric not null default 5
);

-- =============================================================================
-- Row Level Security (RLS) Helper & Policies
-- =============================================================================

create or replace function public.user_can_access_tenant(target_tenant_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
-- Ensure business_id columns exist on inventory, sales, employees, and operations tables
alter table public.products add column if not exists business_id text;
alter table public.orders add column if not exists business_id text;
alter table public.customers add column if not exists business_id text;
alter table public.employees add column if not exists business_id text;
alter table public.expenses add column if not exists business_id text;
alter table public.discount_requests add column if not exists business_id text;
alter table public.promo_codes add column if not exists business_id text;
alter table public.discount_policies add column if not exists business_id text;

update public.products set business_id = tenant_id where business_id is null;
update public.orders set business_id = tenant_id where business_id is null;
update public.customers set business_id = tenant_id where business_id is null;
update public.employees set business_id = tenant_id where business_id is null;
update public.expenses set business_id = tenant_id where business_id is null;
update public.discount_requests set business_id = tenant_id where business_id is null;
update public.promo_codes set business_id = tenant_id where business_id is null;
update public.discount_policies set business_id = tenant_id where business_id is null;

create index if not exists idx_products_business on public.products(business_id);
create index if not exists idx_orders_business on public.orders(business_id);
create index if not exists idx_customers_business on public.customers(business_id);
create index if not exists idx_employees_business on public.employees(business_id);
create index if not exists idx_expenses_business on public.expenses(business_id);

-- =============================================================================
-- Row Level Security (RLS) Helper Functions for Multi-Tenant Isolation
-- =============================================================================

create or replace function public.get_auth_business_id()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select p.business_id from public.profiles p where p.id = auth.uid() and p.account_status = 'active' limit 1),
    (select b.id from public.businesses b where b.owner_id = auth.uid() limit 1),
    (select t.id from public.tenants t where t.owner_user_id = auth.uid() or lower(t.email) = lower(coalesce(auth.jwt() ->> 'email', '')) limit 1),
    (auth.jwt() -> 'app_metadata' ->> 'business_id'),
    (auth.jwt() -> 'user_metadata' ->> 'business_id'),
    (select e.tenant_id from public.employees e where (e.id = auth.uid()::text or lower(e.email) = lower(coalesce(auth.jwt() ->> 'email', ''))) and e.status = 'active' limit 1)
  );
$$;

create or replace function public.user_can_access_business(target_business_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select (
    lower(coalesce(auth.jwt() ->> 'email', '')) = 'admin@milecarepos.com'
    or target_business_id = public.get_auth_business_id()
    or exists (
      select 1 from public.businesses b
      where b.id = target_business_id and b.owner_id = auth.uid()
    )
    or exists (
      select 1 from public.tenants t
      where t.id = target_business_id
        and (
          t.owner_user_id = auth.uid()
          or lower(t.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
        )
    )
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and p.business_id = target_business_id
        and p.account_status = 'active'
    )
    or exists (
      select 1 from public.employees e
      where (e.tenant_id = target_business_id or e.business_id = target_business_id)
        and (e.id = auth.uid()::text or lower(e.email) = lower(coalesce(auth.jwt() ->> 'email', '')))
        and e.status = 'active'
    )
    or exists (
      select 1 from public.tenant_users u
      where u.tenant_id = target_business_id
        and (u.auth_user_id = auth.uid() or lower(u.email) = lower(coalesce(auth.jwt() ->> 'email', '')))
    )
  );
$$;

create or replace function public.is_business_super_admin(target_business_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select (
    lower(coalesce(auth.jwt() ->> 'email', '')) = 'admin@milecarepos.com'
    or exists (
      select 1 from public.businesses b
      where b.id = target_business_id and b.owner_id = auth.uid()
    )
    or exists (
      select 1 from public.tenants t
      where t.id = target_business_id and t.owner_user_id = auth.uid()
    )
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and p.business_id = target_business_id
        and p.account_status = 'active'
        and (
          lower(p.role_id) in ('super_admin', 'super administrator', 'owner', 'admin')
        )
    )
    or (
      lower(coalesce(auth.jwt() -> 'app_metadata' ->> 'role', auth.jwt() -> 'user_metadata' ->> 'role', '')) in ('super_admin', 'super administrator', 'owner', 'admin')
      and public.user_can_access_business(target_business_id)
    )
  );
$$;

create or replace function public.user_can_access_tenant(target_tenant_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.user_can_access_business(target_tenant_id);
$$;

-- Views for Sales & Inventory with business_id aliasing
create or replace view public.sales as
  select
    id,
    coalesce(business_id, tenant_id) as business_id,
    branch_id,
    customer_id,
    customer_name,
    items,
    subtotal,
    tax,
    discount,
    total,
    payment_method,
    payment_status,
    cashier_name,
    created_at
  from public.orders;

create or replace view public.inventory as
  select
    id,
    coalesce(business_id, tenant_id) as business_id,
    branch_id,
    name,
    sku,
    category,
    description,
    supplier,
    price,
    cost_price,
    stock,
    min_stock_alert,
    unit,
    barcode,
    barcode_format,
    qr_code_id,
    photos,
    image_url,
    updated_at
  from public.products;

-- Enable Row Level Security (RLS) on All Tables
alter table public.businesses enable row level security;
alter table public.tenants enable row level security;
alter table public.profiles enable row level security;
alter table public.roles enable row level security;
alter table public.permissions enable row level security;
alter table public.role_permissions enable row level security;
alter table public.user_permissions enable row level security;
alter table public.branches enable row level security;
alter table public.tenant_users enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.customers enable row level security;
alter table public.employees enable row level security;
alter table public.expenses enable row level security;
alter table public.discount_requests enable row level security;
alter table public.promo_codes enable row level security;
alter table public.discount_policies enable row level security;

-- Policies: businesses
drop policy if exists "businesses_auth_access" on public.businesses;
drop policy if exists "businesses_select" on public.businesses;
drop policy if exists "businesses_insert" on public.businesses;
drop policy if exists "businesses_update" on public.businesses;
drop policy if exists "businesses_delete" on public.businesses;

create policy "businesses_select" on public.businesses
  for select to authenticated
  using (public.user_can_access_business(id));

create policy "businesses_insert" on public.businesses
  for insert to authenticated
  with check (owner_id = auth.uid() or auth.uid() is not null);

create policy "businesses_update" on public.businesses
  for update to authenticated
  using (owner_id = auth.uid() or public.is_business_super_admin(id))
  with check (owner_id = auth.uid() or public.is_business_super_admin(id));

create policy "businesses_delete" on public.businesses
  for delete to authenticated
  using (owner_id = auth.uid());

-- Policies: tenants
drop policy if exists "tenants_auth_access" on public.tenants;
drop policy if exists "tenants_select" on public.tenants;
drop policy if exists "tenants_insert" on public.tenants;
drop policy if exists "tenants_update" on public.tenants;
drop policy if exists "tenants_delete" on public.tenants;

create policy "tenants_select" on public.tenants
  for select to authenticated
  using (public.user_can_access_business(id));

create policy "tenants_insert" on public.tenants
  for insert to authenticated
  with check (owner_user_id = auth.uid() or auth.uid() is not null);

create policy "tenants_update" on public.tenants
  for update to authenticated
  using (owner_user_id = auth.uid() or public.is_business_super_admin(id))
  with check (owner_user_id = auth.uid() or public.is_business_super_admin(id));

create policy "tenants_delete" on public.tenants
  for delete to authenticated
  using (owner_user_id = auth.uid());

-- Policies: profiles
drop policy if exists "profiles_tenant_access" on public.profiles;
drop policy if exists "profiles_select" on public.profiles;
drop policy if exists "profiles_insert" on public.profiles;
drop policy if exists "profiles_update" on public.profiles;
drop policy if exists "profiles_delete" on public.profiles;

create policy "profiles_select" on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.user_can_access_business(business_id));

create policy "profiles_insert" on public.profiles
  for insert to authenticated
  with check (id = auth.uid() or public.is_business_super_admin(business_id));

create policy "profiles_update" on public.profiles
  for update to authenticated
  using (id = auth.uid() or public.is_business_super_admin(business_id))
  with check (id = auth.uid() or public.is_business_super_admin(business_id));

create policy "profiles_delete" on public.profiles
  for delete to authenticated
  using (public.is_business_super_admin(business_id));

-- Policies: roles & permissions
drop policy if exists "roles_tenant_access" on public.roles;
create policy "roles_tenant_access" on public.roles
  for all to authenticated
  using (business_id is null or public.user_can_access_business(business_id))
  with check (business_id is null or public.is_business_super_admin(business_id));

drop policy if exists "permissions_public_read" on public.permissions;
create policy "permissions_public_read" on public.permissions
  for select to authenticated using (true);

drop policy if exists "role_permissions_read" on public.role_permissions;
create policy "role_permissions_read" on public.role_permissions
  for select to authenticated using (true);

drop policy if exists "user_permissions_access" on public.user_permissions;
create policy "user_permissions_access" on public.user_permissions
  for all to authenticated
  using (
    user_id = auth.uid()
    or exists (
      select 1 from public.profiles p
      where p.id = user_id and public.is_business_super_admin(p.business_id)
    )
  )
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = user_id and public.is_business_super_admin(p.business_id)
    )
  );

-- Policies: products (Inventory data isolation)
drop policy if exists "products_tenant_access" on public.products;
drop policy if exists "products_select" on public.products;
drop policy if exists "products_insert" on public.products;
drop policy if exists "products_update" on public.products;
drop policy if exists "products_delete" on public.products;

create policy "products_select" on public.products
  for select to authenticated
  using (public.user_can_access_business(coalesce(business_id, tenant_id)));

create policy "products_insert" on public.products
  for insert to authenticated
  with check (public.user_can_access_business(coalesce(business_id, tenant_id)));

create policy "products_update" on public.products
  for update to authenticated
  using (public.user_can_access_business(coalesce(business_id, tenant_id)))
  with check (public.user_can_access_business(coalesce(business_id, tenant_id)));

create policy "products_delete" on public.products
  for delete to authenticated
  using (public.user_can_access_business(coalesce(business_id, tenant_id)));

-- Policies: orders (Sales data isolation)
drop policy if exists "orders_tenant_access" on public.orders;
drop policy if exists "orders_select" on public.orders;
drop policy if exists "orders_insert" on public.orders;
drop policy if exists "orders_update" on public.orders;
drop policy if exists "orders_delete" on public.orders;

create policy "orders_select" on public.orders
  for select to authenticated
  using (public.user_can_access_business(coalesce(business_id, tenant_id)));

create policy "orders_insert" on public.orders
  for insert to authenticated
  with check (public.user_can_access_business(coalesce(business_id, tenant_id)));

create policy "orders_update" on public.orders
  for update to authenticated
  using (public.user_can_access_business(coalesce(business_id, tenant_id)))
  with check (public.user_can_access_business(coalesce(business_id, tenant_id)));

create policy "orders_delete" on public.orders
  for delete to authenticated
  using (public.is_business_super_admin(coalesce(business_id, tenant_id)));

-- Policies: customers
drop policy if exists "customers_tenant_access" on public.customers;
create policy "customers_tenant_access" on public.customers
  for all to authenticated
  using (public.user_can_access_business(coalesce(business_id, tenant_id)))
  with check (public.user_can_access_business(coalesce(business_id, tenant_id)));

-- Policies: employees
drop policy if exists "employees_tenant_access" on public.employees;
create policy "employees_tenant_access" on public.employees
  for all to authenticated
  using (public.user_can_access_business(coalesce(business_id, tenant_id)))
  with check (public.is_business_super_admin(coalesce(business_id, tenant_id)));

-- Policies: branches
drop policy if exists "branches_tenant_access" on public.branches;
create policy "branches_tenant_access" on public.branches
  for all to authenticated
  using (public.user_can_access_business(tenant_id))
  with check (public.is_business_super_admin(tenant_id));

-- Policies: tenant_users
drop policy if exists "tenant_users_access" on public.tenant_users;
create policy "tenant_users_access" on public.tenant_users
  for all to authenticated
  using (public.user_can_access_business(tenant_id))
  with check (public.is_business_super_admin(tenant_id));

-- Policies: expenses
drop policy if exists "expenses_tenant_access" on public.expenses;
create policy "expenses_tenant_access" on public.expenses
  for all to authenticated
  using (public.user_can_access_business(coalesce(business_id, tenant_id)))
  with check (public.user_can_access_business(coalesce(business_id, tenant_id)));

-- Policies: discount_requests, promo_codes, discount_policies
drop policy if exists "discount_requests_tenant_access" on public.discount_requests;
create policy "discount_requests_tenant_access" on public.discount_requests
  for all to authenticated
  using (public.user_can_access_business(coalesce(business_id, tenant_id)))
  with check (public.user_can_access_business(coalesce(business_id, tenant_id)));

drop policy if exists "promo_codes_tenant_access" on public.promo_codes;
create policy "promo_codes_tenant_access" on public.promo_codes
  for all to authenticated
  using (public.user_can_access_business(coalesce(business_id, tenant_id)))
  with check (public.user_can_access_business(coalesce(business_id, tenant_id)));

drop policy if exists "discount_policies_tenant_access" on public.discount_policies;
create policy "discount_policies_tenant_access" on public.discount_policies
  for all to authenticated
  using (public.user_can_access_business(coalesce(business_id, tenant_id)))
  with check (public.is_business_super_admin(coalesce(business_id, tenant_id)));

-- =============================================================================
-- Storage Bucket for Uploaded Product Photos
-- =============================================================================
insert into storage.buckets (id, name, public)
values ('product-photos', 'product-photos', true)
on conflict (id) do nothing;

drop policy if exists "product_photos_public_read" on storage.objects;
create policy "product_photos_public_read" on storage.objects
  for select to public
  using (bucket_id = 'product-photos');

drop policy if exists "product_photos_auth_insert" on storage.objects;
create policy "product_photos_auth_insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'product-photos');

drop policy if exists "product_photos_auth_update" on storage.objects;
create policy "product_photos_auth_update" on storage.objects
  for update to authenticated
  using (bucket_id = 'product-photos');

drop policy if exists "product_photos_auth_delete" on storage.objects;
create policy "product_photos_auth_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'product-photos');

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

test('Supabase RLS migration script exists and has valid SQL structure', () => {
  const migrationPath = path.resolve(process.cwd(), 'supabase/migrations/20261206120000_enforce_business_id_rls_isolation.sql');
  assert.equal(fs.existsSync(migrationPath), true, 'Migration file must exist');

  const content = fs.readFileSync(migrationPath, 'utf8');
  assert.ok(content.length > 500, 'Migration file should contain substantial SQL code');

  // Verify core RLS helper functions
  assert.ok(content.includes('function public.get_auth_business_id()'), 'Must define get_auth_business_id');
  assert.ok(content.includes('function public.user_can_access_business('), 'Must define user_can_access_business');
  assert.ok(content.includes('function public.is_business_super_admin('), 'Must define is_business_super_admin');

  // Verify RLS enablement on core tables
  assert.ok(content.includes('alter table public.businesses enable row level security'), 'RLS enabled on businesses');
  assert.ok(content.includes('alter table public.profiles enable row level security'), 'RLS enabled on profiles');
  assert.ok(content.includes('alter table public.products enable row level security'), 'RLS enabled on products');
  assert.ok(content.includes('alter table public.orders enable row level security'), 'RLS enabled on orders');
  assert.ok(content.includes('alter table public.customers enable row level security'), 'RLS enabled on customers');
  assert.ok(content.includes('alter table public.employees enable row level security'), 'RLS enabled on employees');

  // Verify views for sales and inventory
  assert.ok(content.includes('create or replace view public.sales as'), 'Defines sales view with business_id');
  assert.ok(content.includes('create or replace view public.inventory as'), 'Defines inventory view with business_id');

  // Verify isolation policies
  assert.ok(content.includes('create policy "profiles_select"'), 'Defines profiles_select policy');
  assert.ok(content.includes('create policy "products_select"'), 'Defines products_select policy');
  assert.ok(content.includes('create policy "orders_select"'), 'Defines orders_select policy');
  assert.ok(content.includes('user_can_access_business(coalesce(business_id, tenant_id))'), 'Enforces business_id access check');
});

test('supabase/schema.sql is synchronized with business_id isolation policies', () => {
  const schemaPath = path.resolve(process.cwd(), 'supabase/schema.sql');
  assert.equal(fs.existsSync(schemaPath), true, 'schema.sql must exist');

  const content = fs.readFileSync(schemaPath, 'utf8');
  assert.ok(content.includes('public.user_can_access_business'), 'schema.sql must include user_can_access_business');
  assert.ok(content.includes('alter table public.profiles enable row level security'), 'schema.sql must enable RLS on profiles');
  assert.ok(content.includes('alter table public.businesses enable row level security'), 'schema.sql must enable RLS on businesses');
});

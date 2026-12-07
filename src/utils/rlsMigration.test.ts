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

test('modular supabase/sql scripts 001..009 and verification_queries exist with required tables, triggers, RLS, and roles', () => {
  const sqlDir = path.resolve(process.cwd(), 'supabase/sql');
  const expectedFiles = [
    '001_create_businesses.sql',
    '002_create_profiles.sql',
    '003_create_roles_permissions.sql',
    '004_create_database_relationships.sql',
    '005_create_functions_triggers.sql',
    '006_enable_rls.sql',
    '007_create_rls_policies.sql',
    '008_seed_default_permissions.sql',
    '009_create_default_staff_roles.sql',
    'verification_queries.sql',
  ];

  for (const file of expectedFiles) {
    const fullPath = path.join(sqlDir, file);
    assert.equal(fs.existsSync(fullPath), true, `${file} must exist`);
  }

  const profilesSql = fs.readFileSync(path.join(sqlDir, '002_create_profiles.sql'), 'utf8');
  assert.ok(profilesSql.includes('REFERENCES auth.users(id) ON DELETE CASCADE'), 'profiles.id must reference auth.users(id)');

  const triggersSql = fs.readFileSync(path.join(sqlDir, '005_create_functions_triggers.sql'), 'utf8');
  assert.ok(triggersSql.includes('prevent_unauthorized_profile_escalation'), 'Must define profile escalation guard trigger');
  assert.ok(triggersSql.includes('protect_business_ownership'), 'Must define business ownership guard trigger');

  const rolesSql = fs.readFileSync(path.join(sqlDir, '009_create_default_staff_roles.sql'), 'utf8');
  for (const roleName of ['super_admin', 'manager', 'cashier', 'accountant', 'storekeeper', 'salesperson']) {
    assert.ok(rolesSql.includes(`'${roleName}'`), `Must seed role ${roleName}`);
  }
});


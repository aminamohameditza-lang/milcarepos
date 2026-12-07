-- =============================================================================
-- 009_create_default_staff_roles.sql
-- Purpose: Seed canonical system roles (super_admin, manager, cashier,
--          accountant, storekeeper, salesperson) and map role_permissions.
-- =============================================================================

-- 1. Insert canonical global roles (business_id IS NULL) idempotently
INSERT INTO public.roles (role_name, description, business_id)
SELECT v.role_name, v.description, NULL::uuid
FROM (
  VALUES
    ('super_admin', 'Full business owner & Super Administrator access across all modules and staff management'),
    ('manager', 'Branch or operations manager overseeing POS, inventory, discounts, staff, and reports'),
    ('cashier', 'Point-of-sale operator handling customer checkouts, receipts, and offline sync'),
    ('accountant', 'Finance & reporting specialist handling P&L reports, expenses, credit ledger, and billing'),
    ('storekeeper', 'Inventory & supply custodian handling products, stock counts, CSV import, and suppliers'),
    ('salesperson', 'Sales representative handling POS, customer CRM, and credit follow-up')
) AS v(role_name, description)
WHERE NOT EXISTS (
  SELECT 1
  FROM public.roles r
  WHERE r.business_id IS NULL
    AND LOWER(r.role_name) = LOWER(v.role_name)
);

-- 2. Map default permissions to each canonical role in role_permissions
WITH role_perm_map(role_name, permission_name) AS (
  VALUES
    -- super_admin: all permissions
    ('super_admin', 'dashboard'),
    ('super_admin', 'pos'),
    ('super_admin', 'inventory'),
    ('super_admin', 'discounts'),
    ('super_admin', 'reports'),
    ('super_admin', 'branches'),
    ('super_admin', 'crm'),
    ('super_admin', 'credit'),
    ('super_admin', 'distribution'),
    ('super_admin', 'staff'),
    ('super_admin', 'audit'),
    ('super_admin', 'projects'),
    ('super_admin', 'aiDocs'),
    ('super_admin', 'sync'),
    ('super_admin', 'sms'),
    ('super_admin', 'aiAdvisor'),
    ('super_admin', 'settings'),

    -- manager
    ('manager', 'dashboard'),
    ('manager', 'pos'),
    ('manager', 'inventory'),
    ('manager', 'discounts'),
    ('manager', 'reports'),
    ('manager', 'branches'),
    ('manager', 'crm'),
    ('manager', 'credit'),
    ('manager', 'distribution'),
    ('manager', 'sync'),

    -- cashier
    ('cashier', 'dashboard'),
    ('cashier', 'pos'),
    ('cashier', 'sync'),

    -- accountant
    ('accountant', 'dashboard'),
    ('accountant', 'reports'),
    ('accountant', 'credit'),
    ('accountant', 'projects'),
    ('accountant', 'discounts'),
    ('accountant', 'sync'),

    -- storekeeper
    ('storekeeper', 'dashboard'),
    ('storekeeper', 'inventory'),
    ('storekeeper', 'distribution'),
    ('storekeeper', 'sync'),

    -- salesperson
    ('salesperson', 'dashboard'),
    ('salesperson', 'pos'),
    ('salesperson', 'crm'),
    ('salesperson', 'credit'),
    ('salesperson', 'sync')
)
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM role_perm_map m
JOIN public.roles r
  ON r.business_id IS NULL
 AND LOWER(r.role_name) = LOWER(m.role_name)
JOIN public.permissions p
  ON LOWER(p.permission_name) = LOWER(m.permission_name)
ON CONFLICT (role_id, permission_id) DO NOTHING;

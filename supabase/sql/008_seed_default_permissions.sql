-- =============================================================================
-- 008_seed_default_permissions.sql
-- Purpose: Idempotently seed canonical system permissions in public.permissions
-- =============================================================================

INSERT INTO public.permissions (permission_name, description)
VALUES
  ('dashboard', 'View sales dashboard overview and KPIs'),
  ('pos', 'Operate Smart POS checkout, receipts, and quick sale'),
  ('inventory', 'Manage products, stock quantities, CSV import, and minimum stock alerts'),
  ('discounts', 'Review discount approvals and manage promo codes'),
  ('reports', 'Access financial reports, P&L statements, expenses, and exports'),
  ('branches', 'Create and manage store branches'),
  ('crm', 'Manage customers, loyalty tiers, and purchase history'),
  ('credit', 'Manage customer credit/deni balances and repayments'),
  ('distribution', 'Manage suppliers, restock dispatches, and delivery routes'),
  ('staff', 'Create staff accounts, reset passwords, and manage roles/permissions'),
  ('audit', 'View security audit logs and sensitive operation history'),
  ('projects', 'Manage client projects and recurring billing'),
  ('aiDocs', 'Manage grounded business knowledge documents'),
  ('sync', 'Inspect and trigger offline IndexedDB synchronization'),
  ('sms', 'Send bulk customer SMS campaigns and alerts'),
  ('aiAdvisor', 'Access AI business advisory analytics'),
  ('settings', 'Manage business settings, tax rates, currency, and integrations')
ON CONFLICT (permission_name) DO UPDATE
SET description = EXCLUDED.description;

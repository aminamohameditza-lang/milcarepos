import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeCanonicalRole,
  formatDisplayRole,
  resolveAccountTypeForRole,
  resolveLandingTabForRole,
  validateCreateStaffPayload,
  validateUpdateStaffPayload,
  validateDeactivateStaffPayload,
  validateResetPasswordPayload,
  verifyCallerSuperAdminFromRecords,
} from './staffAuthBackend.ts';

test('normalizeCanonicalRole maps all 6 roles and display aliases cleanly', () => {
  assert.equal(normalizeCanonicalRole('super_admin'), 'super_admin');
  assert.equal(normalizeCanonicalRole('Super Administrator'), 'super_admin');
  assert.equal(normalizeCanonicalRole('owner'), 'super_admin');
  assert.equal(normalizeCanonicalRole('Branch Manager'), 'manager');
  assert.equal(normalizeCanonicalRole('manager'), 'manager');
  assert.equal(normalizeCanonicalRole('Cashier'), 'cashier');
  assert.equal(normalizeCanonicalRole('Accountant'), 'accountant');
  assert.equal(normalizeCanonicalRole('Store Keeper'), 'storekeeper');
  assert.equal(normalizeCanonicalRole('storekeeper'), 'storekeeper');
  assert.equal(normalizeCanonicalRole('Sales Person'), 'salesperson');
  assert.equal(normalizeCanonicalRole('salesperson'), 'salesperson');
  // Unknown roles fail closed to least-privilege cashier
  assert.equal(normalizeCanonicalRole('unknown_role'), 'cashier');
});

test('resolveLandingTabForRole routes each role to its proper workspace module', () => {
  assert.equal(resolveLandingTabForRole('super_admin', ['dashboard', 'staff']), 'dashboard');
  assert.equal(resolveLandingTabForRole('cashier', ['dashboard', 'pos', 'sync']), 'pos');
  assert.equal(resolveLandingTabForRole('storekeeper', ['dashboard', 'inventory', 'sync']), 'inventory');
  assert.equal(resolveLandingTabForRole('accountant', ['dashboard', 'reports', 'credit']), 'reports');
  assert.equal(resolveLandingTabForRole('salesperson', ['dashboard', 'pos', 'crm']), 'pos');
  assert.equal(resolveLandingTabForRole('salesperson', ['dashboard', 'crm']), 'crm');
  assert.equal(resolveLandingTabForRole('manager', ['dashboard', 'pos', 'reports']), 'dashboard');
  assert.equal(formatDisplayRole('storekeeper'), 'Store Keeper');
  assert.equal(resolveAccountTypeForRole('cashier', false), 'staff');
  assert.equal(resolveAccountTypeForRole('super_admin', false), 'super_admin');
});

test('validateCreateStaffPayload validates required fields, password length, and normalizes roles/permissions', () => {
  const missing = validateCreateStaffPayload({ fullName: 'A', email: 'bad', password: '123' });
  assert.equal(missing.valid, false);

  const ok = validateCreateStaffPayload({
    fullName: 'Neema Kassim',
    email: '  NEEMA@MilecarePOS.co.tz ',
    password: 'Password123!',
    phone: '+255700111222',
    role: 'Cashier',
    permissions: ['dashboard', 'pos', 'sync'],
  });
  assert.equal(ok.valid, true);
  if (ok.valid) {
    assert.equal(ok.data.email, 'neema@milecarepos.co.tz');
    assert.equal(ok.data.canonicalRole, 'cashier');
    assert.equal(ok.data.displayRole, 'Cashier');
    assert.deepEqual(ok.data.permissions, ['dashboard', 'pos', 'sync']);
    assert.equal(ok.data.accountStatus, 'active');
  }
});

test('validateUpdateStaffPayload, validateDeactivateStaffPayload, and validateResetPasswordPayload enforce constraints', () => {
  assert.equal(validateUpdateStaffPayload({}).valid, false);
  const up = validateUpdateStaffPayload({ userId: 'u-1', role: 'Accountant', salary: 750000 });
  assert.equal(up.valid, true);
  if (up.valid) {
    assert.equal(up.data.canonicalRole, 'accountant');
    assert.equal(up.data.salary, 750000);
  }

  assert.equal(validateDeactivateStaffPayload({}).valid, false);
  const deact = validateDeactivateStaffPayload({ userId: 'u-1', status: 'suspended' });
  assert.equal(deact.valid, true);
  if (deact.valid) {
    assert.equal(deact.data.accountStatus, 'suspended');
  }

  assert.equal(validateResetPasswordPayload({ userId: 'u-1', newPassword: '123' }).valid, false);
  assert.equal(validateResetPasswordPayload({ userId: 'u-1', newPassword: 'NewStrongPassword!' }).valid, true);
});

test('verifyCallerSuperAdminFromRecords rejects staff, inactive admins, or missing business_id', () => {
  const cashierRes = verifyCallerSuperAdminFromRecords({
    callerUserId: 'u-cashier',
    callerEmail: 'cashier@shop.co.tz',
    profile: { id: 'u-cashier', business_id: 'biz-1', role_id: 'cashier', account_status: 'active' },
  });
  assert.equal(cashierRes.authorized, false);

  const inactiveAdmin = verifyCallerSuperAdminFromRecords({
    callerUserId: 'u-admin',
    callerEmail: 'owner@shop.co.tz',
    profile: { id: 'u-admin', business_id: 'biz-1', role_id: 'super_admin', account_status: 'inactive' },
  });
  assert.equal(inactiveAdmin.authorized, false);

  const noBusiness = verifyCallerSuperAdminFromRecords({
    callerUserId: 'u-admin',
    callerEmail: 'owner@shop.co.tz',
    profile: { id: 'u-admin', business_id: null, role_id: 'super_admin', account_status: 'active' },
  });
  assert.equal(noBusiness.authorized, false);

  const validOwner = verifyCallerSuperAdminFromRecords({
    callerUserId: 'u-owner',
    callerEmail: 'owner@shop.co.tz',
    profile: { id: 'u-owner', business_id: 'biz-uuid-123', role_id: 'role-uuid', role_name: 'super_admin', account_status: 'active' },
    ownedBusinessId: 'biz-uuid-123',
  });
  assert.equal(validOwner.authorized, true);
  if (validOwner.authorized) {
    assert.equal(validOwner.businessId, 'biz-uuid-123');
    assert.equal(validOwner.callerRole, 'super_admin');
  }
});

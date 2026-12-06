import test from 'node:test';
import assert from 'node:assert/strict';

interface StaffPayload {
  name?: string;
  email?: string;
  password?: string;
  role?: string;
  businessId?: string;
}

function validateStaffEdgeRequest(payload: StaffPayload): { valid: boolean; error?: string } {
  const name = (payload.name || '').trim();
  const email = (payload.email || '').trim().toLowerCase();
  const password = payload.password || '';

  if (!name) return { valid: false, error: 'Full name is required' };
  if (!email || !email.includes('@')) return { valid: false, error: 'Valid email is required' };
  if (!password || password.length < 6) return { valid: false, error: 'Password must be at least 6 characters' };

  return { valid: true };
}

function verifyCallerIsSuperAdmin(caller: {
  email?: string;
  role?: string;
  isOwner?: boolean;
}): boolean {
  const email = (caller.email || '').toLowerCase().trim();
  const role = (caller.role || '').toLowerCase().trim();

  if (email === 'admin@milecarepos.com') return true;
  if (role.includes('super') || role.includes('admin') || role.includes('owner')) return true;
  if (caller.isOwner) return true;

  return false;
}

function buildStaffProfileRecord(params: {
  userId: string;
  name: string;
  email: string;
  phone?: string;
  requesterBusinessId: string;
  role: string;
  status?: string;
}) {
  return {
    id: params.userId,
    full_name: params.name.trim(),
    email: params.email.trim().toLowerCase(),
    phone: params.phone?.trim() || '',
    business_id: params.requesterBusinessId.trim(),
    role_id: params.role.trim(),
    account_status: params.status || 'active',
  };
}

test('validateStaffEdgeRequest rejects missing or weak credentials', () => {
  assert.equal(validateStaffEdgeRequest({}).valid, false);
  assert.equal(validateStaffEdgeRequest({ name: 'Amina', email: 'invalid', password: '123' }).valid, false);
  assert.equal(validateStaffEdgeRequest({ name: 'Amina', email: 'amina@dukakuu.co.tz', password: 'short' }).valid, false);
  assert.equal(validateStaffEdgeRequest({ name: 'Amina', email: 'amina@dukakuu.co.tz', password: 'SecurePass123!' }).valid, true);
});

test('verifyCallerIsSuperAdmin enforces Super Administrator permissions', () => {
  assert.equal(verifyCallerIsSuperAdmin({ email: 'admin@milecarepos.com' }), true);
  assert.equal(verifyCallerIsSuperAdmin({ role: 'Super Administrator' }), true);
  assert.equal(verifyCallerIsSuperAdmin({ role: 'owner' }), true);
  assert.equal(verifyCallerIsSuperAdmin({ role: 'Cashier' }), false);
  assert.equal(verifyCallerIsSuperAdmin({ role: 'Storekeeper' }), false);
});

test('buildStaffProfileRecord associates user with requester business_id in profiles', () => {
  const profile = buildStaffProfileRecord({
    userId: 'uuid-1234',
    name: 'Juma Selemani',
    email: 'juma@store.co.tz',
    phone: '+255 712 345 678',
    requesterBusinessId: 'biz-8899',
    role: 'Cashier',
  });

  assert.equal(profile.id, 'uuid-1234');
  assert.equal(profile.full_name, 'Juma Selemani');
  assert.equal(profile.email, 'juma@store.co.tz');
  assert.equal(profile.business_id, 'biz-8899');
  assert.equal(profile.role_id, 'Cashier');
  assert.equal(profile.account_status, 'active');
});

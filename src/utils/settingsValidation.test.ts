import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateAndBuildTenantUpdate,
  hasTenantDraftChanges,
  validateProductDraft,
  validateCustomerDraft,
  validateEmployeeDraft,
  validateExpenseDraft,
} from './settingsValidation.ts';
import type { Tenant } from '../types';

const baseTenant: Tenant = {
  id: 't-1',
  name: 'milemarket',
  slug: 'milemarket',
  businessType: 'retail',
  currency: 'TZS',
  taxRate: 18,
  language: 'en',
  phone: '+255 712 345 678',
  email: 'info@milemarket.co.tz',
  address: 'Samora Avenue, Dar es Salaam',
  subscriptionPlan: 'professional',
  createdAt: '2026-12-01T00:00:00.000Z',
};

test('validateAndBuildTenantUpdate normalizes valid draft and updates slug', () => {
  const result = validateAndBuildTenantUpdate(baseTenant, {
    name: '  Milemarket Pro Hub  ',
    currency: 'KES',
    taxRate: '16',
    phone: ' +254 700 111 222 ',
    email: ' owner@milemarket.co.ke ',
    address: ' Moi Avenue, Nairobi ',
  });

  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.tenant.name, 'Milemarket Pro Hub');
    assert.equal(result.tenant.slug, 'milemarket-pro-hub');
    assert.equal(result.tenant.currency, 'KES');
    assert.equal(result.tenant.taxRate, 16);
    assert.equal(result.tenant.phone, '+254 700 111 222');
    assert.equal(result.tenant.email, 'owner@milemarket.co.ke');
    assert.equal(result.tenant.address, 'Moi Avenue, Nairobi');
  }
});

test('validateAndBuildTenantUpdate rejects empty name, invalid email, and out-of-range tax', () => {
  const result = validateAndBuildTenantUpdate(baseTenant, {
    name: '   ',
    currency: 'TZS',
    taxRate: 150,
    phone: '+255 712 345 678',
    email: 'not-an-email',
    address: 'Dar es Salaam',
  });

  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.ok(result.fieldErrors.name);
    assert.ok(result.fieldErrors.taxRate);
    assert.ok(result.fieldErrors.email);
  }
});

test('hasTenantDraftChanges detects dirty and clean states accurately', () => {
  assert.equal(
    hasTenantDraftChanges(baseTenant, {
      name: 'milemarket',
      currency: 'TZS',
      taxRate: 18,
      phone: '+255 712 345 678',
      email: 'info@milemarket.co.tz',
      address: 'Samora Avenue, Dar es Salaam',
    }),
    false
  );

  assert.equal(
    hasTenantDraftChanges(baseTenant, {
      name: 'milemarket Updated',
      currency: 'TZS',
      taxRate: 18,
      phone: '+255 712 345 678',
      email: 'info@milemarket.co.tz',
      address: 'Samora Avenue, Dar es Salaam',
    }),
    true
  );
});

test('modal save validators return clear errors for invalid payloads', () => {
  assert.equal(validateProductDraft({ name: '', sku: 'SKU-1', price: 100, costPrice: 50, stock: 5 }).ok, false);
  assert.equal(validateProductDraft({ name: 'Sugar', sku: 'SKU-1', price: 100, costPrice: 50, stock: 5 }).ok, true);

  assert.equal(validateCustomerDraft({ name: 'Ali', phone: '' }).ok, false);
  assert.equal(validateCustomerDraft({ name: 'Ali', phone: '+255700', email: 'bad' }).ok, false);
  assert.equal(validateCustomerDraft({ name: 'Ali', phone: '+255700', email: 'ali@test.com' }).ok, true);

  assert.equal(validateEmployeeDraft({ name: 'Neema', position: '', salary: 100 }).ok, false);
  assert.equal(validateEmployeeDraft({ name: 'Neema', position: 'Cashier', salary: 100 }).ok, true);

  assert.equal(validateExpenseDraft({ category: 'Rent', description: 'Monthly', amount: 0 }).ok, false);
  assert.equal(validateExpenseDraft({ category: 'Rent', description: 'Monthly', amount: 50000 }).ok, true);
});

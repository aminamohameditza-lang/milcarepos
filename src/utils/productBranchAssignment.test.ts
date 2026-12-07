import test from 'node:test';
import assert from 'node:assert/strict';
import type { Branch, Product } from '../types';
import {
  assignProductToBranch,
  getBranchDisplayName,
  resolveProductBranchId,
} from './productBranchAssignment.ts';

const branches: Branch[] = [
  {
    id: 'b-1',
    tenantId: 't-1',
    name: 'Kariakoo Main Branch',
    location: 'Dar es Salaam',
    managerName: 'Juma Ally',
    phone: '+255713111222',
  },
  {
    id: 'b-2',
    tenantId: 't-1',
    name: 'Mbezi Beach Branch',
    location: 'Dar es Salaam',
    managerName: 'Aisha Rashid',
    phone: '+255714333444',
  },
];

const sampleProduct: Product = {
  id: 'p-1',
  tenantId: 't-1',
  branchId: 'b-1',
  name: 'Mchele wa Mbeya (5kg)',
  sku: 'MC-001',
  category: 'Food & Groceries',
  price: 15000,
  costPrice: 12000,
  stock: 45,
  minStockAlert: 10,
  unit: 'Bag',
};

test('resolveProductBranchId selects valid selected/filter branch and falls back cleanly', () => {
  assert.equal(
    resolveProductBranchId({
      selectedBranchId: 'b-2',
      currentBranchFilter: 'b-1',
      branches,
    }),
    'b-2'
  );

  assert.equal(
    resolveProductBranchId({
      selectedBranchId: '',
      currentBranchFilter: 'b-2',
      branches,
    }),
    'b-2'
  );

  assert.equal(
    resolveProductBranchId({
      selectedBranchId: 'all',
      currentBranchFilter: 'all',
      branches,
    }),
    'b-1'
  );

  assert.equal(
    resolveProductBranchId({
      selectedBranchId: 'non-existent',
      currentBranchFilter: 'all',
      branches,
    }),
    'b-1'
  );
});

test('getBranchDisplayName returns human-readable branch names', () => {
  assert.equal(getBranchDisplayName('b-1', branches), 'Kariakoo Main Branch');
  assert.equal(getBranchDisplayName('b-2', branches), 'Mbezi Beach Branch');
  assert.equal(getBranchDisplayName('', branches), 'Unassigned Branch');
});

test('assignProductToBranch validates target branch and updates product branchId', () => {
  const invalid = assignProductToBranch(sampleProduct, 'all', branches);
  assert.equal(invalid.ok, false);

  const unknown = assignProductToBranch(sampleProduct, 'b-999', branches);
  assert.equal(unknown.ok, false);

  const reassigned = assignProductToBranch(sampleProduct, 'b-2', branches);
  assert.equal(reassigned.ok, true);
  if (reassigned.ok) {
    assert.equal(reassigned.product.branchId, 'b-2');
    assert.equal(reassigned.branchName, 'Mbezi Beach Branch');
    assert.ok(reassigned.product.updatedAt);
  }
});

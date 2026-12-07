import test from 'node:test';
import assert from 'node:assert/strict';
import { validateBranchInput, handleHeadquartersToggle } from './branchManagement';
import { Branch } from '../types';

test('validateBranchInput validates required name and location', () => {
  const validResult = validateBranchInput({ name: 'Kariakoo Main', location: 'Dar es Salaam' });
  assert.equal(validResult.valid, true);
  assert.equal(validResult.normalizedName, 'Kariakoo Main');

  const invalidResult = validateBranchInput({ name: '', location: 'Dar' });
  assert.equal(invalidResult.valid, false);
  assert.equal(Boolean(invalidResult.error), true);
});

test('handleHeadquartersToggle sets single headquarters and unsets others', () => {
  const branches: Branch[] = [
    { id: 'b1', tenantId: 't1', name: 'B1', location: 'L1', managerName: 'M1', phone: '1', isHeadquarters: true },
    { id: 'b2', tenantId: 't1', name: 'B2', location: 'L2', managerName: 'M2', phone: '2', isHeadquarters: false },
  ];

  const updated = handleHeadquartersToggle(branches, 'b2', true);
  assert.equal(updated.find((b) => b.id === 'b1')?.isHeadquarters, false);
  assert.equal(updated.find((b) => b.id === 'b2')?.isHeadquarters, true);
});

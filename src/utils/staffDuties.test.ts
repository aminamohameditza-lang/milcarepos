import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getDefaultDutiesForRole,
  resolveEmployeeDuties,
  addDutyToList,
  removeDutyFromList,
  toggleDutyInList,
  addCustomDuty,
  removeCustomDuty,
  ALL_MODULE_DUTY_IDS,
} from './staffDuties';

test('getDefaultDutiesForRole returns role-appropriate defaults', () => {
  assert.deepEqual(getDefaultDutiesForRole('Cashier'), ['dashboard', 'pos', 'sync']);
  assert.deepEqual(getDefaultDutiesForRole('Store Keeper'), ['dashboard', 'inventory', 'sync']);
  assert.deepEqual(getDefaultDutiesForRole('General Manager'), ALL_MODULE_DUTY_IDS);
});

test('resolveEmployeeDuties prefers explicit duties added by Super Admin over role defaults', () => {
  const customized = resolveEmployeeDuties({
    position: 'Cashier',
    duties: ['dashboard', 'pos', 'inventory', 'discounts', 'crm'],
  });
  assert.deepEqual(customized, ['dashboard', 'pos', 'inventory', 'discounts', 'crm']);

  const fallback = resolveEmployeeDuties({ position: 'Store Keeper' });
  assert.deepEqual(fallback, ['dashboard', 'inventory', 'sync']);
});

test('addDutyToList, removeDutyFromList, and toggleDutyInList manage module duties without duplicates', () => {
  let list = ['dashboard', 'pos'];
  list = addDutyToList(list, 'pos');
  assert.deepEqual(list, ['dashboard', 'pos']);

  list = addDutyToList(list, 'discounts');
  assert.deepEqual(list, ['dashboard', 'pos', 'discounts']);

  list = toggleDutyInList(list, 'crm');
  assert.deepEqual(list, ['dashboard', 'pos', 'discounts', 'crm']);

  list = removeDutyFromList(list, 'discounts');
  assert.deepEqual(list, ['dashboard', 'pos', 'crm']);
});

test('addCustomDuty normalizes text and prevents case-insensitive duplicates', () => {
  let custom: string[] = [];
  custom = addCustomDuty(custom, '  Evening   Vault Reconciliation  ');
  custom = addCustomDuty(custom, 'evening vault reconciliation');
  custom = addCustomDuty(custom, 'A');
  assert.deepEqual(custom, ['Evening Vault Reconciliation']);

  custom = addCustomDuty(custom, 'Supplier Delivery Sign-Off');
  assert.equal(custom.length, 2);

  custom = removeCustomDuty(custom, 'Evening Vault Reconciliation');
  assert.deepEqual(custom, ['Supplier Delivery Sign-Off']);
});

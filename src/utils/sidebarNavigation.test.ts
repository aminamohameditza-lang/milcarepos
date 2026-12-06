import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getSidebarTranslations,
  formatStaffBadge,
  SIDEBAR_TRANSLATIONS,
} from './sidebarNavigation';

test('getSidebarTranslations returns accurate English translations', () => {
  const en = getSidebarTranslations('en');
  assert.equal(en.dashboard, 'Dashboard');
  assert.equal(en.pos, 'Smart POS');
  assert.equal(en.inventory, 'Products & Inventory');
  assert.equal(en.discounts, 'Discount Approvals');
  assert.equal(en.reports, 'Reports');
  assert.equal(en.branches, 'Branches');
  assert.equal(en.crm, 'Customers');
  assert.equal(en.credit, 'Credit / Deni');
  assert.equal(en.distribution, 'Distribution & Suppliers');
  assert.equal(en.staff, 'Staffs');
  assert.equal(en.myProfile, 'My Profile');
  assert.equal(en.exit, 'Exit');
});

test('getSidebarTranslations returns accurate Swahili translations', () => {
  const sw = getSidebarTranslations('sw');
  assert.equal(sw.dashboard, 'Dashibodi');
  assert.equal(sw.inventory, 'Bidhaa na Ghala');
  assert.equal(sw.discounts, 'Idhini za Punguzo');
  assert.equal(sw.reports, 'Ripoti');
  assert.equal(sw.branches, 'Matawi');
  assert.equal(sw.crm, 'Wateja');
  assert.equal(sw.credit, 'Mikopo na Madeni');
  assert.equal(sw.distribution, 'Usambazaji na Wasambazaji');
  assert.equal(sw.staff, 'Wafanyakazi');
  assert.equal(sw.myProfile, 'Wasifu Wangu');
  assert.equal(sw.exit, 'Toka');
});

test('formatStaffBadge formats numbers and handles undefined/null safely', () => {
  assert.equal(formatStaffBadge(0), '0');
  assert.equal(formatStaffBadge(4), '4');
  assert.equal(formatStaffBadge(12), '12');
  assert.equal(formatStaffBadge(undefined), '0');
  assert.equal(formatStaffBadge(-1), '0');
});

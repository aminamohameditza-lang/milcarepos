import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDiscountPreview,
  evaluateDiscountPolicy,
  summarizeDiscountRequests,
  validatePromoCodeForSubtotal,
} from './discountApprovals.ts';
import type { DiscountPolicy, DiscountRequest, PromoCode } from '../types/index.ts';

const basePolicy: DiscountPolicy = {
  tenantId: 't-1',
  cashierAutoMaxPercent: 5,
  managerMaxPercent: 15,
  minMarginPercent: 10,
  requireReasonAbovePercent: 5,
};

test('computeDiscountPreview handles percentage and fixed amounts with margin projection', () => {
  const pct = computeDiscountPreview(100000, 'percentage', 10, 75000);
  assert.equal(pct.discountAmount, 10000);
  assert.equal(pct.finalAmount, 90000);
  assert.equal(pct.discountPercent, 10);
  assert.equal(pct.projectedMarginPercent, 16.7);

  const fixed = computeDiscountPreview(50000, 'fixed', 75000);
  assert.equal(fixed.discountAmount, 50000);
  assert.equal(fixed.finalAmount, 0);
  assert.equal(fixed.discountPercent, 100);
});

test('evaluateDiscountPolicy enforces auto, manager, owner, and margin guard tiers', () => {
  assert.equal(evaluateDiscountPolicy(4, 20, basePolicy).tier, 'auto_approved');
  assert.equal(evaluateDiscountPolicy(12, 18, basePolicy).tier, 'manager_approval');

  const marginBreach = evaluateDiscountPolicy(8, 5, basePolicy);
  assert.equal(marginBreach.tier, 'owner_approval');
  assert.equal(marginBreach.belowMinMargin, true);
});

test('summarizeDiscountRequests aggregates counts, totals, and average approved percent', () => {
  const items: DiscountRequest[] = [
    {
      id: 'DA-1',
      tenantId: 't-1',
      branchId: 'b-1',
      customerName: 'Zainab',
      requestedBy: 'Neema',
      productOrScope: 'Cart',
      originalAmount: 100000,
      discountType: 'percentage',
      discountValue: 10,
      discountAmount: 10000,
      finalAmount: 90000,
      discountPercent: 10,
      reason: 'Bulk',
      status: 'pending',
      createdAt: '2026-12-05T00:00:00Z',
    },
    {
      id: 'DA-2',
      tenantId: 't-1',
      branchId: 'b-1',
      customerName: 'Sea Cliff',
      requestedBy: 'Juma',
      productOrScope: 'Wholesale',
      originalAmount: 200000,
      discountType: 'percentage',
      discountValue: 15,
      discountAmount: 30000,
      finalAmount: 170000,
      discountPercent: 15,
      reason: 'Contract',
      status: 'approved',
      createdAt: '2026-12-05T00:00:00Z',
    },
  ];

  const summary = summarizeDiscountRequests(items);
  assert.equal(summary.pendingCount, 1);
  assert.equal(summary.pendingSavingsTotal, 10000);
  assert.equal(summary.approvedCount, 1);
  assert.equal(summary.approvedSavingsTotal, 30000);
  assert.equal(summary.avgApprovedPercent, 15);
});

test('validatePromoCodeForSubtotal validates status, expiry, and minimum spend', () => {
  const promos: PromoCode[] = [
    {
      id: 'PR-1',
      tenantId: 't-1',
      code: 'VIP15',
      description: 'VIP 15% Off',
      discountType: 'percentage',
      discountValue: 15,
      minSpend: 50000,
      usageCount: 3,
      maxUses: 50,
      expiresAt: '2026-12-31',
      isActive: true,
    },
  ];

  const badSpend = validatePromoCodeForSubtotal('vip15', 20000, promos, new Date('2026-12-05'));
  assert.equal(badSpend.valid, false);

  const ok = validatePromoCodeForSubtotal('vip15', 100000, promos, new Date('2026-12-05'));
  assert.equal(ok.valid, true);
  assert.equal(ok.discountAmount, 15000);
});

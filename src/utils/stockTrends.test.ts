import test from 'node:test';
import assert from 'node:assert/strict';
import type { Order, Product, StockHistoryEntry } from '../types';
import { build30DayStockTrend } from './stockTrends';

const baseProduct: Product = {
  id: 'p-1',
  tenantId: 't-1',
  branchId: 'b-1',
  name: 'Mchele wa Mbeya (5kg)',
  sku: 'MC-001',
  category: 'Food & Groceries',
  price: 15000,
  costPrice: 12000,
  stock: 25,
  minStockAlert: 10,
  unit: 'Bag',
};

test('build30DayStockTrend returns 30 daily points anchored to current product stock', () => {
  const now = new Date(2026, 11, 6, 12, 0, 0);
  const summary = build30DayStockTrend({
    product: baseProduct,
    now,
  });

  assert.equal(summary.points.length, 30);
  assert.equal(summary.currentStock, 25);
  assert.equal(summary.points[29].stock, 25);
  assert.equal(summary.points[29].minThreshold, 10);
  assert.ok(summary.lowestStock30d <= summary.peakStock30d);
});

test('build30DayStockTrend incorporates recorded stock history entries and POS sales orders accurately', () => {
  const now = new Date(2026, 11, 6, 12, 0, 0);
  const historyEntries: StockHistoryEntry[] = [
    {
      id: 'sh-1',
      tenantId: 't-1',
      branchId: 'b-1',
      productId: 'p-1',
      previousStock: 8,
      newStock: 30,
      delta: 22,
      reason: 'restock',
      createdAt: '2026-12-04T10:00:00.000Z',
    },
  ];
  const orders: Order[] = [
    {
      id: 'ord-1',
      tenantId: 't-1',
      branchId: 'b-1',
      items: [{ productId: 'p-1', productName: 'Mchele', quantity: 5, unitPrice: 15000, total: 75000 }],
      subtotal: 75000,
      tax: 0,
      discount: 0,
      total: 75000,
      paymentMethod: 'cash',
      paymentStatus: 'paid',
      cashierName: 'Neema',
      createdAt: '2026-12-05T14:00:00.000Z',
    },
  ];

  const summary = build30DayStockTrend({
    product: baseProduct,
    historyEntries,
    orders,
    now,
  });

  const dec3 = summary.points.find((p) => p.dateIso === '2026-12-03');
  const dec4 = summary.points.find((p) => p.dateIso === '2026-12-04');
  const dec5 = summary.points.find((p) => p.dateIso === '2026-12-05');
  const dec6 = summary.points.find((p) => p.dateIso === '2026-12-06');

  assert.equal(dec3?.stock, 8);
  assert.equal(dec3?.isBelowThreshold, true);
  assert.equal(dec4?.stock, 30);
  assert.equal(dec5?.stock, 25);
  assert.equal(dec6?.stock, 25);
  assert.ok(summary.daysBelowThreshold >= 1);
});

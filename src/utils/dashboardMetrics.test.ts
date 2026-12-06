import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDashboardMetrics,
  getGreetingByHour,
  formatDashboardDate,
  DASHBOARD_THEMES,
} from './dashboardMetrics.ts';
import type { Order, Expense, Product } from '../types';

test('computeDashboardMetrics aggregates totals, month, today, and stock alerts cleanly', () => {
  const now = new Date('2026-12-05T14:00:00.000Z');
  const orders: Order[] = [
    {
      id: 'o1',
      tenantId: 't-1',
      branchId: 'b-1',
      items: [{ productId: 'p1', productName: 'Rice', quantity: 3, unitPrice: 10000, total: 30000 }],
      subtotal: 30000,
      tax: 0,
      discount: 0,
      total: 30000,
      paymentMethod: 'cash',
      paymentStatus: 'paid',
      cashierName: 'Neema',
      createdAt: '2026-12-05T09:00:00.000Z',
    },
    {
      id: 'o2',
      tenantId: 't-1',
      branchId: 'b-1',
      items: [{ productId: 'p2', productName: 'Sugar', quantity: 2, unitPrice: 5000, total: 10000 }],
      subtotal: 10000,
      tax: 0,
      discount: 0,
      total: 10000,
      paymentMethod: 'bank_transfer',
      paymentStatus: 'paid',
      cashierName: 'Neema',
      createdAt: '2026-12-02T09:00:00.000Z',
    },
  ];
  const expenses: Expense[] = [
    {
      id: 'e1',
      tenantId: 't-1',
      branchId: 'b-1',
      category: 'Rent',
      description: 'Store rent',
      amount: 10000,
      date: '2026-12-05',
      paidBy: 'Amina',
    },
  ];
  const products: Product[] = [
    {
      id: 'p1',
      tenantId: 't-1',
      branchId: 'b-1',
      name: 'Rice',
      sku: 'R1',
      category: 'Food',
      price: 10000,
      costPrice: 8000,
      stock: 4,
      minStockAlert: 5,
      unit: 'bag',
    },
    {
      id: 'p2',
      tenantId: 't-1',
      branchId: 'b-1',
      name: 'Sugar',
      sku: 'S1',
      category: 'Food',
      price: 5000,
      costPrice: 4000,
      stock: 20,
      minStockAlert: 5,
      unit: 'kg',
    },
  ];

  const metrics = computeDashboardMetrics({ orders, expenses, products, now });
  assert.equal(metrics.totalRevenue, 40000);
  assert.equal(metrics.thisMonthRevenue, 40000);
  assert.equal(metrics.todayRevenue, 30000);
  assert.equal(metrics.totalExpenses, 10000);
  assert.equal(metrics.netProfit, 30000);
  assert.equal(metrics.todayProfit, 20000);
  assert.equal(metrics.marginPercentage, '75.0%');
  assert.equal(metrics.posCount, 1);
  assert.equal(metrics.manualCount, 1);
  assert.equal(metrics.unitsSold, 5);
  assert.equal(metrics.lowStockCount, 1);
});

test('getGreetingByHour and formatDashboardDate return expected localized strings', () => {
  assert.equal(getGreetingByHour(9, 'en'), 'Good morning');
  assert.equal(getGreetingByHour(14, 'en'), 'Good afternoon');
  assert.equal(getGreetingByHour(19, 'en'), 'Good evening');
  assert.equal(getGreetingByHour(19, 'sw'), 'Habari za jioni');

  const d = new Date(2026, 11, 1); // Dec 1, 2026 local
  assert.equal(formatDashboardDate(d, 'en'), 'Tuesday, December 1st 2026');
  assert.ok(Object.keys(DASHBOARD_THEMES).includes('green'));
});

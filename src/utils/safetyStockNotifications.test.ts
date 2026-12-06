import test from 'node:test';
import assert from 'node:assert/strict';
import { Product, Branch } from '../types';
import {
  classifyStockSeverity,
  isProductBelowSafetyStock,
  calculateSuggestedReorder,
  analyzeSafetyStock,
  filterSafetyStockAlerts,
  computeRestockedProduct,
  generateSafetyStockCsv,
} from './safetyStockNotifications';

const mockBranches: Branch[] = [
  { id: 'b-1', tenantId: 't-1', name: 'Kariakoo Main Branch', location: 'Kariakoo', managerName: 'Baraka', phone: '+255712000001' },
  { id: 'b-2', tenantId: 't-1', name: 'Mbezi Beach Branch', location: 'Mbezi', managerName: 'Neema', phone: '+255712000002' },
];

const mockProducts: Product[] = [
  // b-1: Safe
  { id: 'p-1', tenantId: 't-1', branchId: 'b-1', name: 'Mchele 5kg', sku: 'MC-1', category: 'Chakula', price: 15000, costPrice: 12000, stock: 45, minStockAlert: 10, unit: 'bag' },
  // b-1: Low (stock 8, safety 15) -> deficit 7
  { id: 'p-2', tenantId: 't-1', branchId: 'b-1', name: 'Sukari 1kg', sku: 'SU-2', category: 'Chakula', price: 3200, costPrice: 2800, stock: 8, minStockAlert: 15, unit: 'kg' },
  // b-2: Critical (stock 2, safety 10) -> deficit 8
  { id: 'p-3', tenantId: 't-1', branchId: 'b-2', name: 'Mafuta 3L', sku: 'MF-3', category: 'Mafuta', price: 18000, costPrice: 15000, stock: 2, minStockAlert: 10, unit: 'bottle' },
  // b-2: Out of stock (stock 0, safety 8) -> deficit 8
  { id: 'p-4', tenantId: 't-1', branchId: 'b-2', name: 'Sabuni ya Unga', sku: 'SB-4', category: 'Usafi', price: 5000, costPrice: 4000, stock: 0, minStockAlert: 8, unit: 'box' },
];

test('classifyStockSeverity classifies out_of_stock, critical, and low accurately', () => {
  assert.equal(classifyStockSeverity(0, 10), 'out_of_stock');
  assert.equal(classifyStockSeverity(-2, 10), 'out_of_stock');
  assert.equal(classifyStockSeverity(4, 10), 'critical'); // <= half threshold (5)
  assert.equal(classifyStockSeverity(8, 10), 'low'); // > 5 and <= 10
});

test('isProductBelowSafetyStock detects stock at or below safety stock threshold', () => {
  assert.equal(isProductBelowSafetyStock(mockProducts[0]), false); // 45 > 10
  assert.equal(isProductBelowSafetyStock(mockProducts[1]), true); // 8 <= 15
  assert.equal(isProductBelowSafetyStock(mockProducts[2]), true); // 2 <= 10
  assert.equal(isProductBelowSafetyStock(mockProducts[3]), true); // 0 <= 8
});

test('calculateSuggestedReorder returns reasonable reorder amounts in multiples of 5', () => {
  const reorder = calculateSuggestedReorder(8, 15);
  assert.ok(reorder >= 15);
  assert.equal(reorder % 5, 0);

  const reorderZero = calculateSuggestedReorder(0, 10);
  assert.ok(reorderZero >= 20);
});

test('analyzeSafetyStock detects and ranks alerts across multiple branches', () => {
  const summary = analyzeSafetyStock(mockProducts, mockBranches);

  assert.equal(summary.totalAlerts, 3);
  assert.equal(summary.outOfStockCount, 1); // p-4
  assert.equal(summary.criticalCount, 1); // p-3
  assert.equal(summary.lowStockCount, 1); // p-2

  // Check order: out_of_stock first, then critical, then low
  assert.equal(summary.alerts[0].product.id, 'p-4');
  assert.equal(summary.alerts[0].severity, 'out_of_stock');
  assert.equal(summary.alerts[0].branchName, 'Mbezi Beach Branch');

  assert.equal(summary.alerts[1].product.id, 'p-3');
  assert.equal(summary.alerts[1].severity, 'critical');

  assert.equal(summary.alerts[2].product.id, 'p-2');
  assert.equal(summary.alerts[2].severity, 'low');
  assert.equal(summary.alerts[2].branchName, 'Kariakoo Main Branch');

  // Check branch breakdowns
  const b1 = summary.branchBreakdown.find((b) => b.branchId === 'b-1');
  const b2 = summary.branchBreakdown.find((b) => b.branchId === 'b-2');
  assert.equal(b1?.alertCount, 1);
  assert.equal(b2?.alertCount, 2);
  assert.equal(b2?.outOfStockCount, 1);
});

test('filterSafetyStockAlerts filters by branch, severity, and text search', () => {
  const summary = analyzeSafetyStock(mockProducts, mockBranches);

  // Filter by branch
  const b1Alerts = filterSafetyStockAlerts(summary.alerts, { branchId: 'b-1' });
  assert.equal(b1Alerts.length, 1);
  assert.equal(b1Alerts[0].product.name, 'Sukari 1kg');

  // Filter by severity
  const outOfStockAlerts = filterSafetyStockAlerts(summary.alerts, { severity: 'out_of_stock' });
  assert.equal(outOfStockAlerts.length, 1);
  assert.equal(outOfStockAlerts[0].product.sku, 'SB-4');

  // Filter by text search
  const searched = filterSafetyStockAlerts(summary.alerts, { searchQuery: 'mafuta' });
  assert.equal(searched.length, 1);
  assert.equal(searched[0].product.name, 'Mafuta 3L');
});

test('computeRestockedProduct increments stock without modifying other attributes', () => {
  const original = mockProducts[1];
  const restocked = computeRestockedProduct(original, 15);
  assert.equal(restocked.stock, 23);
  assert.equal(restocked.id, original.id);
  assert.equal(restocked.name, original.name);
});

test('generateSafetyStockCsv creates valid CSV string with headers and product rows', () => {
  const summary = analyzeSafetyStock(mockProducts, mockBranches);
  const csv = generateSafetyStockCsv(summary.alerts, 'milemarket');
  assert.ok(csv.includes('# Safety Stock Alerts Export - milemarket'));
  assert.ok(csv.includes('Product Name,SKU,Category,Branch,Current Stock,Safety Level,Deficit,Severity,Suggested Reorder'));
  assert.ok(csv.includes('Sukari 1kg'));
  assert.ok(csv.includes('Sabuni ya Unga'));
});

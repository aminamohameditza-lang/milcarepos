import test from 'node:test';
import assert from 'node:assert/strict';
import type { Product } from '../types';
import {
  INVENTORY_CSV_TEMPLATE_HEADERS,
  generateInventoryCsvTemplate,
  exportInventoryProductsToCsv,
  parseCsvText,
  planInventoryCsvImport,
} from './inventoryCsv';

const existingProducts: Product[] = [
  {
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
    barcode: '6201002938105',
    barcodeFormat: 'EAN13',
    qrCodeId: 'MCP-QR-P1',
  },
  {
    id: 'p-2',
    tenantId: 't-1',
    branchId: 'b-1',
    name: 'Sukari ya Kwanza (1kg)',
    sku: 'SU-002',
    category: 'Food & Groceries',
    price: 3200,
    costPrice: 2800,
    stock: 8,
    minStockAlert: 15,
    unit: 'Kg',
    barcode: '6201002938204',
    barcodeFormat: 'EAN13',
    qrCodeId: 'MCP-QR-P2',
  },
];

test('generateInventoryCsvTemplate includes all standard headers and parseable sample rows', () => {
  const csv = generateInventoryCsvTemplate(existingProducts);
  const parsed = parseCsvText(csv);

  assert.ok(parsed.length >= 3);
  assert.deepEqual(parsed[0], [...INVENTORY_CSV_TEMPLATE_HEADERS]);
  assert.equal(parsed[1][0], 'MC-001');
});

test('parseCsvText handles BOM, quoted commas, escaped quotes, and CRLF', () => {
  const raw = '\uFEFFsku,name,description\r\n"SKU-1","Coffee, ""Special"" Blend","Line item"\r\nSKU-2,Tea,Simple\r\n';
  const rows = parseCsvText(raw);
  assert.equal(rows.length, 3);
  assert.equal(rows[1][0], 'SKU-1');
  assert.equal(rows[1][1], 'Coffee, "Special" Blend');
  assert.equal(rows[2][1], 'Tea');
});

test('planInventoryCsvImport bulk creates new products and replaces existing stock levels', () => {
  const csv = [
    'sku,name,category,price,cost_price,stock,min_stock_level,unit,supplier',
    'MC-001,,,,,60,12,,',
    'NEW-009,Chai Tangawizi,Beverages & Drinks,5500,4000,25,8,Pack,Coastal Bottlers',
  ].join('\n');

  const plan = planInventoryCsvImport({
    csvText: csv,
    existingProducts,
    tenantId: 't-1',
    branchId: 'b-1',
    stockMode: 'replace',
  });

  assert.equal(plan.ok, true);
  assert.equal(plan.summary.toUpdate, 1);
  assert.equal(plan.summary.toCreate, 1);
  assert.equal(plan.summary.errors, 0);

  const updated = plan.validProducts.find((p) => p.sku === 'MC-001');
  assert.ok(updated);
  assert.equal(updated.name, 'Mchele wa Mbeya (5kg)');
  assert.equal(updated.stock, 60);
  assert.equal(updated.minStockAlert, 12);

  const created = plan.validProducts.find((p) => p.sku === 'NEW-009');
  assert.ok(created);
  assert.equal(created.stock, 25);
  assert.equal(created.minStockAlert, 8);
  assert.ok(created.barcode && created.barcode.length === 13);
  assert.ok(created.qrCodeId);
});

test('planInventoryCsvImport supports add stock mode for shipment updates', () => {
  const csv = 'sku,stock\nSU-002,20';
  const plan = planInventoryCsvImport({
    csvText: csv,
    existingProducts,
    tenantId: 't-1',
    branchId: 'b-1',
    stockMode: 'add',
  });

  assert.equal(plan.ok, true);
  assert.equal(plan.summary.toUpdate, 1);
  assert.equal(plan.validProducts[0].stock, 28);
});

test('planInventoryCsvImport flags invalid rows with clear error messages', () => {
  const csv = [
    'sku,name,price,stock,min_stock_level',
    'BAD-1,,1000,10,5',
    'BAD-2,Valid Name,-50,10,5',
    'OK-1,Good Item,4500,12,3',
  ].join('\n');

  const plan = planInventoryCsvImport({
    csvText: csv,
    existingProducts,
    tenantId: 't-1',
    branchId: 'b-1',
  });

  assert.equal(plan.ok, false);
  assert.equal(plan.summary.errors, 2);
  assert.equal(plan.summary.toCreate, 1);
  assert.equal(plan.rows[0].action, 'error');
  assert.equal(plan.rows[1].action, 'error');
  assert.equal(plan.rows[2].action, 'create');
});

test('exportInventoryProductsToCsv round-trips through planInventoryCsvImport cleanly', () => {
  const exported = exportInventoryProductsToCsv(existingProducts);
  const plan = planInventoryCsvImport({
    csvText: exported,
    existingProducts,
    tenantId: 't-1',
    branchId: 'b-1',
    stockMode: 'replace',
  });
  assert.equal(plan.ok, true);
  assert.equal(plan.summary.toUpdate, 2);
  assert.equal(plan.summary.errors, 0);
});

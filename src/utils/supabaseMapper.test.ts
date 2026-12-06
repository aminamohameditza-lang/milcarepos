import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeSupabaseUrl,
  validateSupabaseConfig,
  buildProductPhotoStoragePath,
  mapProductToRow,
  mapRowToProduct,
  mapOrderToRow,
  mapRowToOrder,
  mapTenantToRow,
  mapRowToTenant,
  mapEmployeeToRow,
  mapRowToEmployee,
} from './supabaseMapper.ts';
import type { Product, Order, Tenant, Employee } from '../types/index.ts';

test('validateSupabaseConfig normalizes URLs and validates Supabase credentials', () => {
  assert.equal(normalizeSupabaseUrl('https://demo.supabase.co/// '), 'https://demo.supabase.co');

  const missing = validateSupabaseConfig('', 'anon-key-123456789012345');
  assert.equal(missing.valid, false);

  const invalidProto = validateSupabaseConfig('http://demo.supabase.co', 'anon-key-123456789012345');
  assert.equal(invalidProto.valid, false);

  const validLocal = validateSupabaseConfig('http://127.0.0.1:54321/', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.test');
  assert.equal(validLocal.valid, true);
  assert.equal(validLocal.normalizedUrl, 'http://127.0.0.1:54321');

  const validProd = validateSupabaseConfig('https://abcxyz.supabase.co/', 'sb_publishable_12345678901234567890');
  assert.equal(validProd.valid, true);
  assert.equal(validProd.normalizedUrl, 'https://abcxyz.supabase.co');
});

test('buildProductPhotoStoragePath creates sanitized tenant-scoped object keys', () => {
  assert.equal(
    buildProductPhotoStoragePath('t-1', 'prod 123', 'photo-abc', 'image/webp'),
    't-1/prod_123/photo-abc.webp'
  );
  assert.equal(
    buildProductPhotoStoragePath('t-1', 'p-2', 'photo-xyz', 'image/png'),
    't-1/p-2/photo-xyz.png'
  );
  assert.equal(
    buildProductPhotoStoragePath('t-1', 'p-2', 'photo-xyz', 'image/jpeg'),
    't-1/p-2/photo-xyz.jpg'
  );
});

test('mapProductToRow and mapRowToProduct preserve barcode, QR, and Storage photo refs', () => {
  const sample: Product = {
    id: 'p-10',
    tenantId: 't-1',
    branchId: 'b-1',
    name: 'Arabica Roast 500g',
    sku: 'COF-500',
    category: 'Beverages',
    description: 'Highland coffee beans',
    supplier: 'Kilimanjaro Agro',
    price: 19500,
    costPrice: 14000,
    stock: 40,
    minStockAlert: 10,
    unit: 'Piece',
    barcode: '6201166448116',
    barcodeFormat: 'EAN13',
    qrCodeId: 'MCP-QR-10-ABCDE',
    photos: [
      {
        id: 'photo-1',
        fileName: 'coffee.webp',
        mimeType: 'image/webp',
        originalSize: 2048,
        compressedSize: 660,
        width: 800,
        height: 600,
        isPrimary: true,
        storagePath: 't-1/p-10/photo-1.webp',
        publicUrl: 'https://abc.supabase.co/storage/v1/object/public/product-photos/t-1/p-10/photo-1.webp',
        createdAt: '2026-12-06T00:00:00.000Z',
      },
    ],
    updatedAt: '2026-12-06T01:00:00.000Z',
  };

  const row = mapProductToRow(sample);
  assert.equal(row.tenant_id, 't-1');
  assert.equal(row.cost_price, 14000);
  assert.equal(row.barcode_format, 'EAN13');
  assert.equal(row.qr_code_id, 'MCP-QR-10-ABCDE');

  const roundTrip = mapRowToProduct(row);
  assert.deepEqual(roundTrip, { ...sample, imageUrl: undefined });
});

test('mapOrderToRow, mapTenantToRow, and mapEmployeeToRow round-trip accurately', () => {
  const tenant: Tenant = {
    id: 't-1',
    name: 'milecarepos',
    slug: 'milecarepos',
    businessType: 'retail',
    currency: 'TZS',
    taxRate: 18,
    language: 'en',
    phone: '+255712345678',
    email: 'owner@milecarepos.co.tz',
    address: 'Dar es Salaam',
    subscriptionPlan: 'professional',
    createdAt: '2026-12-06T00:00:00.000Z',
  };
  assert.deepEqual(mapRowToTenant(mapTenantToRow(tenant)), { ...tenant, logoUrl: undefined });

  const order: Order = {
    id: 'ord-1',
    tenantId: 't-1',
    branchId: 'b-1',
    customerId: 'c-1',
    customerName: 'Zainab',
    items: [{ productId: 'p-1', productName: 'Rice', quantity: 2, unitPrice: 15000, total: 30000 }],
    subtotal: 30000,
    tax: 5400,
    discount: 0,
    total: 35400,
    paymentMethod: 'mobile_money',
    paymentStatus: 'paid',
    cashierName: 'Neema',
    createdAt: '2026-12-06T00:00:00.000Z',
  };
  assert.deepEqual(mapRowToOrder(mapOrderToRow(order)), order);

  const emp: Employee = {
    id: 'e-1',
    tenantId: 't-1',
    branchId: 'b-1',
    name: 'Neema Kassim',
    email: 'neema@milecarepos.co.tz',
    phone: '+255714222333',
    position: 'Cashier',
    salary: 450000,
    status: 'active',
    joinedDate: '2024-03-10',
    duties: ['dashboard', 'pos', 'sync'],
    customDuties: ['Register Count'],
    assignedBy: 'Super Admin',
    dutiesUpdatedAt: '2026-12-06T00:00:00.000Z',
  };
  assert.deepEqual(mapRowToEmployee(mapEmployeeToRow(emp)), emp);
});

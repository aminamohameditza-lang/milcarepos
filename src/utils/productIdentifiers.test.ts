import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeEan13CheckDigit,
  isValidEan13,
  isValidCode128,
  generateUniqueBarcode,
  generateUniqueQrCodeId,
  generateUniqueSku,
  buildProductQrPayload,
  ensureProductIdentifiers,
  validateUniqueProductIdentifiers,
  findProductByScannedCode,
  validateImageUploadFile,
} from './productIdentifiers';
import { Product } from '../types';

const sampleProducts: Product[] = [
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
    barcode: '6201002938112',
    barcodeFormat: 'EAN13',
    qrCodeId: 'MCP-QR-P1-AA11',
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
    barcode: 'MC-SU002-X9K2',
    barcodeFormat: 'CODE128',
    qrCodeId: 'MCP-QR-P2-BB22',
  },
];

test('computeEan13CheckDigit produces standard valid 13-digit EAN-13 codes', () => {
  // Known EAN-13 test vector: 400638133393 -> check digit 1
  assert.equal(computeEan13CheckDigit('400638133393'), '1');
  assert.equal(isValidEan13('4006381333931'), true);
  assert.equal(isValidEan13('4006381333932'), false);
  assert.equal(isValidEan13('12345'), false);
});

test('generateUniqueBarcode produces valid non-colliding EAN-13 and CODE128 barcodes', () => {
  const ean = generateUniqueBarcode('EAN13', sampleProducts);
  assert.equal(isValidEan13(ean), true);
  assert.notEqual(ean, sampleProducts[0].barcode);

  const c128 = generateUniqueBarcode('CODE128', sampleProducts, undefined, 'MILK');
  assert.equal(isValidCode128(c128), true);
  assert.ok(c128.startsWith('MC-MILK-'));
  assert.notEqual(c128, sampleProducts[1].barcode);
});

test('generateUniqueQrCodeId and generateUniqueSku avoid collisions', () => {
  const qr1 = generateUniqueQrCodeId('p-10', sampleProducts);
  const qr2 = generateUniqueQrCodeId('p-11', [...sampleProducts, { id: 'p-10', qrCodeId: qr1 }]);
  assert.notEqual(qr1, qr2);
  assert.ok(qr1.startsWith('MCP-QR-'));

  const sku = generateUniqueSku('Rice Bag', sampleProducts);
  assert.ok(sku.startsWith('RIC-'));
  assert.notEqual(sku, 'MC-001');
});

test('ensureProductIdentifiers backfills legacy 11-digit barcodes and missing QR IDs without duplicates', () => {
  const legacy: Product[] = [
    {
      id: 'p-legacy-1',
      tenantId: 't-1',
      branchId: 'b-1',
      name: 'Legacy Item 1',
      sku: 'LG-01',
      category: 'Food & Groceries',
      price: 1000,
      costPrice: 800,
      stock: 5,
      minStockAlert: 2,
      unit: 'Piece',
      barcode: '62010029381',
    },
    {
      id: 'p-legacy-2',
      tenantId: 't-1',
      branchId: 'b-1',
      name: 'Legacy Item 2',
      sku: 'LG-02',
      category: 'Food & Groceries',
      price: 2000,
      costPrice: 1500,
      stock: 10,
      minStockAlert: 2,
      unit: 'Piece',
      barcode: '62010029381', // duplicate intentionally
    },
  ];

  const { products, changed } = ensureProductIdentifiers(legacy);
  assert.equal(changed, true);
  assert.equal(isValidEan13(products[0].barcode!), true);
  assert.equal(isValidEan13(products[1].barcode!), true);
  assert.notEqual(products[0].barcode, products[1].barcode);
  assert.ok(products[0].qrCodeId);
  assert.ok(products[1].qrCodeId);
  assert.notEqual(products[0].qrCodeId, products[1].qrCodeId);
});

test('validateUniqueProductIdentifiers prevents duplicate SKU, barcode, and QR ID while allowing self-edit', () => {
  const ean = generateUniqueBarcode('EAN13', sampleProducts);
  const validProducts: Product[] = [
    { ...sampleProducts[0], barcode: ean },
    sampleProducts[1],
  ];

  const dupBarcodeCheck = validateUniqueProductIdentifiers(
    {
      id: 'p-new',
      sku: 'NEW-001',
      barcode: ean,
      barcodeFormat: 'EAN13',
      qrCodeId: 'MCP-QR-NEW-11',
    },
    validProducts
  );
  assert.equal(dupBarcodeCheck.ok, false);
  assert.equal(dupBarcodeCheck.field, 'barcode');

  const dupSkuCheck = validateUniqueProductIdentifiers(
    {
      id: 'p-new',
      sku: 'mc-001',
      barcode: generateUniqueBarcode('EAN13', validProducts),
      barcodeFormat: 'EAN13',
      qrCodeId: 'MCP-QR-NEW-11',
    },
    validProducts
  );
  assert.equal(dupSkuCheck.ok, false);
  assert.equal(dupSkuCheck.field, 'sku');

  const selfEditCheck = validateUniqueProductIdentifiers(
    {
      id: 'p-1',
      sku: 'MC-001',
      barcode: ean,
      barcodeFormat: 'EAN13',
      qrCodeId: 'MCP-QR-P1-AA11',
    },
    validProducts,
    'p-1'
  );
  assert.equal(selfEditCheck.ok, true);
});

test('findProductByScannedCode resolves QR payloads, QR IDs, barcodes, and SKUs', () => {
  const qrPayload = buildProductQrPayload(sampleProducts[0]);
  assert.equal(findProductByScannedCode(qrPayload, sampleProducts)?.id, 'p-1');
  assert.equal(findProductByScannedCode('MCP-QR-P2-BB22', sampleProducts)?.id, 'p-2');
  assert.equal(findProductByScannedCode('mc-su002-x9k2', sampleProducts)?.id, 'p-2');
  assert.equal(findProductByScannedCode('MC-001', sampleProducts)?.id, 'p-1');
  assert.equal(findProductByScannedCode('NON-EXISTENT', sampleProducts), undefined);
});

test('validateImageUploadFile enforces JPG, JPEG, PNG, and WEBP only', () => {
  assert.equal(validateImageUploadFile({ name: 'tea.jpg', type: 'image/jpeg', size: 2048 }).ok, true);
  assert.equal(validateImageUploadFile({ name: 'pack.png', type: 'image/png', size: 2048 }).ok, true);
  assert.equal(validateImageUploadFile({ name: 'box.webp', type: 'image/webp', size: 2048 }).ok, true);
  assert.equal(validateImageUploadFile({ name: 'doc.pdf', type: 'application/pdf', size: 2048 }).ok, false);
  assert.equal(validateImageUploadFile({ name: 'anim.gif', type: 'image/gif', size: 2048 }).ok, false);
  assert.equal(validateImageUploadFile({ name: 'empty.jpg', type: 'image/jpeg', size: 0 }).ok, false);
});

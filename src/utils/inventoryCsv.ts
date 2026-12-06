import { BarcodeFormat, Product } from '../types';
import {
  generateUniqueBarcode,
  generateUniqueQrCodeId,
  generateUniqueSku,
  isValidCode128,
  isValidEan13,
} from './productIdentifiers';

export type CsvStockUpdateMode = 'replace' | 'add';

export const INVENTORY_CSV_TEMPLATE_HEADERS = [
  'sku',
  'name',
  'category',
  'price',
  'cost_price',
  'stock',
  'min_stock_level',
  'unit',
  'supplier',
  'barcode',
  'barcode_format',
  'description',
] as const;

export function generateInventoryCsvTemplate(existingProducts: Product[] = []): string {
  const sampleRows: string[][] = [
    [
      'COF-101',
      'Organic Arabica Coffee (500g)',
      'Beverages & Drinks',
      '18500',
      '13500',
      '40',
      '10',
      'Pack',
      'Kilimanjaro Agro Millers Ltd',
      '',
      'EAN13',
      'Single-origin roasted coffee pack',
    ],
    [
      'TEA-102',
      'Highland Black Tea (250g)',
      'Food & Groceries',
      '6500',
      '4800',
      '60',
      '15',
      'Box',
      'East Africa Wholesale Distributors',
      '',
      'EAN13',
      'Premium highland loose leaf tea',
    ],
  ];

  // If the workspace already has an existing product, include a commented/optional reference or 1st product example for easy stock update
  if (existingProducts.length > 0) {
    const first = existingProducts[0];
    sampleRows.unshift([
      first.sku,
      first.name,
      first.category,
      String(first.price),
      String(first.costPrice),
      String(first.stock),
      String(first.minStockAlert),
      first.unit,
      first.supplier || '',
      first.barcode || '',
      first.barcodeFormat || 'EAN13',
      first.description || '',
    ]);
  }

  const escapeCell = (val: string) => {
    if (/[",\n\r]/.test(val)) {
      return `"${val.replace(/"/g, '""')}"`;
    }
    return val;
  };

  return [
    INVENTORY_CSV_TEMPLATE_HEADERS.join(','),
    ...sampleRows.map((row) => row.map(escapeCell).join(',')),
  ].join('\n');
}

export function exportInventoryProductsToCsv(products: Product[]): string {
  const escapeCell = (val: string) => {
    if (/[",\n\r]/.test(val)) {
      return `"${val.replace(/"/g, '""')}"`;
    }
    return val;
  };

  const rows = products.map((p) => [
    p.sku,
    p.name,
    p.category,
    String(p.price),
    String(p.costPrice),
    String(p.stock),
    String(p.minStockAlert),
    p.unit,
    p.supplier || '',
    p.barcode || '',
    p.barcodeFormat || 'EAN13',
    p.description || '',
  ]);

  return [
    INVENTORY_CSV_TEMPLATE_HEADERS.join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ].join('\n');
}

/**
 * Parses RFC-4180 CSV text (handles UTF-8 BOM, quoted commas, escaped quotes, CRLF/LF).
 */
export function parseCsvText(csvText: string): string[][] {
  const clean = csvText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const char = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (char === '"' && next === '"') {
        currentCell += '"';
        i += 1;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        currentCell += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      currentRow.push(currentCell.trim());
      currentCell = '';
    } else if (char === '\r' && next === '\n') {
      currentRow.push(currentCell.trim());
      if (currentRow.some((cell) => cell !== '')) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentCell = '';
      i += 1;
    } else if (char === '\n' || char === '\r') {
      currentRow.push(currentCell.trim());
      if (currentRow.some((cell) => cell !== '')) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentCell = '';
    } else {
      currentCell += char;
    }
  }

  currentRow.push(currentCell.trim());
  if (currentRow.some((cell) => cell !== '')) {
    rows.push(currentRow);
  }

  return rows;
}

type CanonicalColumn =
  | 'sku'
  | 'name'
  | 'category'
  | 'price'
  | 'cost_price'
  | 'stock'
  | 'min_stock_level'
  | 'unit'
  | 'supplier'
  | 'barcode'
  | 'barcode_format'
  | 'description';

const HEADER_ALIASES: Record<string, CanonicalColumn> = {
  sku: 'sku',
  product_sku: 'sku',
  code: 'sku',
  item_code: 'sku',
  name: 'name',
  product_name: 'name',
  title: 'name',
  item_name: 'name',
  category: 'category',
  product_category: 'category',
  price: 'price',
  selling_price: 'price',
  unit_price: 'price',
  cost_price: 'cost_price',
  cost: 'cost_price',
  purchase_price: 'cost_price',
  buying_price: 'cost_price',
  stock: 'stock',
  quantity: 'stock',
  qty: 'stock',
  available_quantity: 'stock',
  stock_level: 'stock',
  min_stock_level: 'min_stock_level',
  min_stock: 'min_stock_level',
  min_stock_alert: 'min_stock_level',
  minimum_stock: 'min_stock_level',
  minimum_stock_level: 'min_stock_level',
  safety_stock: 'min_stock_level',
  reorder_level: 'min_stock_level',
  unit: 'unit',
  uom: 'unit',
  supplier: 'supplier',
  vendor: 'supplier',
  barcode: 'barcode',
  ean: 'barcode',
  barcode_format: 'barcode_format',
  format: 'barcode_format',
  description: 'description',
  notes: 'description',
};

function normalizeHeaderKey(rawHeader: string): CanonicalColumn | null {
  const normalized = rawHeader
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_')
    .replace(/[^a-z0-9_]/g, '');
  return HEADER_ALIASES[normalized] || null;
}

function parseOptionalNumber(raw: string | undefined): { present: boolean; value: number; valid: boolean } {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) {
    return { present: false, value: 0, valid: true };
  }
  const cleaned = trimmed.replace(/,/g, '');
  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed)) {
    return { present: true, value: NaN, valid: false };
  }
  return { present: true, value: parsed, valid: true };
}

export interface CsvImportRowPlan {
  rowNumber: number;
  action: 'create' | 'update' | 'error';
  sku: string;
  productName: string;
  previousStock?: number;
  newStock?: number;
  minStockLevel?: number;
  price?: number;
  error?: string;
  product?: Product;
}

export interface CsvImportPlanResult {
  ok: boolean;
  headerError?: string;
  rows: CsvImportRowPlan[];
  validProducts: Product[];
  summary: {
    totalRows: number;
    toCreate: number;
    toUpdate: number;
    errors: number;
  };
}

export function planInventoryCsvImport(params: {
  csvText: string;
  existingProducts: Product[];
  tenantId: string;
  branchId: string;
  stockMode?: CsvStockUpdateMode;
}): CsvImportPlanResult {
  const { csvText, existingProducts, tenantId, branchId, stockMode = 'replace' } = params;
  const parsedRows = parseCsvText(csvText);

  if (parsedRows.length === 0) {
    return {
      ok: false,
      headerError: 'The CSV file is empty. Download the template to see the required format.',
      rows: [],
      validProducts: [],
      summary: { totalRows: 0, toCreate: 0, toUpdate: 0, errors: 0 },
    };
  }

  // Skip optional comment lines starting with '#'
  const effectiveRows = parsedRows.filter((r) => !(r[0] || '').startsWith('#'));
  if (effectiveRows.length < 2) {
    return {
      ok: false,
      headerError: 'CSV must include a header row and at least one product data row.',
      rows: [],
      validProducts: [],
      summary: { totalRows: 0, toCreate: 0, toUpdate: 0, errors: 0 },
    };
  }

  const rawHeaders = effectiveRows[0];
  const columnMap = new Map<CanonicalColumn, number>();
  rawHeaders.forEach((h, idx) => {
    const canonical = normalizeHeaderKey(h);
    if (canonical && !columnMap.has(canonical)) {
      columnMap.set(canonical, idx);
    }
  });

  if (!columnMap.has('sku') && !columnMap.has('name') && !columnMap.has('barcode')) {
    return {
      ok: false,
      headerError:
        'Missing recognizable product columns. Include at least "sku" or "name" along with "stock" / "price".',
      rows: [],
      validProducts: [],
      summary: { totalRows: 0, toCreate: 0, toUpdate: 0, errors: 0 },
    };
  }

  const getCell = (row: string[], col: CanonicalColumn): string => {
    const idx = columnMap.get(col);
    if (idx === undefined) return '';
    return (row[idx] ?? '').trim();
  };

  // Track working inventory so duplicates within the same CSV update or avoid SKU/barcode collisions
  const workingInventory: Product[] = existingProducts.map((p) => ({ ...p }));
  const rowPlans: CsvImportRowPlan[] = [];
  const validProductsById = new Map<string, Product>();

  let toCreate = 0;
  let toUpdate = 0;
  let errors = 0;

  for (let r = 1; r < effectiveRows.length; r++) {
    const row = effectiveRows[r];
    const rowNumber = r + 1;

    const rawSku = getCell(row, 'sku').toUpperCase();
    const rawName = getCell(row, 'name');
    const rawCategory = getCell(row, 'category');
    const rawUnit = getCell(row, 'unit');
    const rawSupplier = getCell(row, 'supplier');
    const rawBarcode = getCell(row, 'barcode');
    const rawBarcodeFormat = getCell(row, 'barcode_format').toUpperCase();
    const rawDescription = getCell(row, 'description');

    const priceRes = parseOptionalNumber(getCell(row, 'price'));
    const costRes = parseOptionalNumber(getCell(row, 'cost_price'));
    const stockRes = parseOptionalNumber(getCell(row, 'stock'));
    const minStockRes = parseOptionalNumber(getCell(row, 'min_stock_level'));

    // Find existing product by SKU or Barcode
    const existingMatch = workingInventory.find(
      (p) =>
        (rawSku && p.sku.trim().toUpperCase() === rawSku) ||
        (rawBarcode && (p.barcode || '').trim().toUpperCase() === rawBarcode.toUpperCase())
    );

    if (existingMatch) {
      if (!stockRes.valid || (stockRes.present && stockRes.value < 0 && stockMode === 'replace')) {
        errors += 1;
        rowPlans.push({
          rowNumber,
          action: 'error',
          sku: existingMatch.sku,
          productName: rawName || existingMatch.name,
          error: 'Invalid stock number.',
        });
        continue;
      }
      if (!priceRes.valid || (priceRes.present && priceRes.value < 0)) {
        errors += 1;
        rowPlans.push({
          rowNumber,
          action: 'error',
          sku: existingMatch.sku,
          productName: rawName || existingMatch.name,
          error: 'Selling price must be 0 or greater.',
        });
        continue;
      }
      if (!costRes.valid || (costRes.present && costRes.value < 0)) {
        errors += 1;
        rowPlans.push({
          rowNumber,
          action: 'error',
          sku: existingMatch.sku,
          productName: rawName || existingMatch.name,
          error: 'Cost price must be 0 or greater.',
        });
        continue;
      }
      if (!minStockRes.valid || (minStockRes.present && minStockRes.value < 0)) {
        errors += 1;
        rowPlans.push({
          rowNumber,
          action: 'error',
          sku: existingMatch.sku,
          productName: rawName || existingMatch.name,
          error: 'Minimum stock level must be 0 or greater.',
        });
        continue;
      }

      const previousStock = existingMatch.stock;
      const computedStock = stockRes.present
        ? stockMode === 'add'
          ? Math.max(0, existingMatch.stock + Math.round(stockRes.value))
          : Math.max(0, Math.round(stockRes.value))
        : existingMatch.stock;

      const updated: Product = {
        ...existingMatch,
        name: rawName || existingMatch.name,
        category: rawCategory || existingMatch.category,
        price: priceRes.present ? priceRes.value : existingMatch.price,
        costPrice: costRes.present ? costRes.value : existingMatch.costPrice,
        stock: computedStock,
        minStockAlert: minStockRes.present ? Math.max(0, Math.round(minStockRes.value)) : existingMatch.minStockAlert,
        unit: rawUnit || existingMatch.unit,
        supplier: rawSupplier || existingMatch.supplier,
        description: rawDescription || existingMatch.description,
        updatedAt: new Date().toISOString(),
      };

      const idx = workingInventory.findIndex((p) => p.id === updated.id);
      if (idx >= 0) workingInventory[idx] = updated;
      validProductsById.set(updated.id, updated);
      toUpdate += 1;

      rowPlans.push({
        rowNumber,
        action: 'update',
        sku: updated.sku,
        productName: updated.name,
        previousStock,
        newStock: updated.stock,
        minStockLevel: updated.minStockAlert,
        price: updated.price,
        product: updated,
      });
      continue;
    }

    // Creating a new product
    if (!rawName) {
      errors += 1;
      rowPlans.push({
        rowNumber,
        action: 'error',
        sku: rawSku || '—',
        productName: '—',
        error: 'Product name is required for new products (or SKU did not match an existing item).',
      });
      continue;
    }
    if (!priceRes.present || !priceRes.valid || priceRes.value < 0) {
      errors += 1;
      rowPlans.push({
        rowNumber,
        action: 'error',
        sku: rawSku || '—',
        productName: rawName,
        error: 'Valid selling price (>= 0) is required for new products.',
      });
      continue;
    }
    if (!costRes.valid || (costRes.present && costRes.value < 0)) {
      errors += 1;
      rowPlans.push({
        rowNumber,
        action: 'error',
        sku: rawSku || '—',
        productName: rawName,
        error: 'Cost price must be 0 or greater.',
      });
      continue;
    }
    if (!stockRes.valid || (stockRes.present && stockRes.value < 0)) {
      errors += 1;
      rowPlans.push({
        rowNumber,
        action: 'error',
        sku: rawSku || '—',
        productName: rawName,
        error: 'Stock quantity cannot be negative.',
      });
      continue;
    }
    if (!minStockRes.valid || (minStockRes.present && minStockRes.value < 0)) {
      errors += 1;
      rowPlans.push({
        rowNumber,
        action: 'error',
        sku: rawSku || '—',
        productName: rawName,
        error: 'Minimum stock level must be 0 or greater.',
      });
      continue;
    }

    const newId = `prod-${Date.now()}-${r}-${Math.random().toString(36).slice(2, 6)}`;
    const resolvedSku = rawSku || generateUniqueSku(rawName, workingInventory);

    let resolvedFormat: BarcodeFormat = rawBarcodeFormat === 'CODE128' ? 'CODE128' : 'EAN13';
    if (!rawBarcodeFormat && rawBarcode && !/^\d+$/.test(rawBarcode)) {
      resolvedFormat = 'CODE128';
    }

    let resolvedBarcode = rawBarcode;
    if (resolvedBarcode) {
      const validFormat =
        resolvedFormat === 'EAN13' ? isValidEan13(resolvedBarcode) : isValidCode128(resolvedBarcode);
      const duplicateBarcode = workingInventory.some(
        (p) => (p.barcode || '').trim().toUpperCase() === resolvedBarcode.toUpperCase()
      );
      if (!validFormat || duplicateBarcode) {
        resolvedBarcode = generateUniqueBarcode(resolvedFormat, workingInventory, newId, resolvedSku);
      }
    } else {
      resolvedBarcode = generateUniqueBarcode(resolvedFormat, workingInventory, newId, resolvedSku);
    }

    const newProduct: Product = {
      id: newId,
      tenantId,
      branchId: branchId === 'all' ? existingProducts[0]?.branchId || 'b-1' : branchId,
      name: rawName,
      sku: resolvedSku,
      category: rawCategory || 'Food & Groceries',
      description: rawDescription || undefined,
      supplier: rawSupplier || undefined,
      price: priceRes.value,
      costPrice: costRes.present ? costRes.value : Math.round(priceRes.value * 0.75),
      stock: stockRes.present ? Math.max(0, Math.round(stockRes.value)) : 0,
      minStockAlert: minStockRes.present ? Math.max(0, Math.round(minStockRes.value)) : 5,
      unit: rawUnit || 'Piece',
      barcode: resolvedBarcode,
      barcodeFormat: resolvedFormat,
      qrCodeId: generateUniqueQrCodeId(newId, workingInventory, newId),
      photos: [],
      updatedAt: new Date().toISOString(),
    };

    workingInventory.push(newProduct);
    validProductsById.set(newProduct.id, newProduct);
    toCreate += 1;

    rowPlans.push({
      rowNumber,
      action: 'create',
      sku: newProduct.sku,
      productName: newProduct.name,
      newStock: newProduct.stock,
      minStockLevel: newProduct.minStockAlert,
      price: newProduct.price,
      product: newProduct,
    });
  }

  return {
    ok: errors === 0 && validProductsById.size > 0,
    rows: rowPlans,
    validProducts: Array.from(validProductsById.values()),
    summary: {
      totalRows: rowPlans.length,
      toCreate,
      toUpdate,
      errors,
    },
  };
}

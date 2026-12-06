import { BarcodeFormat, Product } from '../types';

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
] as const;

export const MAX_UPLOAD_IMAGE_BYTES = 15 * 1024 * 1024; // 15 MB pre-compression cap

/**
 * Calculates the valid 13th EAN-13 check digit for a 12-digit numeric prefix.
 */
export function computeEan13CheckDigit(first12Digits: string): string {
  const digits = first12Digits.replace(/\D/g, '');
  if (digits.length !== 12) {
    throw new Error('EAN-13 check digit calculation requires exactly 12 numeric digits.');
  }

  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const n = Number(digits[i]);
    sum += i % 2 === 0 ? n : n * 3;
  }
  const mod = sum % 10;
  return String(mod === 0 ? 0 : 10 - mod);
}

/**
 * Normalizes an 11- or 12-digit numeric string into a valid 13-digit EAN-13 code,
 * or validates a 13-digit EAN-13 string.
 */
export function isValidEan13(barcode: string): boolean {
  const clean = barcode.trim();
  if (!/^\d{13}$/.test(clean)) return false;
  const expected = computeEan13CheckDigit(clean.slice(0, 12));
  return clean[12] === expected;
}

export function isValidCode128(barcode: string): boolean {
  const clean = barcode.trim();
  if (clean.length < 3 || clean.length > 48) return false;
  // Printable ASCII (32-126) without leading/trailing whitespace
  return /^[\x21-\x7E]+$/.test(clean);
}

/**
 * Generates a unique, valid EAN-13 or Code 128 barcode not colliding with existing products.
 */
export function generateUniqueBarcode(
  format: BarcodeFormat,
  existingProducts: Pick<Product, 'id' | 'barcode'>[],
  excludeProductId?: string,
  seedHint?: string
): string {
  const used = new Set(
    existingProducts
      .filter((p) => p.id !== excludeProductId && p.barcode)
      .map((p) => p.barcode!.trim().toUpperCase())
  );

  for (let attempt = 0; attempt < 50; attempt++) {
    let candidate = '';
    if (format === 'EAN13') {
      // Prefix 620 (Tanzania/East Africa region style) or deterministic hash fallback
      const randomPart = String(
        Math.floor(100000000 + Math.random() * 899999999)
      );
      const base12 = `620${randomPart}`.slice(0, 12);
      candidate = `${base12}${computeEan13CheckDigit(base12)}`;
    } else {
      const cleanSeed = (seedHint || 'MCP')
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
        .slice(0, 6) || 'MCP';
      const suffix = Math.random().toString(36).substring(2, 8).toUpperCase();
      candidate = `MC-${cleanSeed}-${suffix}`;
    }

    if (!used.has(candidate.toUpperCase())) {
      return candidate;
    }
  }

  // Deterministic fallback timestamp suffix
  if (format === 'EAN13') {
    const ts = String(Date.now()).slice(-9).padStart(9, '0');
    const base12 = `629${ts}`;
    return `${base12}${computeEan13CheckDigit(base12)}`;
  }
  return `MC-${Date.now().toString(36).toUpperCase()}`;
}

/**
 * Generates a unique SKU not colliding with existing products.
 */
export function generateUniqueSku(
  productName: string,
  existingProducts: Pick<Product, 'id' | 'sku'>[],
  excludeProductId?: string
): string {
  const used = new Set(
    existingProducts
      .filter((p) => p.id !== excludeProductId && p.sku)
      .map((p) => p.sku.trim().toUpperCase())
  );

  const prefix =
    productName
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 3)
      .padEnd(2, 'X') || 'SKU';

  for (let i = 0; i < 50; i++) {
    const num = Math.floor(100 + Math.random() * 900);
    const candidate = `${prefix}-${num}`;
    if (!used.has(candidate)) {
      return candidate;
    }
  }
  return `${prefix}-${Date.now().toString().slice(-4)}`;
}

/**
 * Generates a unique QR code identifier linked to a product's unique ID.
 */
export function generateUniqueQrCodeId(
  productId: string,
  existingProducts: Pick<Product, 'id' | 'qrCodeId'>[],
  excludeProductId?: string
): string {
  const used = new Set(
    existingProducts
      .filter((p) => p.id !== excludeProductId && p.qrCodeId)
      .map((p) => p.qrCodeId!.trim().toUpperCase())
  );

  const idSlug =
    productId
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(-6) || 'ITEM';

  for (let i = 0; i < 50; i++) {
    const token = Math.random().toString(36).substring(2, 7).toUpperCase();
    const candidate = `MCP-QR-${idSlug}-${token}`;
    if (!used.has(candidate)) {
      return candidate;
    }
  }
  return `MCP-QR-${idSlug}-${Date.now().toString(36).toUpperCase()}`;
}

/**
 * Builds the scannable QR payload string encoding the product ID, QR ID, and SKU.
 */
export function buildProductQrPayload(
  product: Pick<Product, 'id' | 'qrCodeId' | 'sku' | 'name'>
): string {
  const qrId = product.qrCodeId || `MCP-QR-${product.id.toUpperCase()}`;
  return `MILECAREPOS|${product.id}|${qrId}|${product.sku}`;
}

/**
 * Normalizes a legacy or newly loaded product list so every product has:
 * - a unique, valid barcode (converting 11-digit legacy codes to valid 13-digit EAN-13)
 * - a barcodeFormat ('EAN13' or 'CODE128')
 * - a unique qrCodeId linked to its product ID
 */
export function ensureProductIdentifiers(products: Product[]): {
  products: Product[];
  changed: boolean;
} {
  let changed = false;
  const seenBarcodes = new Set<string>();
  const seenQrIds = new Set<string>();

  const normalized = products.map((prod) => {
    let next = { ...prod };
    let itemChanged = false;

    const inferredFormat: BarcodeFormat =
      next.barcodeFormat ||
      (next.barcode && !/^\d+$/.test(next.barcode.trim()) ? 'CODE128' : 'EAN13');

    if (!next.barcodeFormat) {
      next.barcodeFormat = inferredFormat;
      itemChanged = true;
    }

    const rawBarcode = (next.barcode || '').trim();
    let validBarcode = rawBarcode;

    if (inferredFormat === 'EAN13') {
      if (/^\d{11}$/.test(rawBarcode)) {
        const base12 = `0${rawBarcode}`;
        validBarcode = `${base12}${computeEan13CheckDigit(base12)}`;
      } else if (/^\d{12}$/.test(rawBarcode)) {
        validBarcode = `${rawBarcode}${computeEan13CheckDigit(rawBarcode)}`;
      } else if (!isValidEan13(rawBarcode)) {
        validBarcode = '';
      }
    } else if (!isValidCode128(rawBarcode)) {
      validBarcode = '';
    }

    if (!validBarcode || seenBarcodes.has(validBarcode.toUpperCase())) {
      validBarcode = generateUniqueBarcode(
        inferredFormat,
        Array.from(seenBarcodes).map((b, idx) => ({ id: `__seen_${idx}`, barcode: b })),
        undefined,
        next.sku
      );
    }

    if (validBarcode !== next.barcode) {
      next.barcode = validBarcode;
      itemChanged = true;
    }
    seenBarcodes.add(validBarcode.toUpperCase());

    let qrId = (next.qrCodeId || '').trim();
    if (!qrId || seenQrIds.has(qrId.toUpperCase())) {
      qrId = generateUniqueQrCodeId(
        next.id,
        Array.from(seenQrIds).map((q, idx) => ({ id: `__seen_q_${idx}`, qrCodeId: q }))
      );
      next.qrCodeId = qrId;
      itemChanged = true;
    }
    seenQrIds.add(qrId.toUpperCase());

    if (itemChanged) changed = true;
    return next;
  });

  return { products: normalized, changed };
}

export interface ProductIdentifierValidationInput {
  id: string;
  sku: string;
  barcode: string;
  barcodeFormat: BarcodeFormat;
  qrCodeId: string;
}

export interface ProductIdentifierValidationResult {
  ok: boolean;
  error?: string;
  field?: 'sku' | 'barcode' | 'qrCodeId';
}

export function validateUniqueProductIdentifiers(
  draft: ProductIdentifierValidationInput,
  existingProducts: Product[],
  editingProductId?: string
): ProductIdentifierValidationResult {
  const skuNorm = draft.sku.trim().toUpperCase();
  const barcodeNorm = draft.barcode.trim().toUpperCase();
  const qrNorm = draft.qrCodeId.trim().toUpperCase();

  if (!skuNorm) {
    return { ok: false, error: 'Product SKU is required.', field: 'sku' };
  }
  if (!barcodeNorm) {
    return { ok: false, error: 'Product barcode is required.', field: 'barcode' };
  }
  if (!qrNorm) {
    return { ok: false, error: 'Product QR code ID is required.', field: 'qrCodeId' };
  }

  if (draft.barcodeFormat === 'EAN13' && !isValidEan13(draft.barcode)) {
    return {
      ok: false,
      error: 'EAN-13 barcode must be 13 numeric digits with a valid check digit.',
      field: 'barcode',
    };
  }
  if (draft.barcodeFormat === 'CODE128' && !isValidCode128(draft.barcode)) {
    return {
      ok: false,
      error: 'Code 128 barcode must be 3–48 printable ASCII characters with no spaces.',
      field: 'barcode',
    };
  }

  const others = existingProducts.filter((p) => p.id !== editingProductId);

  const dupSku = others.find((p) => p.sku.trim().toUpperCase() === skuNorm);
  if (dupSku) {
    return {
      ok: false,
      error: `Duplicate SKU "${draft.sku.trim()}" already assigned to ${dupSku.name}.`,
      field: 'sku',
    };
  }

  const dupBarcode = others.find(
    (p) => (p.barcode || '').trim().toUpperCase() === barcodeNorm
  );
  if (dupBarcode) {
    return {
      ok: false,
      error: `Duplicate barcode "${draft.barcode.trim()}" already assigned to ${dupBarcode.name}.`,
      field: 'barcode',
    };
  }

  const dupQr = others.find(
    (p) => (p.qrCodeId || '').trim().toUpperCase() === qrNorm
  );
  if (dupQr) {
    return {
      ok: false,
      error: `Duplicate QR identifier "${draft.qrCodeId.trim()}" already assigned to ${dupQr.name}.`,
      field: 'qrCodeId',
    };
  }

  return { ok: true };
}

/**
 * Matches any scanned QR payload, QR code ID, barcode, SKU, or product ID to a product.
 */
export function findProductByScannedCode(
  rawCode: string,
  products: Product[]
): Product | undefined {
  const code = rawCode.trim();
  if (!code) return undefined;

  // 1. Check structured MILECAREPOS QR payload: MILECAREPOS|<id>|<qrCodeId>|<sku>
  if (code.startsWith('MILECAREPOS|')) {
    const parts = code.split('|');
    const prodId = parts[1]?.trim();
    const qrId = parts[2]?.trim().toUpperCase();
    const byPayload = products.find(
      (p) =>
        (prodId && p.id === prodId) ||
        (qrId && (p.qrCodeId || '').toUpperCase() === qrId)
    );
    if (byPayload) return byPayload;
  }

  // 2. Check JSON QR payload fallback if present
  if (code.startsWith('{') && code.endsWith('}')) {
    try {
      const parsed = JSON.parse(code) as { id?: string; qrCodeId?: string; qr?: string; barcode?: string; sku?: string };
      const byJson = products.find(
        (p) =>
          (parsed.id && p.id === parsed.id) ||
          ((parsed.qrCodeId || parsed.qr) &&
            (p.qrCodeId || '').toUpperCase() === String(parsed.qrCodeId || parsed.qr).toUpperCase()) ||
          (parsed.barcode && (p.barcode || '').toUpperCase() === parsed.barcode.toUpperCase()) ||
          (parsed.sku && p.sku.toUpperCase() === parsed.sku.toUpperCase())
      );
      if (byJson) return byJson;
    } catch {
      // Continue to direct match
    }
  }

  const upper = code.toUpperCase();

  // 3. Exact barcode, QR ID, SKU, or ID match
  return products.find(
    (p) =>
      (p.barcode || '').trim().toUpperCase() === upper ||
      (p.qrCodeId || '').trim().toUpperCase() === upper ||
      p.sku.trim().toUpperCase() === upper ||
      p.id.trim().toUpperCase() === upper
  );
}

/**
 * Validates an uploaded image file format and size before compression.
 */
export function validateImageUploadFile(file: {
  name: string;
  type: string;
  size: number;
}): { ok: boolean; error?: string } {
  const mime = (file.type || '').toLowerCase();
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const validExt = ['jpg', 'jpeg', 'png', 'webp'].includes(ext);
  const validMime = (ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(mime);

  if (!validMime && !validExt) {
    return {
      ok: false,
      error: `Unsupported file "${file.name}". Please upload JPG, JPEG, PNG, or WEBP images.`,
    };
  }

  if (file.size <= 0) {
    return { ok: false, error: `File "${file.name}" is empty.` };
  }

  if (file.size > MAX_UPLOAD_IMAGE_BYTES) {
    return {
      ok: false,
      error: `File "${file.name}" exceeds the 15 MB upload limit.`,
    };
  }

  return { ok: true };
}

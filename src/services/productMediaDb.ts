import { ProductPhotoRef } from '../types';
import { validateImageUploadFile } from '../utils/productIdentifiers';
import { uploadPhotoBlobToSupabase, deletePhotoFromSupabase } from './supabaseSync';

const MEDIA_DB_NAME = 'milecarepos_media_db';
const MEDIA_DB_VERSION = 1;
const PHOTO_STORE = 'product_photos';

interface StoredPhotoRecord {
  id: string;
  productId: string;
  tenantId: string;
  fileName: string;
  mimeType: string;
  originalSize: number;
  compressedSize: number;
  width?: number;
  height?: number;
  blob: Blob;
  createdAt: string;
}

const memoryFallbackStore = new Map<string, StoredPhotoRecord>();
const objectUrlCache = new Map<string, string>();

function openMediaDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(MEDIA_DB_NAME, MEDIA_DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(PHOTO_STORE)) {
          const store = db.createObjectStore(PHOTO_STORE, { keyPath: 'id' });
          store.createIndex('productId', 'productId', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export interface CompressedImageResult {
  blob: Blob;
  mimeType: string;
  originalSize: number;
  compressedSize: number;
  width: number;
  height: number;
}

/**
 * Compresses & optimizes an uploaded image file cleanly using an offscreen Canvas
 * while keeping aspect ratio crisp up to maxDimension (1200px).
 */
export async function compressProductImageFile(
  file: File,
  options?: { maxDimension?: number; quality?: number }
): Promise<CompressedImageResult> {
  const maxDim = options?.maxDimension ?? 1200;
  const quality = options?.quality ?? 0.82;

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error(`Unable to decode image "${file.name}".`));
    el.src = dataUrl;
  });

  let width = img.naturalWidth || img.width || 800;
  let height = img.naturalHeight || img.height || 800;

  if (width > maxDim || height > maxDim) {
    const ratio = Math.min(maxDim / width, maxDim / height);
    width = Math.max(1, Math.round(width * ratio));
    height = Math.max(1, Math.round(height * ratio));
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return {
      blob: file,
      mimeType: file.type || 'image/jpeg',
      originalSize: file.size,
      compressedSize: file.size,
      width,
      height,
    };
  }

  // Preserve transparency for PNG/WEBP, otherwise draw crisp white backdrop for JPEG
  const targetMime =
    file.type === 'image/png' || file.type === 'image/webp'
      ? 'image/webp'
      : 'image/jpeg';

  if (targetMime === 'image/jpeg') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
  }
  ctx.drawImage(img, 0, 0, width, height);

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((b) => resolve(b), targetMime, quality);
  });

  if (!blob) {
    return {
      blob: file,
      mimeType: file.type || 'image/jpeg',
      originalSize: file.size,
      compressedSize: file.size,
      width,
      height,
    };
  }

  // If original file is already smaller and fits within dimensions, keep the smaller file
  const useOriginal =
    blob.size > file.size &&
    img.naturalWidth <= maxDim &&
    img.naturalHeight <= maxDim;

  const finalBlob = useOriginal ? file : blob;

  return {
    blob: finalBlob,
    mimeType: useOriginal ? file.type || targetMime : finalBlob.type || targetMime,
    originalSize: file.size,
    compressedSize: finalBlob.size,
    width,
    height,
  };
}

/**
 * Validates, compresses, and stores an actual uploaded image Blob in IndexedDB,
 * returning the lightweight ProductPhotoRef saved on the Product record.
 */
export async function uploadProductPhotoFile(
  file: File,
  context: {
    productId: string;
    tenantId: string;
    isPrimary?: boolean;
    onProgress?: (percent: number) => void;
  }
): Promise<ProductPhotoRef> {
  const check = validateImageUploadFile(file);
  if (!check.ok) {
    throw new Error(check.error || 'Invalid image file.');
  }

  context.onProgress?.(20);
  const compressed = await compressProductImageFile(file);
  context.onProgress?.(70);

  const photoId = `photo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const createdAt = new Date().toISOString();

  const record: StoredPhotoRecord = {
    id: photoId,
    productId: context.productId,
    tenantId: context.tenantId,
    fileName: file.name,
    mimeType: compressed.mimeType,
    originalSize: compressed.originalSize,
    compressedSize: compressed.compressedSize,
    width: compressed.width,
    height: compressed.height,
    blob: compressed.blob,
    createdAt,
  };

  memoryFallbackStore.set(photoId, record);
  const url = URL.createObjectURL(compressed.blob);
  objectUrlCache.set(photoId, url);

  const db = await openMediaDb();
  if (db) {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(PHOTO_STORE, 'readwrite');
      tx.objectStore(PHOTO_STORE).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Failed to store photo in IndexedDB.'));
    }).catch(() => undefined);
    db.close();
  }

  context.onProgress?.(85);
  const cloudUpload = await uploadPhotoBlobToSupabase(
    compressed.blob,
    context.tenantId,
    context.productId,
    photoId,
    compressed.mimeType
  );
  context.onProgress?.(100);

  return {
    id: photoId,
    fileName: file.name,
    mimeType: compressed.mimeType,
    originalSize: compressed.originalSize,
    compressedSize: compressed.compressedSize,
    width: compressed.width,
    height: compressed.height,
    isPrimary: context.isPrimary,
    storagePath: cloudUpload?.storagePath,
    publicUrl: cloudUpload?.publicUrl,
    createdAt,
  };
}

/**
 * Retrieves raw compressed Blob for a photo ID from memory or IndexedDB.
 */
export async function getProductPhotoBlob(photoId: string): Promise<Blob | null> {
  if (!photoId) return null;
  const mem = memoryFallbackStore.get(photoId);
  if (mem) return mem.blob;

  const db = await openMediaDb();
  if (!db) return null;

  return new Promise<Blob | null>((resolve) => {
    try {
      const tx = db.transaction(PHOTO_STORE, 'readonly');
      const req = tx.objectStore(PHOTO_STORE).get(photoId);
      req.onsuccess = () => {
        const rec = req.result as StoredPhotoRecord | undefined;
        db.close();
        resolve(rec?.blob ?? null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

/**
 * Loads an Object URL for a stored photo ID from cache or IndexedDB, falling back
 * to its Supabase Storage public URL when viewed on another device.
 */
export async function getProductPhotoUrl(
  photoId: string,
  publicUrlFallback?: string
): Promise<string | null> {
  if (!photoId) return publicUrlFallback || null;
  const cached = objectUrlCache.get(photoId);
  if (cached) return cached;

  const mem = memoryFallbackStore.get(photoId);
  if (mem) {
    const url = URL.createObjectURL(mem.blob);
    objectUrlCache.set(photoId, url);
    return url;
  }

  const db = await openMediaDb();
  if (!db) return publicUrlFallback || null;

  return new Promise<string | null>((resolve) => {
    try {
      const tx = db.transaction(PHOTO_STORE, 'readonly');
      const req = tx.objectStore(PHOTO_STORE).get(photoId);
      req.onsuccess = () => {
        const rec = req.result as StoredPhotoRecord | undefined;
        db.close();
        if (rec && rec.blob) {
          const url = URL.createObjectURL(rec.blob);
          objectUrlCache.set(photoId, url);
          resolve(url);
        } else {
          resolve(publicUrlFallback || null);
        }
      };
      req.onerror = () => {
        db.close();
        resolve(publicUrlFallback || null);
      };
    } catch {
      db.close();
      resolve(publicUrlFallback || null);
    }
  });
}

/**
 * Deletes a specific photo file from IndexedDB and revokes its cached Object URL.
 */
export async function deleteProductPhotoBlob(
  photoId: string,
  storagePath?: string
): Promise<void> {
  if (!photoId) return;
  const existingUrl = objectUrlCache.get(photoId);
  if (existingUrl) {
    URL.revokeObjectURL(existingUrl);
    objectUrlCache.delete(photoId);
  }
  memoryFallbackStore.delete(photoId);
  if (storagePath) {
    deletePhotoFromSupabase(storagePath).catch(() => undefined);
  }

  const db = await openMediaDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(PHOTO_STORE, 'readwrite');
      tx.objectStore(PHOTO_STORE).delete(photoId);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

/**
 * Deletes all stored photo files associated with a product when the product is removed.
 */
export async function deletePhotosForProduct(photoIds: string[]): Promise<void> {
  for (const id of photoIds) {
    await deleteProductPhotoBlob(id);
  }
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

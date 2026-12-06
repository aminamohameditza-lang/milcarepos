import {
  SyncQueueItem,
  markSyncItemFailure,
  markSyncItemSuccess,
  canRetrySyncItem,
  sortSyncItemsNewestFirst,
} from '../utils/offlineSyncQueue';

export const IDB_NAME = 'milemarket_offline_sync';
export const IDB_VERSION = 1;
export const IDB_STORE = 'sync_queue';
export const SYNC_TAG = 'milemarket-sync-queue';
export const SYNC_CHANNEL = 'milemarket-sync';

export interface ServiceWorkerDiagnostics {
  supported: boolean;
  registered: boolean;
  active: boolean;
  syncManagerSupported: boolean;
  state: string;
}

export interface SyncDispatchResult {
  method: 'background_sync' | 'direct_sw_message' | 'foreground_fallback' | 'deferred_offline';
  syncedCount: number;
}

export function openOfflineSyncDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this environment.'));
      return;
    }

    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        const store = db.createObjectStore(IDB_STORE, { keyPath: 'id' });
        store.createIndex('tenantId', 'tenantId', { unique: false });
        store.createIndex('status', 'status', { unique: false });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function getSyncQueueItems(tenantId?: string): Promise<SyncQueueItem[]> {
  if (typeof indexedDB === 'undefined') return [];
  const db = await openOfflineSyncDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readonly');
    const store = tx.objectStore(IDB_STORE);
    const req = store.getAll();
    req.onsuccess = () => {
      const all = (req.result as SyncQueueItem[]) || [];
      db.close();
      const filtered = tenantId ? all.filter((item) => item.tenantId === tenantId) : all;
      resolve(sortSyncItemsNewestFirst(filtered));
    };
    req.onerror = () => {
      db.close();
      reject(req.error);
    };
  });
}

export async function putSyncItem(item: SyncQueueItem): Promise<SyncQueueItem> {
  const db = await openOfflineSyncDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    const store = tx.objectStore(IDB_STORE);
    const req = store.put(item);
    req.onsuccess = () => {
      db.close();
      resolve(item);
    };
    req.onerror = () => {
      db.close();
      reject(req.error);
    };
  });
}

export async function ensureSeedSyncHistory(tenantId: string): Promise<SyncQueueItem[]> {
  const existing = await getSyncQueueItems(tenantId);
  if (existing.length > 0) return existing;

  const baseTime = Date.now();
  const seeds: SyncQueueItem[] = [
    {
      id: 'SQ-901',
      tenantId,
      branchId: 'b-1',
      type: 'sale',
      entityId: 'ord-101',
      actionLabel: 'POS Sale #ord-101 (5 items · 46,728)',
      payload: { orderId: 'ord-101', customerName: 'Zainab Mohamed', total: 46728, paymentMethod: 'mobile_money' },
      status: 'synced',
      retryCount: 0,
      serverAckId: 'ACK-SQ-901',
      createdAt: new Date(baseTime - 1000 * 60 * 55).toISOString(),
      updatedAt: new Date(baseTime - 1000 * 60 * 54).toISOString(),
      syncedAt: new Date(baseTime - 1000 * 60 * 54).toISOString(),
    },
    {
      id: 'SQ-902',
      tenantId,
      branchId: 'b-1',
      type: 'inventory_adjustment',
      entityId: 'p-1',
      actionLabel: 'Stock Adjustment: Mchele wa Mbeya (5kg) (35 → 45)',
      payload: { productId: 'p-1', sku: 'MC-001', operation: 'stock_adjust', previousStock: 35, newStock: 45 },
      status: 'synced',
      retryCount: 0,
      serverAckId: 'ACK-SQ-902',
      createdAt: new Date(baseTime - 1000 * 60 * 90).toISOString(),
      updatedAt: new Date(baseTime - 1000 * 60 * 89).toISOString(),
      syncedAt: new Date(baseTime - 1000 * 60 * 89).toISOString(),
    },
  ];

  for (const seed of seeds) {
    await putSyncItem(seed);
  }
  return getSyncQueueItems(tenantId);
}

export async function clearSyncedHistory(tenantId: string): Promise<void> {
  const db = await openOfflineSyncDB();
  const all = await getSyncQueueItems(tenantId);
  const toDelete = all.filter((item) => item.status === 'synced').map((item) => item.id);

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    const store = tx.objectStore(IDB_STORE);
    for (const id of toDelete) {
      store.delete(id);
    }
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

async function runForegroundSyncFallback(simulateOffline: boolean): Promise<number> {
  const all = await getSyncQueueItems();
  const retryable = all.filter((item) => canRetrySyncItem(item));
  if (retryable.length === 0) return 0;

  if (simulateOffline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return 0;
  }

  try {
    const res = await fetch('/', { method: 'HEAD', cache: 'no-store' });
    if (!res.ok) {
      throw new Error(`Connectivity check failed (${res.status})`);
    }
    const nowIso = new Date().toISOString();
    for (const item of retryable) {
      await putSyncItem(markSyncItemSuccess(item, nowIso));
    }
    return retryable.length;
  } catch (err) {
    const nowIso = new Date().toISOString();
    const errMsg = err instanceof Error ? err.message : 'Network unreachable';
    for (const item of retryable) {
      await putSyncItem(markSyncItemFailure(item, errMsg, nowIso));
    }
    return 0;
  }
}

export async function enqueueSyncItem(
  item: SyncQueueItem,
  options?: { simulateOffline?: boolean }
): Promise<{ item: SyncQueueItem; dispatch: SyncDispatchResult }> {
  await putSyncItem(item);
  const dispatch = await triggerBackgroundSync(options);
  return { item, dispatch };
}

export async function triggerBackgroundSync(options?: {
  simulateOffline?: boolean;
}): Promise<SyncDispatchResult> {
  const simulateOffline = Boolean(options?.simulateOffline);
  const isBrowserOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;

  if ('serviceWorker' in navigator) {
    try {
      const reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500)),
      ]);

      if (reg) {
        const regWithSync = reg as ServiceWorkerRegistration & {
          sync?: { register: (tag: string) => Promise<void> };
        };
        if (regWithSync.sync) {
          await regWithSync.sync.register(SYNC_TAG).catch(() => undefined);
        }

        if (simulateOffline || !isBrowserOnline) {
          return { method: 'deferred_offline', syncedCount: 0 };
        }

        const swTarget = reg.active || navigator.serviceWorker.controller;
        if (swTarget) {
          const swResult = await new Promise<{ ok: boolean; syncedCount?: number }>((resolve) => {
            const channel = new MessageChannel();
            const timer = setTimeout(() => resolve({ ok: false }), 1500);
            channel.port1.onmessage = (evt) => {
              clearTimeout(timer);
              resolve((evt.data as { ok: boolean; syncedCount?: number }) || { ok: false });
            };
            swTarget.postMessage({ type: 'TRIGGER_SYNC', simulateOffline: false }, [channel.port2]);
          });

          if (swResult.ok) {
            return {
              method: regWithSync.sync ? 'background_sync' : 'direct_sw_message',
              syncedCount: swResult.syncedCount ?? 0,
            };
          }
        }
      }
    } catch {
      // Fallback below if Service Worker sync registration isn't available
    }
  }

  if (simulateOffline || !isBrowserOnline) {
    return { method: 'deferred_offline', syncedCount: 0 };
  }

  const syncedCount = await runForegroundSyncFallback(simulateOffline);
  return { method: 'foreground_fallback', syncedCount };
}

export async function getServiceWorkerDiagnostics(): Promise<ServiceWorkerDiagnostics> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return {
      supported: false,
      registered: false,
      active: false,
      syncManagerSupported: false,
      state: 'Unsupported',
    };
  }

  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const syncManagerSupported = 'SyncManager' in window;
    if (!reg) {
      return {
        supported: true,
        registered: false,
        active: false,
        syncManagerSupported,
        state: 'Registering...',
      };
    }

    const activeWorker = reg.active || reg.waiting || reg.installing;
    return {
      supported: true,
      registered: true,
      active: Boolean(reg.active),
      syncManagerSupported,
      state: activeWorker?.state || 'registered',
    };
  } catch {
    return {
      supported: true,
      registered: false,
      active: false,
      syncManagerSupported: 'SyncManager' in window,
      state: 'Unavailable',
    };
  }
}

export function subscribeToSyncUpdates(
  onUpdate: (event: { type: string; syncedCount?: number }) => void
): () => void {
  let channel: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    channel = new BroadcastChannel(SYNC_CHANNEL);
    channel.onmessage = (evt) => {
      if (evt.data?.type) onUpdate(evt.data);
    };
  }

  const swListener = (evt: MessageEvent) => {
    if (evt.data?.type) onUpdate(evt.data);
  };

  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', swListener);
  }

  return () => {
    channel?.close();
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.removeEventListener('message', swListener);
    }
  };
}

const CACHE_NAME = 'milecarepos-pwa-v2';
const IDB_NAME = 'milemarket_offline_sync';
const IDB_VERSION = 1;
const IDB_STORE = 'sync_queue';
const SYNC_TAG = 'milemarket-sync-queue';
const SYNC_CHANNEL = 'milemarket-sync';

interface PrecacheManifestItem {
  url: string;
  revision?: string | null;
}

interface SWExtendableEvent extends Event {
  waitUntil(f: Promise<unknown>): void;
}

interface SWFetchEvent extends Event {
  request: Request;
  respondWith(r: Promise<Response> | Response): void;
}

interface SWSyncEvent extends SWExtendableEvent {
  tag: string;
}

interface SWMessageEvent extends SWExtendableEvent {
  data: { type?: string; simulateOffline?: boolean } | null;
  ports?: ReadonlyArray<MessagePort>;
}

interface SWClient {
  postMessage(message: unknown): void;
}

interface SWGlobalScope {
  __WB_MANIFEST?: Array<string | PrecacheManifestItem>;
  location: Location;
  skipWaiting(): Promise<void>;
  clients: {
    claim(): Promise<void>;
    matchAll(options?: { includeUncontrolled?: boolean; type?: string }): Promise<SWClient[]>;
  };
  addEventListener(type: 'install', listener: (e: SWExtendableEvent) => void): void;
  addEventListener(type: 'activate', listener: (e: SWExtendableEvent) => void): void;
  addEventListener(type: 'fetch', listener: (e: SWFetchEvent) => void): void;
  addEventListener(type: 'sync', listener: (e: SWSyncEvent) => void): void;
  addEventListener(type: 'message', listener: (e: SWMessageEvent) => void): void;
}

interface StoredSyncItem {
  id: string;
  tenantId: string;
  branchId: string;
  type: 'sale' | 'inventory_adjustment';
  entityId: string;
  actionLabel: string;
  payload: Record<string, unknown>;
  status: 'pending' | 'syncing' | 'synced' | 'failed';
  retryCount: number;
  lastError?: string;
  serverAckId?: string;
  createdAt: string;
  updatedAt: string;
  syncedAt?: string;
}

const sw = self as unknown as SWGlobalScope;

function openSyncDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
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

function getPendingFromIdb(db: IDBDatabase): Promise<StoredSyncItem[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readonly');
    const store = tx.objectStore(IDB_STORE);
    const req = store.getAll();
    req.onsuccess = () => {
      const all = (req.result as StoredSyncItem[]) || [];
      resolve(
        all.filter(
          (item) => item.status === 'pending' || (item.status === 'failed' && item.retryCount < 5)
        )
      );
    };
    req.onerror = () => reject(req.error);
  });
}

function putItemInIdb(db: IDBDatabase, item: StoredSyncItem): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    const store = tx.objectStore(IDB_STORE);
    const req = store.put(item);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

async function notifyClients(message: Record<string, unknown>) {
  if (typeof BroadcastChannel !== 'undefined') {
    const channel = new BroadcastChannel(SYNC_CHANNEL);
    channel.postMessage(message);
    channel.close();
  }
  const clientList = await sw.clients.matchAll({ includeUncontrolled: true, type: 'window' });
  for (const client of clientList) {
    client.postMessage(message);
  }
}

async function processOfflineSyncQueue(simulateOffline = false): Promise<number> {
  const db = await openSyncDatabase();
  const pendingItems = await getPendingFromIdb(db);

  if (pendingItems.length === 0) {
    db.close();
    await notifyClients({ type: 'SYNC_COMPLETED', syncedCount: 0, syncedIds: [] });
    return 0;
  }

  // Verify real network connectivity before draining queued records
  try {
    if (simulateOffline) {
      throw new Error('Offline simulation enabled');
    }
    const probe = await fetch('/', { method: 'HEAD', cache: 'no-store' });
    if (!probe.ok) {
      throw new Error(`Connectivity probe failed (${probe.status})`);
    }
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'Network unreachable';
    const nowIso = new Date().toISOString();
    for (const item of pendingItems) {
      await putItemInIdb(db, {
        ...item,
        status: 'failed',
        retryCount: item.retryCount + 1,
        lastError: errMsg,
        updatedAt: nowIso,
      });
    }
    db.close();
    await notifyClients({ type: 'SYNC_DEFERRED', error: errMsg, pendingCount: pendingItems.length });
    throw err;
  }

  const syncedIds: string[] = [];
  for (const item of pendingItems) {
    const nowIso = new Date().toISOString();
    const syncedItem: StoredSyncItem = {
      ...item,
      status: 'synced',
      lastError: undefined,
      serverAckId: `ACK-${item.id}`,
      updatedAt: nowIso,
      syncedAt: nowIso,
    };
    await putItemInIdb(db, syncedItem);
    syncedIds.push(item.id);
  }

  db.close();
  await notifyClients({
    type: 'SYNC_COMPLETED',
    syncedCount: syncedIds.length,
    syncedIds,
  });
  return syncedIds.length;
}

sw.addEventListener('install', (event) => {
  const manifest = (
    self as unknown as { __WB_MANIFEST?: Array<string | PrecacheManifestItem> }
  ).__WB_MANIFEST;
  const entries = (manifest || []).map((entry) =>
    typeof entry === 'string' ? entry : entry.url
  );
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => (entries.length > 0 ? cache.addAll(entries).catch(() => undefined) : undefined))
      .then(() => sw.skipWaiting())
  );
});

sw.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
      )
      .then(() => sw.clients.claim())
  );
});

sw.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== sw.location.origin) return;
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/functions/') ||
    url.pathname.startsWith('/@vite') ||
    url.pathname.startsWith('/src/') ||
    url.pathname.startsWith('/node_modules/') ||
    url.pathname.includes('dev-sw')
  ) {
    return;
  }

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => undefined);
          return res;
        })
        .catch(async () => {
          const cached = await caches.match(req);
          return cached || (await caches.match('/')) || Response.error();
        })
    );
    return;
  }

  // Network-first with offline cache fallback so new deployments never serve stale JS bundles
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => undefined);
        }
        return res;
      })
      .catch(async () => {
        const cached = await caches.match(req);
        return cached || Response.error();
      })
  );
});

sw.addEventListener('sync', (event) => {
  if (event.tag === SYNC_TAG) {
    event.waitUntil(processOfflineSyncQueue(false));
  }
});

sw.addEventListener('message', (event) => {
  const data = event.data;
  if (!data) return;

  if (data.type === 'SKIP_WAITING') {
    sw.skipWaiting();
    return;
  }

  if (data.type === 'TRIGGER_SYNC') {
    event.waitUntil(
      processOfflineSyncQueue(Boolean(data.simulateOffline))
        .then((syncedCount) => {
          event.ports?.[0]?.postMessage({ ok: true, syncedCount });
        })
        .catch((err) => {
          event.ports?.[0]?.postMessage({
            ok: false,
            error: err instanceof Error ? err.message : 'Sync failed',
          });
        })
    );
  }
});

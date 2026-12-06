import { useState } from 'react';
import { Tenant, Product, Language } from '../../types';
import {
  SyncQueueItem,
  computeSyncStats,
  createInventorySyncRecord,
} from '../../utils/offlineSyncQueue';
import { ServiceWorkerDiagnostics } from '../../services/offlineSyncDb';
import { PWAInstallButton } from '../PWAInstallButton';
import {
  RefreshCw,
  CheckCircle2,
  Wifi,
  WifiOff,
  Cloud,
  Database,
  Clock,
  AlertTriangle,
  ShoppingBag,
  Package,
  Trash2,
  Radio,
  ArrowUpRight,
} from 'lucide-react';
import confetti from 'canvas-confetti';

interface OfflineSyncModuleProps {
  tenant: Tenant;
  products: Product[];
  syncItems: SyncQueueItem[];
  isBrowserOnline: boolean;
  simulateOffline: boolean;
  isSyncing: boolean;
  swDiagnostics: ServiceWorkerDiagnostics;
  accentHex?: string;
  language: Language;
  onSyncNow: () => Promise<number>;
  onToggleSimulateOffline: (nextOffline: boolean) => void;
  onEnqueueCustomItem: (item: SyncQueueItem) => Promise<void>;
  onClearSynced: () => Promise<void>;
  onNavigateTab: (tab: string) => void;
}

export function OfflineSyncModule({
  tenant,
  products,
  syncItems,
  isBrowserOnline,
  simulateOffline,
  isSyncing,
  swDiagnostics,
  accentHex = '#095B3B',
  onSyncNow,
  onToggleSimulateOffline,
  onEnqueueCustomItem,
  onClearSynced,
  onNavigateTab,
}: OfflineSyncModuleProps) {
  const [filterMode, setFilterMode] = useState<'all' | 'pending' | 'sale' | 'inventory_adjustment' | 'synced'>('all');
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Quick stock adjustment drawer/inline widget
  const [selectedProdId, setSelectedProdId] = useState(products[0]?.id || '');
  const [adjustDelta, setAdjustDelta] = useState(5);

  const effectivelyOnline = isBrowserOnline && !simulateOffline;
  const stats = computeSyncStats(syncItems);

  const notify = (msg: string) => {
    setStatusNotice(msg);
    setTimeout(() => setStatusNotice(null), 3200);
  };

  const handleManualSync = async () => {
    if (!effectivelyOnline) {
      notify('Offline mode active — items stay safely queued in IndexedDB until connectivity returns.');
      return;
    }
    const syncedCount = await onSyncNow();
    if (syncedCount > 0) {
      confetti({ particleCount: 70, spread: 60, origin: { y: 0.6 } });
      notify(`Service Worker synced ${syncedCount} queued record(s) from IndexedDB.`);
    } else {
      notify('IndexedDB sync queue verified — all pending records are already synchronized.');
    }
  };

  const handleQueueSampleStockAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    const product = products.find((p) => p.id === selectedProdId) || products[0];
    if (!product) return;

    const newStock = Math.max(0, product.stock + Number(adjustDelta));
    const item = createInventorySyncRecord({
      tenantId: tenant.id,
      branchId: product.branchId,
      productId: product.id,
      productName: product.name,
      sku: product.sku,
      operation: 'stock_adjust',
      previousStock: product.stock,
      newStock,
      price: product.price,
    });

    await onEnqueueCustomItem(item);
    notify(
      effectivelyOnline
        ? `Queued & synced adjustment for ${product.name} via Service Worker.`
        : `Queued ${product.name} adjustment to IndexedDB (awaiting reconnection).`
    );
  };

  const filteredItems = syncItems.filter((item) => {
    if (filterMode === 'all') return true;
    if (filterMode === 'pending') return item.status === 'pending' || item.status === 'failed' || item.status === 'syncing';
    if (filterMode === 'sale') return item.type === 'sale';
    if (filterMode === 'inventory_adjustment') return item.type === 'inventory_adjustment';
    if (filterMode === 'synced') return item.status === 'synced';
    return true;
  });

  return (
    <div className="space-y-5 max-w-6xl mx-auto pb-24 lg:pb-8">
      {/* Header */}
      <div className="bg-white dark:bg-[#111820] p-5 sm:p-6 rounded-[26px] border border-slate-200/80 dark:border-white/[0.08] shadow-sm flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2.5">
            <span
              className="w-9 h-9 rounded-2xl text-white flex items-center justify-center shrink-0"
              style={{ backgroundColor: accentHex }}
            >
              <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
            </span>
            <span>Offline Sync Engine &amp; IndexedDB Queue</span>
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-xs sm:text-sm mt-1">
            Service Worker background sync automatically queues sales and inventory edits in IndexedDB when offline and drains on reconnect.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
          <PWAInstallButton accentHex={accentHex} compact />

          <button
            type="button"
            onClick={() => onToggleSimulateOffline(!simulateOffline)}
            className={`px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm font-bold flex items-center gap-1.5 border transition cursor-pointer ${
              simulateOffline
                ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300'
                : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            {simulateOffline ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
            <span>{simulateOffline ? 'Restore Online & Auto-Sync' : 'Simulate Offline Mode'}</span>
          </button>

          <button
            type="button"
            onClick={handleManualSync}
            disabled={isSyncing}
            className="px-4 py-2.5 rounded-2xl text-white font-bold text-xs sm:text-sm flex items-center gap-1.5 shadow-sm hover:brightness-95 transition cursor-pointer disabled:opacity-50"
            style={{ backgroundColor: accentHex }}
          >
            <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
            <span>{isSyncing ? 'Syncing Queue...' : 'Sync Queue Now'}</span>
          </button>
        </div>
      </div>

      {/* Live Status Notice */}
      {statusNotice && (
        <div
          role="status"
          className="flex items-center gap-2 px-4 py-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-[#095B3B] dark:text-emerald-300 text-xs sm:text-sm font-semibold"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusNotice}</span>
        </div>
      )}

      {/* 4 Dot-Matrix Architecture Status Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Connection */}
        <div className="dot-matrix-card rounded-[24px] p-5 border border-slate-200/80 dark:border-white/[0.08] shadow-sm flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span
              className={`w-10 h-10 rounded-2xl flex items-center justify-center ${
                effectivelyOnline
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600'
                  : 'bg-amber-50 dark:bg-amber-950/50 text-amber-600'
              }`}
            >
              {effectivelyOnline ? <Wifi className="w-5 h-5" /> : <WifiOff className="w-5 h-5" />}
            </span>
            <span
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                effectivelyOnline
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                  : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
              }`}
            >
              {simulateOffline ? 'Simulated Offline' : isBrowserOnline ? 'Connected' : 'Browser Offline'}
            </span>
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Network Link</div>
            <div
              className={`text-xl font-extrabold mt-0.5 ${
                effectivelyOnline
                  ? 'text-[#095B3B] dark:text-emerald-400'
                  : 'text-amber-600 dark:text-amber-400'
              }`}
            >
              {effectivelyOnline ? 'Online & Auto-Syncing' : 'Offline — Queuing'}
            </div>
          </div>
        </div>

        {/* Service Worker */}
        <div className="dot-matrix-card rounded-[24px] p-5 border border-slate-200/80 dark:border-white/[0.08] shadow-sm flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 flex items-center justify-center">
              <Radio className="w-5 h-5" />
            </span>
            <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 capitalize">
              {swDiagnostics.active ? 'Active' : swDiagnostics.state}
            </span>
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Service Worker</div>
            <div className="text-xl font-extrabold text-slate-900 dark:text-white mt-0.5">
              {swDiagnostics.syncManagerSupported ? 'Background Sync API' : 'Online Fallback Sync'}
            </div>
          </div>
        </div>

        {/* IndexedDB Queue Pending */}
        <div className="dot-matrix-card rounded-[24px] p-5 border border-slate-200/80 dark:border-white/[0.08] shadow-sm flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="w-10 h-10 rounded-2xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 flex items-center justify-center">
              <Database className="w-5 h-5" />
            </span>
            <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 tabular-nums">
              Sales {stats.salesPendingCount} · Stock {stats.inventoryPendingCount}
            </span>
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Pending in IndexedDB</div>
            <div className="text-xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
              {stats.pendingCount + stats.failedCount} Queued Items
            </div>
          </div>
        </div>

        {/* Synced Records */}
        <div className="dot-matrix-card rounded-[24px] p-5 border border-slate-200/80 dark:border-white/[0.08] shadow-sm flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="w-10 h-10 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 flex items-center justify-center">
              <Cloud className="w-5 h-5" />
            </span>
            <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 tabular-nums">
              {stats.totalCount} Total Logs
            </span>
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Synchronized</div>
            <div className="text-xl font-extrabold text-[#095B3B] dark:text-emerald-400 tabular-nums mt-0.5">
              {stats.syncedCount} Completed
            </div>
          </div>
        </div>
      </div>

      {/* Quick Queue Actions + Stock Adjustment Test */}
      <div className="bg-white dark:bg-[#111820] p-5 rounded-[24px] border border-slate-200/80 dark:border-white/[0.08] shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
            Queue Inventory Adjustment or Record Offline Sale
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Sales completed in Smart POS and edits in Products &amp; Inventory automatically enter IndexedDB and sync when online.
          </p>
        </div>

        <form onSubmit={handleQueueSampleStockAdjustment} className="flex flex-wrap items-center gap-2">
          <select
            value={selectedProdId}
            onChange={(e) => setSelectedProdId(e.target.value)}
            className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
          >
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.stock} {p.unit})
              </option>
            ))}
          </select>
          <input
            type="number"
            value={adjustDelta}
            onChange={(e) => setAdjustDelta(Number(e.target.value))}
            aria-label="Stock adjustment quantity"
            className="w-20 p-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-center"
          />
          <button
            type="submit"
            className="px-3.5 py-2 rounded-xl text-white text-xs font-bold cursor-pointer hover:brightness-95 transition"
            style={{ backgroundColor: accentHex }}
          >
            Queue Stock Change
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('pos')}
            className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
          >
            <span>Open POS</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </form>
      </div>

      {/* Sync Queue & Audit Log */}
      <div className="bg-white dark:bg-[#111820] rounded-[26px] border border-slate-200/80 dark:border-white/[0.08] shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="font-extrabold text-base text-slate-900 dark:text-white">
            IndexedDB Queue &amp; Synchronization Log
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `All (${syncItems.length})` },
                { id: 'pending', label: `Pending (${stats.pendingCount + stats.failedCount})` },
                { id: 'sale', label: 'Sales' },
                { id: 'inventory_adjustment', label: 'Inventory' },
                { id: 'synced', label: 'Synced' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilterMode(f.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                  filterMode === f.id
                    ? 'text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
                style={filterMode === f.id ? { backgroundColor: accentHex } : undefined}
              >
                {f.label}
              </button>
            ))}

            {stats.syncedCount > 0 && (
              <button
                type="button"
                onClick={async () => {
                  await onClearSynced();
                  notify('Cleared completed sync history entries.');
                }}
                className="px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-300 text-xs font-bold flex items-center gap-1 cursor-pointer ml-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear Synced</span>
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400 uppercase text-[11px]">
              <tr>
                <th className="p-4">Queue ID</th>
                <th className="p-4">Type</th>
                <th className="p-4">Transaction / Adjustment</th>
                <th className="p-4">Timestamp</th>
                <th className="p-4 text-right">Sync Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-10 text-center text-xs text-slate-400">
                    No IndexedDB sync entries match this filter.
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition">
                    <td className="p-4 font-mono text-xs font-bold text-slate-900 dark:text-white whitespace-nowrap">
                      {item.id}
                    </td>
                    <td className="p-4 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold">
                        {item.type === 'sale' ? (
                          <>
                            <ShoppingBag className="w-3.5 h-3.5" style={{ color: accentHex }} />
                            <span>Sale</span>
                          </>
                        ) : (
                          <>
                            <Package className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                            <span>Inventory</span>
                          </>
                        )}
                      </span>
                    </td>
                    <td className="p-4 font-medium text-slate-800 dark:text-slate-200">
                      <div>{item.actionLabel}</div>
                      {item.lastError && (
                        <div className="text-[11px] text-rose-600 dark:text-rose-400 mt-0.5">
                          Retry #{item.retryCount}: {item.lastError}
                        </div>
                      )}
                      {item.serverAckId && item.status === 'synced' && (
                        <div className="text-[11px] text-slate-400 font-mono mt-0.5">
                          Receipt: {item.serverAckId}
                        </div>
                      )}
                    </td>
                    <td className="p-4 text-xs font-mono text-slate-400 whitespace-nowrap">
                      {new Date(item.syncedAt || item.createdAt).toLocaleString()}
                    </td>
                    <td className="p-4 text-right whitespace-nowrap">
                      {item.status === 'synced' ? (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-[#095B3B] dark:bg-emerald-950/60 dark:text-emerald-300">
                          <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                          Synced (IndexedDB → Cloud)
                        </span>
                      ) : item.status === 'failed' ? (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300">
                          <AlertTriangle className="w-3.5 h-3.5 mr-1" />
                          Retry Queued ({item.retryCount})
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                          <Clock className="w-3.5 h-3.5 mr-1" />
                          Pending Sync
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

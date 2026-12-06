import type { Order } from '../types';

export type SyncEntityType = 'sale' | 'inventory_adjustment';
export type SyncQueueStatus = 'pending' | 'syncing' | 'synced' | 'failed';

export interface SyncQueueItem {
  id: string;
  tenantId: string;
  branchId: string;
  type: SyncEntityType;
  entityId: string;
  actionLabel: string;
  payload: Record<string, unknown>;
  status: SyncQueueStatus;
  retryCount: number;
  lastError?: string;
  serverAckId?: string;
  createdAt: string;
  updatedAt: string;
  syncedAt?: string;
}

export interface SyncQueueStats {
  totalCount: number;
  pendingCount: number;
  failedCount: number;
  syncedCount: number;
  salesPendingCount: number;
  inventoryPendingCount: number;
}

export function createSaleSyncRecord(
  order: Order,
  now = new Date()
): SyncQueueItem {
  const iso = now.toISOString();
  const itemCount = order.items.reduce((sum, item) => sum + item.quantity, 0);
  return {
    id: `SQ-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    tenantId: order.tenantId,
    branchId: order.branchId,
    type: 'sale',
    entityId: order.id,
    actionLabel: `POS Sale #${order.id} (${itemCount} items · ${order.total.toLocaleString()})`,
    payload: {
      orderId: order.id,
      customerName: order.customerName || 'Walk-in Customer',
      total: order.total,
      discount: order.discount,
      paymentMethod: order.paymentMethod,
      items: order.items.map((item) => ({
        productId: item.productId,
        productName: item.productName,
        quantity: item.quantity,
      })),
    },
    status: 'pending',
    retryCount: 0,
    createdAt: iso,
    updatedAt: iso,
  };
}

export function createInventorySyncRecord(params: {
  tenantId: string;
  branchId: string;
  productId: string;
  productName: string;
  sku: string;
  operation: 'create' | 'update' | 'delete' | 'stock_adjust';
  previousStock?: number;
  newStock: number;
  price?: number;
  now?: Date;
}): SyncQueueItem {
  const iso = (params.now ?? new Date()).toISOString();
  const deltaText =
    typeof params.previousStock === 'number'
      ? `${params.previousStock} → ${params.newStock}`
      : `Stock: ${params.newStock}`;

  const opLabel =
    params.operation === 'create'
      ? 'New Product'
      : params.operation === 'delete'
      ? 'Delete Product'
      : params.operation === 'stock_adjust'
      ? 'Stock Adjustment'
      : 'Inventory Update';

  return {
    id: `SQ-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    tenantId: params.tenantId,
    branchId: params.branchId,
    type: 'inventory_adjustment',
    entityId: params.productId,
    actionLabel: `${opLabel}: ${params.productName} (${deltaText})`,
    payload: {
      productId: params.productId,
      productName: params.productName,
      sku: params.sku,
      operation: params.operation,
      previousStock: params.previousStock ?? null,
      newStock: params.newStock,
      price: params.price ?? null,
    },
    status: 'pending',
    retryCount: 0,
    createdAt: iso,
    updatedAt: iso,
  };
}

export function markSyncItemSuccess(
  item: SyncQueueItem,
  syncedAtIso: string,
  serverAckId?: string
): SyncQueueItem {
  return {
    ...item,
    status: 'synced',
    lastError: undefined,
    serverAckId: serverAckId || `ACK-${item.id}`,
    updatedAt: syncedAtIso,
    syncedAt: syncedAtIso,
  };
}

export function markSyncItemFailure(
  item: SyncQueueItem,
  errorMsg: string,
  nowIso: string
): SyncQueueItem {
  return {
    ...item,
    status: 'failed',
    retryCount: item.retryCount + 1,
    lastError: errorMsg,
    updatedAt: nowIso,
  };
}

export function canRetrySyncItem(item: SyncQueueItem, maxRetries = 5): boolean {
  return item.status === 'pending' || (item.status === 'failed' && item.retryCount < maxRetries);
}

export function nextRetryBackoffMs(retryCount: number): number {
  const safeCount = Math.max(0, Math.min(6, retryCount));
  return 1000 * Math.pow(2, safeCount);
}

export function computeSyncStats(items: SyncQueueItem[]): SyncQueueStats {
  let pendingCount = 0;
  let failedCount = 0;
  let syncedCount = 0;
  let salesPendingCount = 0;
  let inventoryPendingCount = 0;

  for (const item of items) {
    if (item.status === 'pending' || item.status === 'syncing') {
      pendingCount += 1;
      if (item.type === 'sale') salesPendingCount += 1;
      else inventoryPendingCount += 1;
    } else if (item.status === 'failed') {
      failedCount += 1;
      if (item.type === 'sale') salesPendingCount += 1;
      else inventoryPendingCount += 1;
    } else if (item.status === 'synced') {
      syncedCount += 1;
    }
  }

  return {
    totalCount: items.length,
    pendingCount,
    failedCount,
    syncedCount,
    salesPendingCount,
    inventoryPendingCount,
  };
}

export function sortSyncItemsNewestFirst(items: SyncQueueItem[]): SyncQueueItem[] {
  return [...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

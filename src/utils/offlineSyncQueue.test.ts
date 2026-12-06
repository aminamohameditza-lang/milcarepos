import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createSaleSyncRecord,
  createInventorySyncRecord,
  markSyncItemSuccess,
  markSyncItemFailure,
  canRetrySyncItem,
  nextRetryBackoffMs,
  computeSyncStats,
  sortSyncItemsNewestFirst,
} from './offlineSyncQueue.ts';
import type { Order } from '../types/index.ts';

test('createSaleSyncRecord and createInventorySyncRecord create structured pending items', () => {
  const order: Order = {
    id: 'ORD-555111',
    tenantId: 't-1',
    branchId: 'b-1',
    customerName: 'Zainab Mohamed',
    items: [
      { productId: 'p-1', productName: 'Mchele', quantity: 2, unitPrice: 15000, total: 30000 },
    ],
    subtotal: 30000,
    tax: 5400,
    discount: 0,
    total: 35400,
    paymentMethod: 'cash',
    paymentStatus: 'paid',
    cashierName: 'Neema',
    createdAt: '2026-12-05T10:00:00.000Z',
  };

  const saleRec = createSaleSyncRecord(order, new Date('2026-12-05T10:00:01.000Z'));
  assert.equal(saleRec.type, 'sale');
  assert.equal(saleRec.status, 'pending');
  assert.equal(saleRec.entityId, 'ORD-555111');
  assert.match(saleRec.actionLabel, /POS Sale #ORD-555111/);

  const invRec = createInventorySyncRecord({
    tenantId: 't-1',
    branchId: 'b-1',
    productId: 'p-2',
    productName: 'Sukari 1kg',
    sku: 'SU-002',
    operation: 'stock_adjust',
    previousStock: 8,
    newStock: 30,
    now: new Date('2026-12-05T10:01:00.000Z'),
  });
  assert.equal(invRec.type, 'inventory_adjustment');
  assert.equal(invRec.status, 'pending');
  assert.match(invRec.actionLabel, /8 → 30/);
});

test('markSyncItemSuccess, markSyncItemFailure, and computeSyncStats track queue lifecycle', () => {
  const invRec = createInventorySyncRecord({
    tenantId: 't-1',
    branchId: 'b-1',
    productId: 'p-1',
    productName: 'Mchele',
    sku: 'MC-001',
    operation: 'update',
    previousStock: 45,
    newStock: 40,
    now: new Date('2026-12-05T10:00:00.000Z'),
  });

  const failed = markSyncItemFailure(invRec, 'Network offline', '2026-12-05T10:02:00.000Z');
  assert.equal(failed.status, 'failed');
  assert.equal(failed.retryCount, 1);
  assert.equal(canRetrySyncItem(failed), true);
  assert.equal(nextRetryBackoffMs(failed.retryCount), 2000);

  const synced = markSyncItemSuccess(failed, '2026-12-05T10:03:00.000Z', 'ACK-999');
  assert.equal(synced.status, 'synced');
  assert.equal(synced.serverAckId, 'ACK-999');
  assert.equal(synced.lastError, undefined);

  const pendingSale = createSaleSyncRecord(
    {
      id: 'ORD-1',
      tenantId: 't-1',
      branchId: 'b-1',
      items: [],
      subtotal: 0,
      tax: 0,
      discount: 0,
      total: 12000,
      paymentMethod: 'cash',
      paymentStatus: 'paid',
      cashierName: 'Amina',
      createdAt: '2026-12-05T10:04:00.000Z',
    },
    new Date('2026-12-05T10:04:00.000Z')
  );

  const stats = computeSyncStats([synced, pendingSale]);
  assert.equal(stats.totalCount, 2);
  assert.equal(stats.pendingCount, 1);
  assert.equal(stats.syncedCount, 1);
  assert.equal(stats.salesPendingCount, 1);
  assert.equal(stats.inventoryPendingCount, 0);

  const sorted = sortSyncItemsNewestFirst([synced, pendingSale]);
  assert.equal(sorted[0].id, pendingSale.id);
});

import { Product, Branch } from '../types';

export type StockSeverity = 'out_of_stock' | 'critical' | 'low';

export interface SafetyStockAlert {
  id: string;
  product: Product;
  branchId: string;
  branchName: string;
  stock: number;
  safetyStock: number;
  deficit: number;
  percentageRemaining: number;
  severity: StockSeverity;
  suggestedReorder: number;
}

export interface BranchStockBreakdown {
  branchId: string;
  branchName: string;
  alertCount: number;
  outOfStockCount: number;
  criticalCount: number;
}

export interface SafetyStockSummary {
  totalAlerts: number;
  outOfStockCount: number;
  criticalCount: number;
  lowStockCount: number;
  branchBreakdown: BranchStockBreakdown[];
  alerts: SafetyStockAlert[];
}

export function classifyStockSeverity(stock: number, safetyStock: number): StockSeverity {
  if (stock <= 0) {
    return 'out_of_stock';
  }
  const halfThreshold = Math.max(1, Math.floor(safetyStock * 0.5));
  if (stock <= halfThreshold) {
    return 'critical';
  }
  return 'low';
}

export function isProductBelowSafetyStock(product: Product): boolean {
  if (product.stock <= 0) {
    return true;
  }
  return product.stock <= product.minStockAlert;
}

export function calculateSuggestedReorder(stock: number, safetyStock: number): number {
  const targetBuffer = Math.max(safetyStock * 2, safetyStock + 10);
  const reorder = targetBuffer - Math.max(0, stock);
  return Math.max(5, Math.ceil(reorder / 5) * 5); // Rounded to multiple of 5, minimum 5
}

export function analyzeSafetyStock(
  products: Product[],
  branches: Branch[]
): SafetyStockSummary {
  const branchMap = new Map<string, string>();
  for (const b of branches) {
    branchMap.set(b.id, b.name);
  }

  const alerts: SafetyStockAlert[] = [];
  const branchCounts = new Map<
    string,
    { branchName: string; alertCount: number; outOfStockCount: number; criticalCount: number }
  >();

  // Initialize all known branches so zero-alert branches can still be shown in breakdown if desired
  for (const b of branches) {
    branchCounts.set(b.id, {
      branchName: b.name,
      alertCount: 0,
      outOfStockCount: 0,
      criticalCount: 0,
    });
  }

  let outOfStockCount = 0;
  let criticalCount = 0;
  let lowStockCount = 0;

  for (const product of products) {
    if (isProductBelowSafetyStock(product)) {
      const branchName = branchMap.get(product.branchId) || 'Main Branch';
      const severity = classifyStockSeverity(product.stock, product.minStockAlert);
      const deficit = Math.max(0, product.minStockAlert - product.stock);
      const percentageRemaining =
        product.minStockAlert > 0
          ? Math.max(0, Math.round((product.stock / product.minStockAlert) * 100))
          : 0;
      const suggestedReorder = calculateSuggestedReorder(product.stock, product.minStockAlert);

      if (severity === 'out_of_stock') {
        outOfStockCount += 1;
      } else if (severity === 'critical') {
        criticalCount += 1;
      } else {
        lowStockCount += 1;
      }

      const branchStat = branchCounts.get(product.branchId) || {
        branchName,
        alertCount: 0,
        outOfStockCount: 0,
        criticalCount: 0,
      };
      branchStat.alertCount += 1;
      if (severity === 'out_of_stock') branchStat.outOfStockCount += 1;
      if (severity === 'critical') branchStat.criticalCount += 1;
      branchCounts.set(product.branchId, branchStat);

      alerts.push({
        id: product.id,
        product,
        branchId: product.branchId,
        branchName,
        stock: product.stock,
        safetyStock: product.minStockAlert,
        deficit,
        percentageRemaining,
        severity,
        suggestedReorder,
      });
    }
  }

  // Sort alerts by priority: out_of_stock first, then critical, then low; secondary by deficit descending
  const severityRank: Record<StockSeverity, number> = {
    out_of_stock: 0,
    critical: 1,
    low: 2,
  };

  alerts.sort((a, b) => {
    const diff = severityRank[a.severity] - severityRank[b.severity];
    if (diff !== 0) return diff;
    return b.deficit - a.deficit;
  });

  const branchBreakdown: BranchStockBreakdown[] = Array.from(branchCounts.entries()).map(
    ([branchId, stat]) => ({
      branchId,
      branchName: stat.branchName,
      alertCount: stat.alertCount,
      outOfStockCount: stat.outOfStockCount,
      criticalCount: stat.criticalCount,
    })
  );

  return {
    totalAlerts: alerts.length,
    outOfStockCount,
    criticalCount,
    lowStockCount,
    branchBreakdown,
    alerts,
  };
}

export interface FilterAlertOptions {
  branchId?: string;
  severity?: string;
  searchQuery?: string;
}

export function filterSafetyStockAlerts(
  alerts: SafetyStockAlert[],
  options: FilterAlertOptions = {}
): SafetyStockAlert[] {
  const { branchId, severity, searchQuery } = options;
  const q = (searchQuery || '').trim().toLowerCase();

  return alerts.filter((alert) => {
    if (branchId && branchId !== 'all' && alert.branchId !== branchId) {
      return false;
    }

    if (severity && severity !== 'all' && alert.severity !== severity) {
      return false;
    }

    if (q) {
      const matchName = alert.product.name.toLowerCase().includes(q);
      const matchSku = alert.product.sku.toLowerCase().includes(q);
      const matchCategory = alert.product.category.toLowerCase().includes(q);
      const matchBranch = alert.branchName.toLowerCase().includes(q);
      if (!matchName && !matchSku && !matchCategory && !matchBranch) {
        return false;
      }
    }

    return true;
  });
}

export function computeRestockedProduct(product: Product, quantityToAdd: number): Product {
  const safeQty = Math.max(1, Math.round(quantityToAdd));
  return {
    ...product,
    stock: Math.max(0, product.stock + safeQty),
  };
}

export function generateSafetyStockCsv(alerts: SafetyStockAlert[], tenantName: string): string {
  const headers = ['Product Name', 'SKU', 'Category', 'Branch', 'Current Stock', 'Safety Level', 'Deficit', 'Severity', 'Suggested Reorder'];
  const rows = alerts.map((a) => [
    `"${a.product.name.replace(/"/g, '""')}"`,
    `"${a.product.sku}"`,
    `"${a.product.category}"`,
    `"${a.branchName.replace(/"/g, '""')}"`,
    a.stock,
    a.safetyStock,
    a.deficit,
    a.severity.replace('_', ' ').toUpperCase(),
    a.suggestedReorder,
  ]);

  return [`# Safety Stock Alerts Export - ${tenantName}`, headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
}

import { useMemo, useState } from 'react';
import { Language, Product } from '../types';
import { AlertTriangle, CheckCircle2, Search, SlidersHorizontal, X } from 'lucide-react';

interface MinStockConfigModalProps {
  products: Product[];
  language: Language;
  onClose: () => void;
  onSaveThresholds: (updatedProducts: Product[]) => void;
}

export function MinStockConfigModal({
  products,
  language,
  onClose,
  onSaveThresholds,
}: MinStockConfigModalProps) {
  const isSwahili = language === 'sw';
  const [searchQuery, setSearchQuery] = useState('');
  const [defaultBulkLevel, setDefaultBulkLevel] = useState<number>(10);
  const [thresholds, setThresholds] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {};
    for (const p of products) {
      initial[p.id] = p.minStockAlert;
    }
    return initial;
  });

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
    );
  }, [products, searchQuery]);

  const modifiedCount = useMemo(() => {
    return products.filter((p) => (thresholds[p.id] ?? p.minStockAlert) !== p.minStockAlert).length;
  }, [products, thresholds]);

  const belowThresholdCount = useMemo(() => {
    return products.filter((p) => {
      const minLevel = thresholds[p.id] ?? p.minStockAlert;
      return p.stock <= minLevel;
    }).length;
  }, [products, thresholds]);

  const handleThresholdChange = (productId: string, rawValue: string) => {
    const num = Math.max(0, Math.round(Number(rawValue) || 0));
    setThresholds((prev) => ({ ...prev, [productId]: num }));
  };

  const handleApplyToVisible = () => {
    const safeLevel = Math.max(0, Math.round(Number(defaultBulkLevel) || 0));
    setThresholds((prev) => {
      const next = { ...prev };
      for (const p of filteredProducts) {
        next[p.id] = safeLevel;
      }
      return next;
    });
  };

  const handleSaveAll = () => {
    const changed = products
      .filter((p) => (thresholds[p.id] ?? p.minStockAlert) !== p.minStockAlert)
      .map((p) => ({
        ...p,
        minStockAlert: Math.max(0, thresholds[p.id] ?? p.minStockAlert),
        updatedAt: new Date().toISOString(),
      }));

    if (changed.length > 0) {
      onSaveThresholds(changed);
    } else {
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Configure Minimum Stock Levels"
    >
      <div className="bg-white dark:bg-slate-900 max-w-3xl w-full rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl text-slate-900 dark:text-white my-auto max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <SlidersHorizontal className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold">
                {isSwahili ? 'Weka Kiwango cha Chini cha Akiba' : 'Configure Minimum Stock Levels'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isSwahili
                  ? 'Weka kiwango cha tahadhari kwa kila bidhaa ili kupata arifa kwenye dashibodi.'
                  : 'Define minimum stock thresholds per product. Dashboard warnings trigger whenever stock drops to or below these levels.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close minimum stock configuration"
            className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search & Bulk Helper Toolbar */}
        <div className="px-6 py-3.5 bg-slate-50 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter products by name, SKU, or category..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none focus:ring-2 focus:ring-[#0d6b43]"
            />
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="bulk-min-level-input" className="text-xs font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
              Set visible to:
            </label>
            <input
              id="bulk-min-level-input"
              type="number"
              min={0}
              value={defaultBulkLevel}
              onChange={(e) => setDefaultBulkLevel(Math.max(0, Number(e.target.value) || 0))}
              className="w-16 px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-center tabular-nums"
            />
            <button
              type="button"
              onClick={handleApplyToVisible}
              className="px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              Apply
            </button>
          </div>
        </div>

        {/* Product Threshold List */}
        <div className="p-6 overflow-y-auto flex-1">
          {filteredProducts.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              No products match your search query.
            </div>
          ) : (
            <div className="border border-slate-200 dark:border-slate-700 rounded-2xl overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 uppercase text-[10px]">
                  <tr>
                    <th className="p-3.5">Product &amp; SKU</th>
                    <th className="p-3.5">Current Stock</th>
                    <th className="p-3.5">Minimum Stock Level</th>
                    <th className="p-3.5">Alert Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredProducts.map((product) => {
                    const currentMin = thresholds[product.id] ?? product.minStockAlert;
                    const isBelow = product.stock <= currentMin;
                    const isModified = currentMin !== product.minStockAlert;

                    return (
                      <tr key={product.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                        <td className="p-3.5">
                          <div className="font-bold text-slate-900 dark:text-white">{product.name}</div>
                          <div className="font-mono text-[11px] text-slate-400">{product.sku} · {product.category}</div>
                        </td>
                        <td className="p-3.5 font-semibold tabular-nums">
                          {product.stock} {product.unit}
                        </td>
                        <td className="p-3.5">
                          <div className="flex items-center gap-2">
                            <input
                              type="number"
                              min={0}
                              aria-label={`Minimum stock level for ${product.name}`}
                              value={currentMin}
                              onChange={(e) => handleThresholdChange(product.id, e.target.value)}
                              className={`w-24 px-3 py-1.5 rounded-xl border text-xs font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0d6b43] ${
                                isModified
                                  ? 'bg-emerald-50/70 dark:bg-emerald-950/40 border-[#0d6b43] text-[#0d6b43] dark:text-emerald-300'
                                  : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                              }`}
                            />
                            <span className="text-slate-400">{product.unit}</span>
                          </div>
                        </td>
                        <td className="p-3.5">
                          {isBelow ? (
                            <span className="inline-flex items-center gap-1 font-bold text-amber-700 dark:text-amber-400">
                              <AlertTriangle className="w-3.5 h-3.5" /> Warning Active
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 font-semibold text-[#0d6b43] dark:text-emerald-400">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Healthy
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            <span className="font-bold text-amber-600 dark:text-amber-400">{belowThresholdCount}</span>{' '}
            product{belowThresholdCount === 1 ? '' : 's'} below minimum threshold
            {modifiedCount > 0 ? ` · ${modifiedCount} unsaved change${modifiedCount === 1 ? '' : 's'}` : ''}
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSaveAll}
              className="px-5 py-2.5 rounded-xl bg-[#0d6b43] hover:bg-[#094e31] text-white text-xs font-bold shadow cursor-pointer transition"
            >
              Save Minimum Levels
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

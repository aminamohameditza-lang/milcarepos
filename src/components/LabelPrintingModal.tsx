import { useMemo, useState } from 'react';
import { Product, Tenant } from '../types';
import { buildProductQrPayload } from '../utils/productIdentifiers';
import { ProductBarcodeSvg, ProductQrCodeSvg } from './ProductCodeGraphic';
import { Barcode, CheckSquare, Minus, Plus, Printer, QrCode, Search, Square, X } from 'lucide-react';

export type LabelMode = 'qr' | 'barcode' | 'combined';
export type LabelSize = 'small' | 'standard' | 'large';

interface LabelPrintingModalProps {
  tenant: Tenant;
  products: Product[];
  initialProductId?: string;
  initialMode?: LabelMode;
  onClose: () => void;
}

const SIZE_PRESETS: Record<
  LabelSize,
  {
    label: string;
    dimensions: string;
    cardStyle: string;
    qrSize: number;
    barcodeHeight: number;
    barcodeWidth: number;
  }
> = {
  small: {
    label: 'Small Sticker',
    dimensions: '38 × 25 mm',
    cardStyle: 'w-[180px] p-2.5',
    qrSize: 64,
    barcodeHeight: 34,
    barcodeWidth: 1.15,
  },
  standard: {
    label: 'Standard Thermal',
    dimensions: '50 × 30 mm',
    cardStyle: 'w-[240px] p-3',
    qrSize: 88,
    barcodeHeight: 44,
    barcodeWidth: 1.4,
  },
  large: {
    label: 'Large Carton',
    dimensions: '70 × 40 mm',
    cardStyle: 'w-[310px] p-4',
    qrSize: 108,
    barcodeHeight: 54,
    barcodeWidth: 1.65,
  },
};

export function LabelPrintingModal({
  tenant,
  products,
  initialProductId,
  initialMode = 'combined',
  onClose,
}: LabelPrintingModalProps) {
  const [labelMode, setLabelMode] = useState<LabelMode>(initialMode);
  const [labelSize, setLabelSize] = useState<LabelSize>('standard');
  const [searchQuery, setSearchQuery] = useState('');
  const [quantities, setQuantities] = useState<Record<string, number>>(() => {
    if (initialProductId) {
      return { [initialProductId]: 2 };
    }
    const init: Record<string, number> = {};
    products.slice(0, 3).forEach((p) => {
      init[p.id] = 1;
    });
    return init;
  });

  const currencySymbol =
    tenant.currency === 'TZS' ? 'TSh ' : tenant.currency === 'KES' ? 'KES ' : `${tenant.currency} `;

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q)
    );
  }, [products, searchQuery]);

  const labelItems = useMemo(() => {
    const expanded: { key: string; product: Product; copyNumber: number }[] = [];
    for (const p of products) {
      const count = quantities[p.id] || 0;
      for (let i = 1; i <= count; i++) {
        expanded.push({ key: `${p.id}-copy-${i}`, product: p, copyNumber: i });
      }
    }
    return expanded;
  }, [products, quantities]);

  const setProductCopies = (productId: string, nextCount: number) => {
    const clamped = Math.max(0, Math.min(50, nextCount));
    setQuantities((prev) => ({ ...prev, [productId]: clamped }));
  };

  const selectAllFiltered = () => {
    setQuantities((prev) => {
      const next = { ...prev };
      filteredProducts.forEach((p) => {
        if (!next[p.id]) next[p.id] = 1;
      });
      return next;
    });
  };

  const clearAll = () => {
    setQuantities({});
  };

  const handlePrint = () => {
    if (labelItems.length === 0) return;
    document.body.classList.add('printing-labels');
    const cleanup = () => {
      document.body.classList.remove('printing-labels');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    setTimeout(() => {
      window.print();
      setTimeout(cleanup, 1200);
    }, 80);
  };

  const preset = SIZE_PRESETS[labelSize];

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Product Label Printing Studio"
    >
      <div className="bg-white dark:bg-slate-900 max-w-6xl w-full rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Printer className="w-5 h-5 text-[#0d6b43]" /> Product Label Printing Studio
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Print QR labels, Code 128 / EAN-13 barcode labels, or combined labels across multiple products.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={labelItems.length === 0}
              onClick={handlePrint}
              className="px-4 py-2 rounded-xl bg-[#0d6b43] hover:bg-[#094e31] disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 shadow cursor-pointer"
            >
              <Printer className="w-4 h-4" /> Print {labelItems.length} Label{labelItems.length === 1 ? '' : 's'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close label printing"
              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Configuration Bar */}
        <div className="px-6 py-3 bg-slate-50 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-bold text-slate-500 mr-1">Label Type:</span>
            {[
              { id: 'qr' as const, label: 'QR Code Only', icon: QrCode },
              { id: 'barcode' as const, label: 'Barcode Only', icon: Barcode },
              { id: 'combined' as const, label: 'QR + Barcode', icon: Printer },
            ].map((opt) => {
              const Icon = opt.icon;
              const active = labelMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setLabelMode(opt.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                    active
                      ? 'bg-[#0d6b43] text-white shadow-sm'
                      : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" /> {opt.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-bold text-slate-500 mr-1">Label Size:</span>
            {(Object.keys(SIZE_PRESETS) as LabelSize[]).map((sizeKey) => {
              const p = SIZE_PRESETS[sizeKey];
              const active = labelSize === sizeKey;
              return (
                <button
                  key={sizeKey}
                  type="button"
                  onClick={() => setLabelSize(sizeKey)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                    active
                      ? 'bg-slate-900 dark:bg-emerald-600 text-white'
                      : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {p.label} ({p.dimensions})
                </button>
              );
            })}
          </div>
        </div>

        {/* Main Split Body */}
        <div className="grid grid-cols-1 lg:grid-cols-12 flex-1 overflow-hidden">
          {/* Left: Product & Copies Selector */}
          <div className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 p-4 flex flex-col overflow-hidden">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter products by name, SKU, barcode..."
                  className="w-full pl-8 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                />
              </div>
              <button
                type="button"
                onClick={selectAllFiltered}
                className="px-2.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-[#0d6b43] dark:text-emerald-300 text-[11px] font-bold cursor-pointer whitespace-nowrap"
              >
                Select All
              </button>
              <button
                type="button"
                onClick={clearAll}
                className="px-2.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-bold cursor-pointer"
              >
                Clear
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {filteredProducts.map((product) => {
                const count = quantities[product.id] || 0;
                const selected = count > 0;
                return (
                  <div
                    key={product.id}
                    className={`p-3 rounded-2xl border transition flex items-center justify-between gap-3 ${
                      selected
                        ? 'border-[#0d6b43] bg-emerald-50/40 dark:bg-emerald-950/20'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setProductCopies(product.id, selected ? 0 : 1)}
                      className="flex items-center gap-2.5 text-left min-w-0 flex-1 cursor-pointer"
                    >
                      {selected ? (
                        <CheckSquare className="w-4 h-4 text-[#0d6b43] shrink-0" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {product.name}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500">
                          {product.sku} &bull; {currencySymbol}{product.price.toLocaleString()}
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        aria-label={`Decrease copies for ${product.name}`}
                        onClick={() => setProductCopies(product.id, count - 1)}
                        className="w-6 h-6 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <input
                        type="number"
                        min={0}
                        max={50}
                        aria-label={`Label copies for ${product.name}`}
                        value={count}
                        onChange={(e) => setProductCopies(product.id, Number(e.target.value))}
                        className="w-11 text-center py-1 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold tabular-nums"
                      />
                      <button
                        type="button"
                        aria-label={`Increase copies for ${product.name}`}
                        onClick={() => setProductCopies(product.id, count + 1)}
                        className="w-6 h-6 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Live Printable Sheet Preview */}
          <div className="lg:col-span-7 bg-slate-100 dark:bg-slate-950 p-5 overflow-y-auto">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Print Preview Sheet ({preset.dimensions})
              </span>
              <span className="text-xs font-semibold text-slate-500 tabular-nums">
                {labelItems.length} label{labelItems.length === 1 ? '' : 's'} queued
              </span>
            </div>

            {labelItems.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-12 text-center text-sm text-slate-400">
                Select one or more products on the left to generate printable labels.
              </div>
            ) : (
              <div
                id="label-print-sheet"
                className="flex flex-wrap gap-3 items-start justify-start bg-white p-4 rounded-2xl border border-slate-200 shadow-sm text-slate-900"
              >
                {labelItems.map(({ key, product }) => {
                  const qrPayload = buildProductQrPayload(product);
                  return (
                    <div
                      key={key}
                      className={`print-label-card border border-slate-300 rounded-xl bg-white flex flex-col items-center justify-between text-center gap-1.5 ${preset.cardStyle}`}
                    >
                      {labelMode === 'qr' && (
                        <>
                          <ProductQrCodeSvg value={qrPayload} size={preset.qrSize} className="border-none p-0" />
                          <div className="w-full pt-1 border-t border-slate-200">
                            <div className="text-[11px] font-bold text-slate-900 leading-tight line-clamp-2">
                              {product.name}
                            </div>
                            <div className="text-[10px] font-mono text-slate-600 mt-0.5">
                              SKU: {product.sku}
                            </div>
                          </div>
                        </>
                      )}

                      {labelMode === 'barcode' && (
                        <>
                          <div className="text-[11px] font-bold text-slate-900 leading-tight line-clamp-1 w-full">
                            {product.name}
                          </div>
                          <ProductBarcodeSvg
                            value={product.barcode || ''}
                            format={product.barcodeFormat || 'EAN13'}
                            height={preset.barcodeHeight}
                            width={preset.barcodeWidth}
                            fontSize={10}
                            className="border-none px-0 py-0"
                          />
                          <div className="w-full flex items-center justify-between text-[10px] font-mono text-slate-700 pt-1 border-t border-slate-200">
                            <span>SKU: {product.sku}</span>
                            <span className="font-bold text-slate-900 tabular-nums">
                              {currencySymbol}{product.price.toLocaleString()}
                            </span>
                          </div>
                        </>
                      )}

                      {labelMode === 'combined' && (
                        <>
                          <div className="w-full flex items-center justify-between border-b border-slate-200 pb-1">
                            <span className="text-[10px] font-bold text-slate-900 truncate max-w-[65%]">
                              {product.name}
                            </span>
                            <span className="text-[10px] font-bold text-[#0d6b43] tabular-nums">
                              {currencySymbol}{product.price.toLocaleString()}
                            </span>
                          </div>
                          <div className="w-full flex items-center justify-between gap-2 py-0.5">
                            <ProductQrCodeSvg
                              value={qrPayload}
                              size={Math.max(52, preset.qrSize - 20)}
                              className="border-none p-0 shrink-0"
                            />
                            <div className="flex-1 min-w-0 flex flex-col items-center">
                              <ProductBarcodeSvg
                                value={product.barcode || ''}
                                format={product.barcodeFormat || 'EAN13'}
                                height={Math.max(28, preset.barcodeHeight - 10)}
                                width={Math.max(0.95, preset.barcodeWidth - 0.35)}
                                fontSize={9}
                                className="border-none px-0 py-0"
                              />
                            </div>
                          </div>
                          <div className="w-full flex items-center justify-between text-[9px] font-mono text-slate-600 pt-0.5 border-t border-slate-200">
                            <span>SKU: {product.sku}</span>
                            <span>{product.qrCodeId}</span>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

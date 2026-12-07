import { useMemo, useRef, useState } from 'react';
import { Branch, Language, Product, Tenant } from '../types';
import { resolveProductBranchId } from '../utils/productBranchAssignment';
import {
  CsvStockUpdateMode,
  INVENTORY_CSV_TEMPLATE_HEADERS,
  exportInventoryProductsToCsv,
  generateInventoryCsvTemplate,
  planInventoryCsvImport,
} from '../utils/inventoryCsv';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react';

interface CsvImportModalProps {
  tenant: Tenant;
  branches?: Branch[];
  products: Product[];
  currentBranchId: string;
  language: Language;
  onClose: () => void;
  onImportProducts: (batch: Product[], summary: { created: number; updated: number }) => void;
}

export function triggerCsvFileDownload(csvContent: string, filename: string) {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function CsvImportModal({
  tenant,
  branches = [],
  products,
  currentBranchId,
  language,
  onClose,
  onImportProducts,
}: CsvImportModalProps) {
  const isSwahili = language === 'sw';
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [csvText, setCsvText] = useState('');
  const [selectedFileName, setSelectedFileName] = useState('');
  const [stockMode, setStockMode] = useState<CsvStockUpdateMode>('replace');
  const [targetBranchId, setTargetBranchId] = useState(() =>
    resolveProductBranchId({
      currentBranchFilter: currentBranchId,
      branches,
      fallbackBranchId: products[0]?.branchId,
    })
  );
  const [fileError, setFileError] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  const currencySymbol =
    tenant.currency === 'TZS' ? 'TSh ' : tenant.currency === 'KES' ? 'KES ' : `${tenant.currency} `;

  const importPlan = useMemo(() => {
    if (!csvText.trim()) return null;
    return planInventoryCsvImport({
      csvText,
      existingProducts: products,
      tenantId: tenant.id,
      branchId: targetBranchId,
      stockMode,
    });
  }, [csvText, products, tenant.id, targetBranchId, stockMode]);

  const handleDownloadTemplate = () => {
    const csv = generateInventoryCsvTemplate(products);
    triggerCsvFileDownload(csv, 'milecarepos-inventory-template.csv');
  };

  const handleExportCurrent = () => {
    const csv = exportInventoryProductsToCsv(products);
    triggerCsvFileDownload(
      csv,
      `milecarepos-inventory-${tenant.slug || 'export'}.csv`
    );
  };

  const readCsvFile = (file: File) => {
    setFileError('');
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (ext !== 'csv' && file.type !== 'text/csv' && !file.type.includes('csv')) {
      setFileError(
        isSwahili
          ? 'Tafadhali pakia faili la .csv pekee.'
          : 'Please upload a valid .csv file.'
      );
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      setCsvText(text);
      setSelectedFileName(file.name);
    };
    reader.onerror = () => {
      setFileError('Unable to read the selected CSV file.');
    };
    reader.readAsText(file);
  };

  const handleConfirmImport = () => {
    if (!importPlan || importPlan.validProducts.length === 0) return;
    onImportProducts(importPlan.validProducts, {
      created: importPlan.summary.toCreate,
      updated: importPlan.summary.toUpdate,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Bulk CSV Inventory Import"
    >
      <div className="bg-white dark:bg-slate-900 max-w-4xl w-full rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl text-slate-900 dark:text-white my-auto max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-[#0d6b43] dark:text-emerald-400 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold">
                {isSwahili ? 'Ingiza Bidhaa na Akiba kwa CSV' : 'Bulk CSV Product & Stock Import'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isSwahili
                  ? 'Pakia bidhaa mpya au sasisha idadi ya akiba kwa kutumia faili la CSV.'
                  : 'Upload new products in bulk or update stock levels and minimum thresholds by SKU.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close CSV import modal"
            className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5">
          {/* Step 1: Template Download & Stock Mode Controls */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-3">
              <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                1. Download CSV Template
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                Includes required columns:{' '}
                <span className="font-mono text-slate-700 dark:text-slate-300">
                  {INVENTORY_CSV_TEMPLATE_HEADERS.slice(0, 7).join(', ')}
                </span>
                . Existing SKUs update automatically.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="px-3.5 py-2 rounded-xl bg-[#0d6b43] hover:bg-[#094e31] text-white text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Template</span>
                </button>
                {products.length > 0 && (
                  <button
                    type="button"
                    onClick={handleExportCurrent}
                    className="px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export Current Stock</span>
                  </button>
                )}
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-3">
              <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                2. Stock Update Behavior (Existing SKUs)
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Choose how incoming CSV stock values apply when an SKU already exists in your catalog.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setStockMode('replace')}
                  className={`px-3 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    stockMode === 'replace'
                      ? 'bg-[#0d6b43] text-white border-[#0d6b43]'
                      : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  Set Exact Stock
                </button>
                <button
                  type="button"
                  onClick={() => setStockMode('add')}
                  className={`px-3 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    stockMode === 'add'
                      ? 'bg-[#0d6b43] text-white border-[#0d6b43]'
                      : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  Add to Current Stock
                </button>
              </div>
              {branches.length > 0 && (
                <div className="pt-1">
                  <label
                    htmlFor="csv-target-branch"
                    className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1"
                  >
                    Assign New Products to Branch
                  </label>
                  <select
                    id="csv-target-branch"
                    value={targetBranchId}
                    onChange={(e) => setTargetBranchId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>

          {/* Step 2: File Upload & Paste Input */}
          <div className="space-y-3">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const droppedFile = e.dataTransfer.files?.[0];
                if (droppedFile) readCsvFile(droppedFile);
              }}
              className={`border-2 border-dashed rounded-2xl p-5 text-center transition ${
                isDragging
                  ? 'border-[#0d6b43] bg-emerald-50/70 dark:bg-emerald-950/30'
                  : 'border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/30'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                aria-label="Upload CSV file"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) readCsvFile(file);
                  e.target.value = '';
                }}
              />
              <Upload className="w-7 h-7 text-[#0d6b43] mx-auto mb-2" />
              <div className="text-sm font-bold text-slate-800 dark:text-slate-100">
                {selectedFileName
                  ? `Loaded: ${selectedFileName}`
                  : 'Drop your CSV file here or browse from device'}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Supports UTF-8 CSV with headers for SKU, Name, Price, Stock, and Min Stock Level.
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-3 px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Choose CSV File</span>
              </button>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label
                  htmlFor="csv-paste-input"
                  className="text-xs font-semibold text-slate-600 dark:text-slate-300"
                >
                  Or paste CSV content directly
                </label>
                {csvText && (
                  <button
                    type="button"
                    onClick={() => {
                      setCsvText('');
                      setSelectedFileName('');
                      setFileError('');
                    }}
                    className="text-[11px] font-semibold text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    Clear CSV
                  </button>
                )}
              </div>
              <textarea
                id="csv-paste-input"
                rows={4}
                value={csvText}
                onChange={(e) => {
                  setCsvText(e.target.value);
                  setFileError('');
                }}
                placeholder="sku,name,category,price,cost_price,stock,min_stock_level,unit&#10;COF-101,Arabica Coffee,Beverages & Drinks,18500,13500,40,10,Pack"
                className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0d6b43]"
              />
            </div>
          </div>

          {fileError && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{fileError}</span>
            </div>
          )}

          {/* Step 3: Live Validation & Preview */}
          {importPlan?.headerError && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{importPlan.headerError}</span>
            </div>
          )}

          {importPlan && !importPlan.headerError && (
            <div className="space-y-3">
              {/* Summary Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs">
                <div className="font-bold text-slate-800 dark:text-slate-100">
                  Import Preview ({importPlan.summary.totalRows} rows)
                </div>
                <div className="flex flex-wrap items-center gap-3 font-semibold tabular-nums">
                  <span className="text-[#0d6b43] dark:text-emerald-400">
                    New Products: {importPlan.summary.toCreate}
                  </span>
                  <span className="text-sky-600 dark:text-sky-400">
                    Stock/Item Updates: {importPlan.summary.toUpdate}
                  </span>
                  {importPlan.summary.errors > 0 && (
                    <span className="text-rose-600 dark:text-rose-400">
                      Errors: {importPlan.summary.errors}
                    </span>
                  )}
                </div>
              </div>

              {/* Preview Table */}
              <div className="border border-slate-200 dark:border-slate-700 rounded-2xl overflow-hidden max-h-64 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 uppercase text-[10px] sticky top-0">
                    <tr>
                      <th className="p-3">Row</th>
                      <th className="p-3">Action</th>
                      <th className="p-3">SKU</th>
                      <th className="p-3">Product Name</th>
                      <th className="p-3">Stock</th>
                      <th className="p-3">Min Level</th>
                      <th className="p-3">Price</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {importPlan.rows.map((row) => (
                      <tr key={row.rowNumber} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                        <td className="p-3 font-mono text-slate-400 tabular-nums">#{row.rowNumber}</td>
                        <td className="p-3">
                          {row.action === 'create' && (
                            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-bold">
                              <CheckCircle2 className="w-3.5 h-3.5" /> New
                            </span>
                          )}
                          {row.action === 'update' && (
                            <span className="inline-flex items-center gap-1 text-sky-700 dark:text-sky-400 font-bold">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Update
                            </span>
                          )}
                          {row.action === 'error' && (
                            <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 font-bold">
                              <AlertCircle className="w-3.5 h-3.5" /> Error
                            </span>
                          )}
                        </td>
                        <td className="p-3 font-mono font-bold">{row.sku}</td>
                        <td className="p-3">
                          <div className="font-semibold text-slate-900 dark:text-white">{row.productName}</div>
                          {row.error && <div className="text-[11px] text-rose-600 dark:text-rose-400 mt-0.5">{row.error}</div>}
                        </td>
                        <td className="p-3 font-semibold tabular-nums">
                          {row.action === 'update' && row.previousStock !== undefined
                            ? `${row.previousStock} → ${row.newStock}`
                            : row.newStock ?? '—'}
                        </td>
                        <td className="p-3 tabular-nums">{row.minStockLevel ?? '—'}</td>
                        <td className="p-3 tabular-nums">
                          {row.price !== undefined ? `${currencySymbol}${row.price.toLocaleString()}` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!importPlan || importPlan.validProducts.length === 0}
            onClick={handleConfirmImport}
            className="px-5 py-2.5 rounded-xl bg-[#0d6b43] hover:bg-[#094e31] disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-bold shadow cursor-pointer transition"
          >
            {importPlan && importPlan.validProducts.length > 0
              ? `Import ${importPlan.validProducts.length} Product${importPlan.validProducts.length === 1 ? '' : 's'}`
              : 'Import Products'}
          </button>
        </div>
      </div>
    </div>
  );
}

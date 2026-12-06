import { useState, useMemo } from 'react';
import { Product, Branch, Language } from '../types';
import {
  SafetyStockAlert,
  StockSeverity,
  analyzeSafetyStock,
  filterSafetyStockAlerts,
  computeRestockedProduct,
  generateSafetyStockCsv,
} from '../utils/safetyStockNotifications';
import {
  AlertTriangle,
  Bell,
  Building2,
  CheckCircle2,
  Download,
  Filter,
  Package,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  X,
  ExternalLink,
  Check,
} from 'lucide-react';

export interface SafetyStockAlertsPanelProps {
  products: Product[];
  branches: Branch[];
  language: Language;
  tenantName: string;
  accentHex?: string;
  onSaveProduct?: (product: Product) => void;
  onNavigateTab: (tab: string) => void;
}

export function SafetyStockAlertsPanel({
  products,
  branches,
  language,
  tenantName,
  accentHex = '#095B3B',
  onSaveProduct,
  onNavigateTab,
}: SafetyStockAlertsPanelProps) {
  const isSwahili = language === 'sw';

  // Analysis across all branches
  const summary = useMemo(() => {
    return analyzeSafetyStock(products, branches);
  }, [products, branches]);

  // Filter & Search states
  const [selectedBranchId, setSelectedBranchId] = useState<string>('all');
  const [selectedSeverity, setSelectedSeverity] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isExpanded, setIsExpanded] = useState<boolean>(true);

  // Quick Restock Dialog State
  const [restockAlert, setRestockAlert] = useState<SafetyStockAlert | null>(null);
  const [restockAmount, setRestockAmount] = useState<number>(10);
  const [restockToast, setRestockToast] = useState<string | null>(null);

  // Acknowledged alerts (session tracking)
  const [acknowledgedIds, setAcknowledgedIds] = useState<Set<string>>(new Set());

  // Filtered alerts
  const activeAlerts = useMemo(() => {
    const base = summary.alerts.filter((a) => !acknowledgedIds.has(a.id));
    return filterSafetyStockAlerts(base, {
      branchId: selectedBranchId,
      severity: selectedSeverity,
      searchQuery,
    });
  }, [summary.alerts, acknowledgedIds, selectedBranchId, selectedSeverity, searchQuery]);

  const handleAcknowledge = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setAcknowledgedIds((prev) => new Set(prev).add(id));
  };

  const handleOpenRestock = (alert: SafetyStockAlert, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setRestockAlert(alert);
    setRestockAmount(alert.suggestedReorder || 10);
  };

  const handleConfirmRestock = () => {
    if (!restockAlert || !onSaveProduct) return;
    const updated = computeRestockedProduct(restockAlert.product, restockAmount);
    onSaveProduct(updated);

    const message = isSwahili
      ? `Akiba ya "${updated.name}" imeongezwa kwa vitengo +${restockAmount} kwenye ${restockAlert.branchName}`
      : `Restocked "${updated.name}" with +${restockAmount} units in ${restockAlert.branchName}`;

    setRestockToast(message);
    setRestockAlert(null);
    setTimeout(() => {
      setRestockToast(null);
    }, 4000);
  };

  const handleDownloadCsv = () => {
    const csvContent = generateSafetyStockCsv(summary.alerts, tenantName);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `safety-stock-alerts-${tenantName.toLowerCase().replace(/\s+/g, '-')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const getSeverityBadge = (severity: StockSeverity) => {
    switch (severity) {
      case 'out_of_stock':
        return {
          label: isSwahili ? 'Imeisha Kabisa (0)' : 'Out of Stock (0)',
          bg: 'bg-rose-100 dark:bg-rose-950/80',
          text: 'text-rose-700 dark:text-rose-300',
          border: 'border-rose-200 dark:border-rose-800',
        };
      case 'critical':
        return {
          label: isSwahili ? 'Upungufu Mkubwa' : 'Critical Shortage',
          bg: 'bg-orange-100 dark:bg-orange-950/80',
          text: 'text-orange-800 dark:text-orange-300',
          border: 'border-orange-200 dark:border-orange-800',
        };
      case 'low':
      default:
        return {
          label: isSwahili ? 'Akiba Ndogo' : 'Below Safety Stock',
          bg: 'bg-amber-100 dark:bg-amber-950/80',
          text: 'text-amber-800 dark:text-amber-300',
          border: 'border-amber-200 dark:border-amber-800',
        };
    }
  };

  return (
    <section
      id="safety-stock-notifications-panel"
      aria-label="Safety Stock Notifications"
      className="bg-white dark:bg-[#111820] rounded-[26px] border border-black/[0.07] dark:border-white/[0.08] shadow-sm overflow-hidden transition-all"
    >
      {/* Toast feedback */}
      {restockToast && (
        <div className="bg-[#E7F8F0] dark:bg-emerald-950/80 border-b border-emerald-200 dark:border-emerald-800 px-4 py-2.5 text-xs font-bold text-[#095B3B] dark:text-emerald-300 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-[#095B3B] dark:text-emerald-400" />
            <span>{restockToast}</span>
          </div>
          <button
            type="button"
            onClick={() => setRestockToast(null)}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header Bar */}
      <div className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 border-b border-black/[0.05] dark:border-white/[0.06]">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
              summary.totalAlerts > 0
                ? 'bg-amber-50 dark:bg-amber-950/70 text-amber-600 dark:text-amber-400 ring-2 ring-amber-400/30 animate-pulse'
                : 'bg-emerald-50 dark:bg-emerald-950/70 text-[#095B3B] dark:text-emerald-400'
            }`}
          >
            {summary.totalAlerts > 0 ? (
              <Bell className="w-5 h-5" />
            ) : (
              <ShieldCheck className="w-5 h-5" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
                {isSwahili ? 'Tahadhari za Akiba ya Usalama' : 'Safety Stock Alerts Across All Branches'}
              </h2>
              {summary.totalAlerts > 0 ? (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700/60">
                  {summary.totalAlerts} {isSwahili ? 'zinazohitaji kuagizwa' : 'requiring restock'}
                </span>
              ) : (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300">
                  {isSwahili ? 'Akiba Salama' : 'All Healthy'}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              {isSwahili
                ? 'Ufuatiliaji wa bidhaa zilizo chini ya kiwango salama cha akiba kwenye matawi yote'
                : 'Live safety stock deficit tracker highlighting inventory falling below minimum safety levels'}
            </p>
          </div>
        </div>

        {/* Header Right Actions */}
        <div className="flex items-center gap-2 shrink-0">
          {summary.totalAlerts > 0 && (
            <button
              type="button"
              onClick={handleDownloadCsv}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 inline-flex items-center gap-1.5 transition cursor-pointer active:scale-95 shadow-sm"
              title={isSwahili ? 'Pakua orodha ya CSV' : 'Export alerts to CSV'}
            >
              <Download className="w-3.5 h-3.5 text-slate-500" />
              <span className="hidden sm:inline">{isSwahili ? 'Pakua CSV' : 'Export CSV'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onNavigateTab('inventory')}
            className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 inline-flex items-center gap-1.5 transition cursor-pointer active:scale-95 shadow-sm"
          >
            <Package className="w-3.5 h-3.5" style={{ color: accentHex }} />
            <span className="hidden sm:inline">{isSwahili ? 'Fungua Ghala' : 'Inventory'}</span>
            <ExternalLink className="w-3 h-3 text-slate-400" />
          </button>

          <button
            type="button"
            onClick={() => setIsExpanded((prev) => !prev)}
            className="w-8 h-8 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white flex items-center justify-center transition cursor-pointer"
            aria-label={isExpanded ? 'Collapse safety stock notifications' : 'Expand safety stock notifications'}
          >
            {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Expandable Body */}
      {isExpanded && (
        <div className="p-4 sm:p-5 space-y-4">
          {/* Branch Breakdown Summary Strip */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider mr-1">
              {isSwahili ? 'Matawi:' : 'Branches:'}
            </span>
            <button
              type="button"
              onClick={() => setSelectedBranchId('all')}
              className={`px-3 py-1 rounded-full text-xs font-bold transition cursor-pointer active:scale-95 ${
                selectedBranchId === 'all'
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-sm'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
              }`}
            >
              {isSwahili ? 'Matawi Yote' : 'All Branches'} ({summary.totalAlerts})
            </button>

            {summary.branchBreakdown.map((b) => (
              <button
                key={b.branchId}
                type="button"
                onClick={() => setSelectedBranchId(b.branchId)}
                className={`px-3 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer active:scale-95 ${
                  selectedBranchId === b.branchId
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-sm'
                    : b.alertCount > 0
                    ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 hover:bg-amber-100 border border-amber-200 dark:border-amber-800/80'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                }`}
              >
                <Building2 className="w-3 h-3 shrink-0" />
                <span>{b.branchName}</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                    selectedBranchId === b.branchId
                      ? 'bg-white/20 text-white'
                      : b.alertCount > 0
                      ? 'bg-amber-200/80 dark:bg-amber-900 text-amber-900 dark:text-amber-200'
                      : 'bg-slate-200 dark:bg-slate-700 text-slate-600'
                  }`}
                >
                  {b.alertCount}
                </span>
              </button>
            ))}
          </div>

          {/* Severity Filters & Search */}
          {summary.totalAlerts > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedSeverity('all')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                    selectedSeverity === 'all'
                      ? 'bg-[#E8F7EF] dark:bg-emerald-950/60 text-[#095B3B] dark:text-emerald-300 ring-1 ring-[#095B3B]/40'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {isSwahili ? 'Zote' : 'All'} ({summary.totalAlerts})
                </button>
                {summary.outOfStockCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedSeverity('out_of_stock')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                      selectedSeverity === 'out_of_stock'
                        ? 'bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 ring-1 ring-rose-400'
                        : 'text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30'
                    }`}
                  >
                    {isSwahili ? 'Imeisha' : 'Out of Stock'} ({summary.outOfStockCount})
                  </button>
                )}
                {summary.criticalCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedSeverity('critical')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                      selectedSeverity === 'critical'
                        ? 'bg-orange-100 dark:bg-orange-950/70 text-orange-800 dark:text-orange-300 ring-1 ring-orange-400'
                        : 'text-orange-600 dark:text-orange-400 hover:bg-orange-50 dark:hover:bg-orange-950/30'
                    }`}
                  >
                    {isSwahili ? 'Upungufu Mkubwa' : 'Critical'} ({summary.criticalCount})
                  </button>
                )}
                {summary.lowStockCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedSeverity('low')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                      selectedSeverity === 'low'
                        ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 ring-1 ring-amber-400'
                        : 'text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30'
                    }`}
                  >
                    {isSwahili ? 'Akiba Ndogo' : 'Low Stock'} ({summary.lowStockCount})
                  </button>
                )}
              </div>

              {/* Search Bar */}
              <div className="relative min-w-[200px] flex-1 max-w-xs">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={isSwahili ? 'Tafuta bidhaa au SKU...' : 'Search product or SKU...'}
                  className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#095B3B]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Active Alerts List or Healthy State */}
          {summary.totalAlerts === 0 ? (
            <div className="py-8 px-4 text-center rounded-2xl bg-[#EAF7F0]/60 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-900/50 space-y-2">
              <div className="w-12 h-12 rounded-full bg-emerald-100 dark:bg-emerald-900/60 text-[#095B3B] dark:text-emerald-300 flex items-center justify-center mx-auto">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
                {isSwahili ? 'Akiba za Matawi Yote Ziko Salama' : 'All Branches Safety Stock Levels are Healthy'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                {isSwahili
                  ? 'Bidhaa zote kwenye matawi yako zina akiba inayozidi kiwango kilichowekwa cha usalama.'
                  : 'All products currently meet or exceed their defined safety stock thresholds across every branch.'}
              </p>
            </div>
          ) : activeAlerts.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-400 bg-slate-50 dark:bg-slate-800/40 rounded-2xl">
              {isSwahili
                ? 'Hakuna bidhaa inayolingana na vigezo vya utafutaji.'
                : 'No alerts match the selected branch or severity filter.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {activeAlerts.map((alert) => {
                const badge = getSeverityBadge(alert.severity);
                const progressPercent = Math.min(100, alert.percentageRemaining);

                return (
                  <div
                    key={alert.id}
                    className="p-4 rounded-2xl border border-black/[0.08] dark:border-white/[0.09] bg-white dark:bg-slate-800/70 hover:border-amber-400/50 transition shadow-sm space-y-3"
                  >
                    {/* Top Row: Title, Branch Tag & Severity Badge */}
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-extrabold text-sm text-slate-900 dark:text-white truncate">
                            {alert.product.name}
                          </span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-700 font-mono text-slate-500 dark:text-slate-300">
                            {alert.product.sku}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                          <Building2 className="w-3 h-3 text-[#095B3B] dark:text-emerald-400 shrink-0" />
                          <span className="font-semibold text-slate-700 dark:text-slate-300 truncate">
                            {alert.branchName}
                          </span>
                          <span className="text-slate-300 dark:text-slate-600">·</span>
                          <span className="truncate">{alert.product.category}</span>
                        </div>
                      </div>

                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold shrink-0 border ${badge.bg} ${badge.text} ${badge.border}`}
                      >
                        {badge.label}
                      </span>
                    </div>

                    {/* Stock Bar vs Safety Level */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-medium text-slate-500 dark:text-slate-400">
                          {isSwahili ? 'Kiwango cha Sasa dhidi ya Usalama:' : 'Current Stock vs Safety Stock:'}
                        </span>
                        <span className="font-bold tabular-nums text-slate-700 dark:text-slate-200">
                          {alert.stock} / {alert.safetyStock} {alert.product.unit} ({alert.percentageRemaining}%)
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-700 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            alert.severity === 'out_of_stock'
                              ? 'bg-rose-500'
                              : alert.severity === 'critical'
                              ? 'bg-orange-500'
                              : 'bg-amber-500'
                          }`}
                          style={{ width: `${Math.max(5, progressPercent)}%` }}
                        />
                      </div>
                    </div>

                    {/* Deficit & Suggested Reorder Stat Box */}
                    <div className="grid grid-cols-2 gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800 text-xs">
                      <div>
                        <div className="text-[10px] text-slate-400 font-semibold uppercase">
                          {isSwahili ? 'Pungufu' : 'Shortage Deficit'}
                        </div>
                        <div className="font-extrabold text-rose-600 dark:text-rose-400 tabular-nums">
                          -{alert.deficit} {alert.product.unit}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-400 font-semibold uppercase">
                          {isSwahili ? 'Pendekezo la Kuagiza' : 'Suggested Reorder'}
                        </div>
                        <div className="font-extrabold text-[#095B3B] dark:text-emerald-400 tabular-nums">
                          +{alert.suggestedReorder} {alert.product.unit}
                        </div>
                      </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={(e) => handleOpenRestock(alert, e)}
                        className="flex-1 py-1.5 px-3 rounded-xl bg-[#095B3B] hover:bg-[#07472E] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer active:scale-95 shadow-sm"
                        style={{ backgroundColor: accentHex }}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{isSwahili ? 'Ongeza Akiba Sasa' : 'Quick Restock'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => handleAcknowledge(alert.id, e)}
                        className="py-1.5 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white text-xs font-bold transition cursor-pointer active:scale-95"
                        title={isSwahili ? 'Weka kama imethibitishwa' : 'Acknowledge alert'}
                      >
                        <Check className="w-3.5 h-3.5 text-slate-400" />
                        <span className="hidden sm:inline ml-1">
                          {isSwahili ? 'Thibitisha' : 'Dismiss'}
                        </span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Quick Restock Dialog Modal */}
      {restockAlert && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {isSwahili ? 'Ongeza Akiba Haraka' : 'Quick Restock Product'}
                </span>
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white mt-0.5">
                  {restockAlert.product.name}
                </h3>
                <div className="flex items-center gap-1.5 text-xs text-slate-500 mt-1">
                  <Building2 className="w-3.5 h-3.5 text-[#095B3B] dark:text-emerald-400" />
                  <span>{restockAlert.branchName}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRestockAlert(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Current status stats */}
            <div className="grid grid-cols-3 gap-2 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 text-center">
              <div>
                <div className="text-[10px] text-slate-400 font-semibold">{isSwahili ? 'Sasa' : 'Current'}</div>
                <div className="text-sm font-extrabold text-slate-800 dark:text-slate-100">
                  {restockAlert.stock} {restockAlert.product.unit}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400 font-semibold">{isSwahili ? 'Kiwango Salama' : 'Safety Level'}</div>
                <div className="text-sm font-extrabold text-slate-800 dark:text-slate-100">
                  {restockAlert.safetyStock} {restockAlert.product.unit}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400 font-semibold">{isSwahili ? 'Upungufu' : 'Deficit'}</div>
                <div className="text-sm font-extrabold text-rose-600 dark:text-rose-400">
                  -{restockAlert.deficit} {restockAlert.product.unit}
                </div>
              </div>
            </div>

            {/* Restock Amount Input */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                {isSwahili ? 'Kiasi cha Kuongeza:' : 'Quantity to Add:'}
              </label>

              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="1"
                  value={restockAmount}
                  onChange={(e) => setRestockAmount(Math.max(1, parseInt(e.target.value) || 1))}
                  className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-[#095B3B]"
                />
                <span className="text-xs font-bold text-slate-500">{restockAlert.product.unit}</span>
              </div>

              {/* Quick Preset Pills */}
              <div className="flex items-center gap-1.5 pt-1">
                <span className="text-[10px] text-slate-400 font-bold uppercase">{isSwahili ? 'Chaguo:' : 'Presets:'}</span>
                {[5, 10, 20, 50, restockAlert.suggestedReorder].map((preset, idx) => (
                  <button
                    key={`${preset}-${idx}`}
                    type="button"
                    onClick={() => setRestockAmount(preset)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                      restockAmount === preset
                        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                    }`}
                  >
                    +{preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-2 text-xs text-slate-500 dark:text-slate-400">
              {isSwahili ? 'Akiba mpya itakuwa:' : 'New stock level after restock will be:'}{' '}
              <strong className="text-slate-900 dark:text-white">
                {restockAlert.stock + restockAmount} {restockAlert.product.unit}
              </strong>{' '}
              ({restockAlert.stock + restockAmount >= restockAlert.safetyStock ? (
                <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                  {isSwahili ? 'Salama' : 'Above safety threshold'}
                </span>
              ) : (
                <span className="text-amber-600 dark:text-amber-400 font-bold">
                  {isSwahili ? 'Bado chini ya usalama' : 'Still under safety threshold'}
                </span>
              )})
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setRestockAlert(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                {isSwahili ? 'Ghairi' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={handleConfirmRestock}
                className="px-5 py-2 rounded-xl text-xs font-bold text-white transition cursor-pointer active:scale-95 shadow-sm"
                style={{ backgroundColor: accentHex }}
              >
                {isSwahili ? 'Hifadhi na Ongeza Akiba' : 'Confirm Restock'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

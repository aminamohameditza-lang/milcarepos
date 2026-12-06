import { useState } from 'react';
import { Tenant, Product, Order, Expense, Language, Branch } from '../../types';
import { translations } from '../../i18n/translations';
import {
  DASHBOARD_THEMES,
  DashboardThemeKey,
  computeDashboardMetrics,
  getGreetingByHour,
  formatDashboardDate,
} from '../../utils/dashboardMetrics';
import { SafetyStockAlertsPanel } from '../SafetyStockAlertsPanel';
import {
  TrendingUp,
  DollarSign,
  ShoppingBag,
  Package,
  AlertTriangle,
  Plus,
  FileText,
  BarChart2,
  Scale,
  Camera,
  Palette,
  Building2,
  CheckCircle2,
  ArrowUpRight,
} from 'lucide-react';

interface DashboardModuleProps {
  tenant: Tenant;
  products: Product[];
  orders: Order[];
  expenses: Expense[];
  branches?: Branch[];
  language: Language;
  themeColor?: DashboardThemeKey;
  onThemeColorChange?: (color: DashboardThemeKey) => void;
  onNavigateTab: (tab: string) => void;
  userName: string;
  onOpenMobileSidebar: () => void;
  onOpenQuickSale: () => void;
  onSaveProduct?: (product: Product) => void;
}

export function DashboardModule({
  tenant,
  products,
  orders,
  expenses,
  branches = [],
  language,
  themeColor: externalThemeColor,
  onThemeColorChange,
  onNavigateTab,
  userName,
  onOpenQuickSale,
  onSaveProduct,
}: DashboardModuleProps) {
  const t = translations[language];
  const [internalThemeColor, setInternalThemeColor] = useState<DashboardThemeKey>('green');
  const [branchNotice, setBranchNotice] = useState<string | null>(null);

  const activeThemeKey = externalThemeColor ?? internalThemeColor;
  const palette = DASHBOARD_THEMES[activeThemeKey];

  const handleSelectTheme = (key: DashboardThemeKey) => {
    setInternalThemeColor(key);
    onThemeColorChange?.(key);
  };

  const now = new Date();
  const greeting = getGreetingByHour(now.getHours(), language);
  const formattedDate = formatDashboardDate(now, language);
  const metrics = computeDashboardMetrics({ orders, expenses, products, now });

  const currencySymbol = tenant.currency === 'TZS' ? 'TSh ' : tenant.currency === 'KES' ? 'KES ' : '$';

  const recentOrders = orders.slice(0, 4);
  const lowStockProducts = products.filter((p) => p.stock <= p.minStockAlert);

  return (
    <div className="space-y-5 pb-24 lg:pb-8">
      {/* Welcome Back Card */}
      <div className="bg-white dark:bg-[#111820] px-3.5 py-3 sm:px-5 sm:py-4 rounded-[22px] border border-black/[0.06] dark:border-white/[0.08] shadow-sm flex items-center justify-between gap-2.5 sm:gap-3">
        <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0 flex-1">
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-[#EAF7F0] dark:bg-emerald-950/60 flex items-center justify-center text-lg sm:text-xl shrink-0">
            <span role="img" aria-label="Wave">
              👋
            </span>
          </div>
          <div className="min-w-0">
            <div className="text-[10px] sm:text-[11px] uppercase font-bold tracking-[0.08em] text-slate-400">
              {language === 'sw' ? 'KARIBU TENA' : 'WELCOME BACK'}
            </div>
            <div className="text-xs sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
              {greeting}, {userName.toUpperCase()}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenQuickSale}
          className="inline-flex items-center gap-1.5 px-3 py-2 sm:px-4 sm:py-2.5 rounded-xl text-white font-bold text-[11px] sm:text-xs shadow-sm hover:brightness-95 transition cursor-pointer active:scale-95 whitespace-nowrap shrink-0"
          style={{ backgroundColor: palette.accentHex }}
        >
          <Camera className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          <span>QUICK SALE</span>
        </button>
      </div>

      {/* Low Stock Warning Indicator Banner */}
      {lowStockProducts.length > 0 && (
        <div
          role="alert"
          aria-label="Low Stock Warning Indicator"
          className="bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700/80 rounded-[22px] px-4 py-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm"
        >
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-amber-100 dark:bg-amber-900/70 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-extrabold text-amber-950 dark:text-amber-100 flex items-center gap-2 flex-wrap">
                <span>
                  {language === 'sw'
                    ? `Tahadhari ya Akiba Ndogo: Bidhaa ${lowStockProducts.length} ziko chini ya kiwango cha chini`
                    : `Low Stock Warning: ${lowStockProducts.length} product${
                        lowStockProducts.length === 1 ? '' : 's'
                      } below minimum stock threshold`}
                </span>
              </div>
              <div className="text-xs text-amber-800 dark:text-amber-200/90 mt-0.5 truncate tabular-nums">
                {lowStockProducts
                  .slice(0, 3)
                  .map((p) => `${p.name} (${p.stock}/${p.minStockAlert} ${p.unit})`)
                  .join(' · ')}
                {lowStockProducts.length > 3 ? ` · +${lowStockProducts.length - 3} more` : ''}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                const el = document.getElementById('safety-stock-notifications-panel');
                if (el) {
                  el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }
              }}
              className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition cursor-pointer whitespace-nowrap"
            >
              {language === 'sw' ? 'Tazama Tahadhari' : 'Review Alerts'}
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('inventory')}
              className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 hover:bg-amber-100/70 text-xs font-bold transition cursor-pointer whitespace-nowrap"
            >
              {language === 'sw' ? 'Fungua Ghala' : 'Manage Inventory'}
            </button>
          </div>
        </div>
      )}

      {/* Sales Report Title, Date, Theme Swatches & Business Workspace Strip */}
      <div className="space-y-3 pt-1">
        <div>
          <h1 className="text-[28px] sm:text-[34px] font-extrabold text-slate-900 dark:text-white tracking-tight leading-tight">
            {language === 'sw' ? 'Ripoti ya Mauzo' : 'Sales Report'}
          </h1>
          <p className="text-xs sm:text-sm font-medium text-slate-500 dark:text-slate-400 mt-0.5">
            {formattedDate}
          </p>
        </div>

        <div className="flex flex-col items-start gap-2.5">
          {/* Theme Swatch Capsule */}
          <div
            role="group"
            aria-label="Theme color selector"
            className="bg-white dark:bg-[#111820] border border-black/[0.07] dark:border-white/[0.09] shadow-sm px-3 py-1.5 rounded-full inline-flex items-center gap-2"
          >
            <Palette className="w-4 h-4 text-slate-400 shrink-0 mr-0.5" />
            {(Object.keys(DASHBOARD_THEMES) as DashboardThemeKey[]).map((key) => {
              const item = DASHBOARD_THEMES[key];
              const isSelected = activeThemeKey === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleSelectTheme(key)}
                  aria-label={`${item.label} theme`}
                  aria-pressed={isSelected}
                  className={`w-7 h-7 rounded-full flex items-center justify-center transition-transform cursor-pointer active:scale-90 ${
                    isSelected
                      ? 'mx-0.5 ring-2 ring-offset-2 ring-offset-white dark:ring-offset-[#111820]'
                      : 'opacity-90 hover:opacity-100'
                  }`}
                  style={
                    {
                      backgroundColor: item.swatchHex,
                      ...(isSelected ? { '--tw-ring-color': item.swatchHex } : {}),
                    } as React.CSSProperties
                  }
                >
                  {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                </button>
              );
            })}
          </div>

          {/* Workspace Identity Tag */}
          <div className="bg-white dark:bg-[#111820] border border-black/[0.07] dark:border-white/[0.09] shadow-sm px-3.5 py-1.5 rounded-full inline-flex items-center gap-2 text-xs">
            <Building2 className="w-3.5 h-3.5 shrink-0" style={{ color: palette.accentHex }} />
            <span className="font-bold text-slate-900 dark:text-white">{tenant.name}</span>
            <span className="text-slate-400" aria-hidden="true">
              ·
            </span>
            <span className="text-slate-500 dark:text-slate-400 font-medium">Smart Business</span>
          </div>
        </div>
      </div>

      {/* Hero Dot-Matrix Primary Card: Total Net Sales */}
      <div
        className="dot-matrix-hero rounded-[26px] p-6 shadow-xl relative overflow-hidden text-white transition-all"
        style={{
          backgroundImage: `radial-gradient(rgba(255, 255, 255, 0.16) 1.25px, transparent 1.25px), linear-gradient(145deg, ${palette.gradientFrom} 0%, ${palette.gradientTo} 100%)`,
          backgroundSize: '16px 16px, 100% 100%',
        }}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="w-12 h-12 rounded-2xl bg-white text-slate-900 flex items-center justify-center shadow-sm shrink-0">
            <FileText className="w-5 h-5" />
          </div>

          <span
            className="px-3 py-1 rounded-full text-xs font-extrabold tabular-nums shadow-sm"
            style={{
              backgroundColor: palette.badgeBg,
              color: palette.badgeText,
            }}
          >
            {metrics.marginPercentage}
          </span>
        </div>

        <div className="mt-8 flex items-end justify-between gap-4 flex-wrap">
          <div>
            <div className="text-xs font-medium text-white/80">
              {language === 'sw' ? t.totalRevenue : 'Total Net Sales'}
            </div>
            <div className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white tabular-nums mt-0.5">
              {currencySymbol}
              {metrics.totalRevenue.toLocaleString()}
            </div>
          </div>

          <div className="text-right ml-auto">
            <div className="text-xs font-semibold text-white/95 tabular-nums">
              This Month: {currencySymbol}
              {metrics.thisMonthRevenue.toLocaleString()}
            </div>
            <div className="text-[11px] text-white/75 mt-0.5 tabular-nums">
              POS: {metrics.posCount} · Manual: {metrics.manualCount}
            </div>
          </div>
        </div>
      </div>

      {/* 4 Secondary Dot-Matrix Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Today's Sales */}
        <div className="dot-matrix-card rounded-[26px] p-5 border border-black/[0.07] dark:border-white/[0.08] shadow-sm flex flex-col justify-between gap-5">
          <div className="flex items-start justify-between gap-2">
            <div className="w-11 h-11 rounded-2xl bg-[#F1F3F5] dark:bg-slate-800 text-slate-800 dark:text-slate-200 flex items-center justify-center">
              <BarChart2 className="w-5 h-5" />
            </div>
            <span className="px-3 py-1 rounded-full text-xs font-bold tabular-nums bg-[#E7F8F0] dark:bg-emerald-950/60 text-[#059669] dark:text-emerald-400">
              {metrics.totalRevenue > 0
                ? `${((metrics.todayRevenue / metrics.totalRevenue) * 100).toFixed(1)}%`
                : '0.0%'}
            </span>
          </div>

          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Today&apos;s Sales</div>
            <div className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
              {currencySymbol}
              {metrics.todayRevenue.toLocaleString()}
            </div>
            <div className="text-xs text-slate-400 pt-2.5 mt-2.5 border-t border-black/[0.06] dark:border-white/[0.08] flex justify-between tabular-nums">
              <span>This Week</span>
              <span className="font-bold text-slate-700 dark:text-slate-300">
                {currencySymbol}
                {metrics.thisWeekRevenue.toLocaleString()}
              </span>
            </div>
          </div>
        </div>

        {/* Card 2: Today's Profit */}
        <div className="dot-matrix-card rounded-[26px] p-5 border border-black/[0.07] dark:border-white/[0.08] shadow-sm flex flex-col justify-between gap-5">
          <div className="flex items-start justify-between gap-2">
            <div className="w-11 h-11 rounded-2xl bg-[#F1F3F5] dark:bg-slate-800 text-slate-800 dark:text-slate-200 flex items-center justify-center">
              <TrendingUp className="w-5 h-5" />
            </div>
            <span className="px-3 py-1 rounded-full text-xs font-bold tabular-nums bg-[#E7F8F0] dark:bg-emerald-950/60 text-[#059669] dark:text-emerald-400">
              {metrics.marginPercentage}
            </span>
          </div>

          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Today&apos;s Profit</div>
            <div
              className={`text-2xl font-extrabold tabular-nums mt-0.5 ${
                metrics.todayProfit >= 0 ? 'text-[#095B3B] dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {currencySymbol}
              {metrics.todayProfit.toLocaleString()}
            </div>
            <div className="text-xs text-slate-400 pt-2.5 mt-2.5 border-t border-black/[0.06] dark:border-white/[0.08] flex justify-between tabular-nums">
              <span>Net Profit</span>
              <span className="font-bold text-slate-700 dark:text-slate-300">
                {currencySymbol}
                {metrics.netProfit.toLocaleString()}
              </span>
            </div>
          </div>
        </div>

        {/* Card 3: Total Products */}
        <button
          type="button"
          onClick={() => onNavigateTab('inventory')}
          className="dot-matrix-card rounded-[26px] p-5 border border-black/[0.07] dark:border-white/[0.08] shadow-sm flex flex-col justify-between gap-5 text-left hover:border-[#095B3B]/40 transition cursor-pointer"
        >
          <div className="flex items-start justify-between gap-2 w-full">
            <div className="w-11 h-11 rounded-2xl bg-[#F1F3F5] dark:bg-slate-800 text-slate-800 dark:text-slate-200 flex items-center justify-center">
              <Package className="w-5 h-5" />
            </div>
            <span className="px-3 py-1 rounded-full text-xs font-bold tabular-nums bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
              {products.length} SKU
            </span>
          </div>

          <div className="w-full">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Products</div>
            <div className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
              {products.length}
            </div>
            <div className="text-xs text-slate-400 pt-2.5 mt-2.5 border-t border-black/[0.06] dark:border-white/[0.08] flex justify-between tabular-nums">
              <span>Units Sold</span>
              <span className="font-bold text-slate-700 dark:text-slate-300">{metrics.unitsSold} pcs</span>
            </div>
          </div>
        </button>

        {/* Card 4: Low Stock Alerts */}
        <button
          type="button"
          onClick={() => {
            const el = document.getElementById('safety-stock-notifications-panel');
            if (el) {
              el.scrollIntoView({ behavior: 'smooth', block: 'start' });
            } else {
              onNavigateTab('inventory');
            }
          }}
          className="dot-matrix-card rounded-[26px] p-5 border border-black/[0.07] dark:border-white/[0.08] shadow-sm flex flex-col justify-between gap-5 text-left hover:border-amber-500/40 transition cursor-pointer"
        >
          <div className="flex items-start justify-between gap-2 w-full">
            <div className="w-11 h-11 rounded-2xl bg-[#F1F3F5] dark:bg-slate-800 text-slate-800 dark:text-slate-200 flex items-center justify-center">
              <AlertTriangle className="w-5 h-5 text-amber-600" />
            </div>
            <span
              className={`px-3 py-1 rounded-full text-xs font-bold ${
                metrics.lowStockCount > 0
                  ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                  : 'bg-[#E7F8F0] dark:bg-emerald-950/60 text-[#059669] dark:text-emerald-400'
              }`}
            >
              {metrics.lowStockCount > 0 ? 'Reorder' : 'Optimal'}
            </span>
          </div>

          <div className="w-full">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.lowStockAlerts}</div>
            <div className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">
              {metrics.lowStockCount} items
            </div>
            <div className="text-xs text-slate-400 pt-2.5 mt-2.5 border-t border-black/[0.06] dark:border-white/[0.08] flex justify-between">
              <span>Stock Status</span>
              <span className="font-bold text-[#059669] dark:text-emerald-400">
                {metrics.lowStockCount > 0 ? 'Attention' : 'Healthy'}
              </span>
            </div>
          </div>
        </button>
      </div>

      {/* Safety Stock Alerts Notification System Across All Branches */}
      <SafetyStockAlertsPanel
        products={products}
        branches={branches}
        language={language}
        tenantName={tenant.name}
        accentHex={palette.accentHex}
        onSaveProduct={onSaveProduct}
        onNavigateTab={onNavigateTab}
      />

      {/* Quick Actions & Recent Orders Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Quick Actions */}
        <div className="lg:col-span-7 bg-white dark:bg-[#111820] p-6 rounded-[26px] border border-black/[0.07] dark:border-white/[0.08] shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">{t.quickActions}</h2>
            {branchNotice && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#095B3B] dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-1 rounded-lg">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {branchNotice}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={onOpenQuickSale}
              className="p-3.5 rounded-2xl text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm hover:brightness-95 transition cursor-pointer active:scale-98"
              style={{ backgroundColor: palette.accentHex }}
            >
              <Camera className="w-4 h-4" />
              <span>QUICK SALE SCANNER</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('pos')}
              className="p-3.5 rounded-2xl bg-[#F4F4F1] dark:bg-slate-800 hover:bg-[#EAEAE5] dark:hover:bg-slate-700 text-slate-900 dark:text-white font-bold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" style={{ color: palette.accentHex }} />
              <span>POS Register</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('inventory')}
              className="p-3.5 rounded-2xl bg-[#F4F4F1] dark:bg-slate-800 hover:bg-[#EAEAE5] dark:hover:bg-slate-700 text-slate-900 dark:text-white font-bold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" style={{ color: palette.accentHex }} />
              <span>Add Product</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('crm')}
              className="p-3.5 rounded-2xl bg-[#F4F4F1] dark:bg-slate-800 hover:bg-[#EAEAE5] dark:hover:bg-slate-700 text-slate-900 dark:text-white font-bold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" style={{ color: palette.accentHex }} />
              <span>Add Customer</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('reports')}
              className="p-3.5 rounded-2xl bg-[#F4F4F1] dark:bg-slate-800 hover:bg-[#EAEAE5] dark:hover:bg-slate-700 text-slate-900 dark:text-white font-bold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <DollarSign className="w-4 h-4" style={{ color: palette.accentHex }} />
              <span>Record Expense</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setBranchNotice('All active branches balanced');
                setTimeout(() => setBranchNotice(null), 3000);
                onNavigateTab('branches');
              }}
              className="p-3.5 rounded-2xl bg-[#EAF7F0] dark:bg-emerald-950/40 hover:bg-[#daf2e5] text-[#095B3B] dark:text-emerald-300 font-bold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <Scale className="w-4 h-4" />
              <span>Compare Branches</span>
            </button>
          </div>
        </div>

        {/* Recent Transactions */}
        <div className="lg:col-span-5 bg-white dark:bg-[#111820] p-6 rounded-[26px] border border-black/[0.07] dark:border-white/[0.08] shadow-sm flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">{t.recentTransactions}</h2>
            <button
              type="button"
              onClick={() => onNavigateTab('reports')}
              className="text-xs font-bold inline-flex items-center gap-1 hover:underline cursor-pointer"
              style={{ color: palette.accentHex }}
            >
              <span>View all</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {recentOrders.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              No completed sales yet. Start a transaction in POS.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {recentOrders.map((ord) => (
                <div key={ord.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {ord.customerName || 'Walk-in Customer'}
                    </div>
                    <div className="text-xs text-slate-400 truncate">
                      {ord.items.length} items · {ord.paymentMethod.replace('_', ' ')}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-extrabold text-slate-900 dark:text-white tabular-nums">
                      {currencySymbol}
                      {ord.total.toLocaleString()}
                    </div>
                    <div className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 capitalize">
                      {ord.paymentStatus}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

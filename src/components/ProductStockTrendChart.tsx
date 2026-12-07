import { useMemo } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Order, Product, StockHistoryEntry } from '../types';
import { DailyStockTrendPoint, build30DayStockTrend } from '../utils/stockTrends';
import { AlertTriangle, TrendingDown, TrendingUp } from 'lucide-react';

interface ProductStockTrendChartProps {
  products: Product[];
  selectedProductId: string;
  onSelectProduct: (productId: string) => void;
  stockHistory: StockHistoryEntry[];
  orders: Order[];
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: DailyStockTrendPoint }>;
  unit: string;
}

function StockTrendTooltip({ active, payload, unit }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload;
  const deltaText =
    point.dailyChange > 0
      ? `+${point.dailyChange} ${unit}`
      : point.dailyChange < 0
      ? `${point.dailyChange} ${unit}`
      : 'No change';

  return (
    <div className="rounded-2xl bg-slate-900 dark:bg-slate-800 text-white px-3.5 py-2.5 shadow-xl border border-white/10 text-xs space-y-1">
      <div className="font-bold text-slate-200">{point.label} ({point.dateIso})</div>
      <div className="flex items-center justify-between gap-4 tabular-nums">
        <span className="text-slate-400">Stock Level:</span>
        <span className="font-extrabold text-emerald-400">
          {point.stock} {unit}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4 tabular-nums">
        <span className="text-slate-400">Daily Change:</span>
        <span
          className={`font-bold ${
            point.dailyChange > 0
              ? 'text-emerald-400'
              : point.dailyChange < 0
              ? 'text-rose-400'
              : 'text-slate-300'
          }`}
        >
          {deltaText}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4 tabular-nums pt-1 border-t border-white/10">
        <span className="text-slate-400">Min Threshold:</span>
        <span className="font-semibold text-amber-300">
          {point.minThreshold} {unit}
        </span>
      </div>
    </div>
  );
}

export function ProductStockTrendChart({
  products,
  selectedProductId,
  onSelectProduct,
  stockHistory,
  orders,
}: ProductStockTrendChartProps) {
  const selectedProduct = useMemo(() => {
    if (products.length === 0) return null;
    return products.find((p) => p.id === selectedProductId) || products[0];
  }, [products, selectedProductId]);

  const trend = useMemo(() => {
    if (!selectedProduct) return null;
    return build30DayStockTrend({
      product: selectedProduct,
      historyEntries: stockHistory,
      orders,
      days: 30,
    });
  }, [selectedProduct, stockHistory, orders]);

  if (!selectedProduct || !trend) {
    return null;
  }

  const yMax = Math.max(
    trend.peakStock30d + 5,
    selectedProduct.minStockAlert + 5,
    10
  );
  const isBelowMin = selectedProduct.stock <= selectedProduct.minStockAlert;

  return (
    <section
      id="inventory-stock-trends-section"
      data-testid="stock-trends-chart"
      aria-label="30-Day Product Stock Trends"
      className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-5"
    >
      {/* Header & Product Selector */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              {trend.netChange30d >= 0 ? (
                <TrendingUp className="w-5 h-5 text-[#0d6b43]" />
              ) : (
                <TrendingDown className="w-5 h-5 text-amber-600" />
              )}
              <span>30-Day Stock Level Trends</span>
            </h2>
            {isBelowMin && (
              <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 dark:text-amber-300">
                <AlertTriangle className="w-3.5 h-3.5" /> Below Min Level
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Historical daily inventory trajectory for{' '}
            <strong className="text-slate-800 dark:text-slate-200">{selectedProduct.name}</strong>{' '}
            (<span className="font-mono">{selectedProduct.sku}</span>) compared against its minimum stock threshold.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <label
            htmlFor="stock-trend-product-select"
            className="text-xs font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap"
          >
            Product:
          </label>
          <select
            id="stock-trend-product-select"
            aria-label="Select product for 30-day stock trend"
            value={selectedProduct.id}
            onChange={(e) => onSelectProduct(e.target.value)}
            className="min-w-[220px] max-w-xs px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0d6b43] cursor-pointer"
          >
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.sku})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 4 Summary Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Current Stock
          </div>
          <div className="text-lg font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
            {trend.currentStock} {selectedProduct.unit}
          </div>
        </div>

        <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Minimum Threshold
          </div>
          <div className="text-lg font-extrabold text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">
            {selectedProduct.minStockAlert} {selectedProduct.unit}
          </div>
        </div>

        <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            30-Day Net Change
          </div>
          <div
            className={`text-lg font-extrabold tabular-nums mt-0.5 ${
              trend.netChange30d >= 0
                ? 'text-[#0d6b43] dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {trend.netChange30d >= 0 ? `+${trend.netChange30d}` : trend.netChange30d}{' '}
            {selectedProduct.unit}
          </div>
        </div>

        <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            30d Low / Peak
          </div>
          <div className="text-lg font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
            {trend.lowestStock30d} – {trend.peakStock30d} {selectedProduct.unit}
          </div>
        </div>
      </div>

      {/* Recharts Area Chart */}
      <div className="w-full h-[260px]">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={trend.points} margin={{ top: 12, right: 16, left: 0, bottom: 4 }}>
            <defs>
              <linearGradient id="stockTrendGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#0d6b43" stopOpacity={0.32} />
                <stop offset="95%" stopColor="#0d6b43" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} vertical={false} />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 11, fill: '#64748b' }}
              tickLine={false}
              axisLine={false}
              interval={4}
            />
            <YAxis
              domain={[0, yMax]}
              allowDecimals={false}
              width={42}
              tick={{ fontSize: 11, fill: '#64748b' }}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip content={<StockTrendTooltip unit={selectedProduct.unit} />} />
            <ReferenceLine
              y={selectedProduct.minStockAlert}
              stroke="#d97706"
              strokeDasharray="5 4"
              strokeWidth={1.75}
              label={{
                value: `Min: ${selectedProduct.minStockAlert}`,
                position: 'insideTopRight',
                fill: '#d97706',
                fontSize: 11,
                fontWeight: 700,
              }}
            />
            <Area
              type="monotone"
              dataKey="stock"
              stroke="#0d6b43"
              strokeWidth={2.5}
              fillOpacity={1}
              fill="url(#stockTrendGradient)"
              activeDot={{ r: 5, fill: '#0d6b43', stroke: '#ffffff', strokeWidth: 2 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}

import { Order, Expense, Product, Language } from '../types';

export type DashboardThemeKey = 'green' | 'blue' | 'purple' | 'orange' | 'slate';

export interface DashboardThemePalette {
  key: DashboardThemeKey;
  label: string;
  swatchHex: string;
  gradientFrom: string;
  gradientTo: string;
  accentHex: string;
  badgeBg: string;
  badgeText: string;
}

export const DASHBOARD_THEMES: Record<DashboardThemeKey, DashboardThemePalette> = {
  green: {
    key: 'green',
    label: 'Emerald Forest',
    swatchHex: '#095D3C',
    gradientFrom: '#095D3C',
    gradientTo: '#053D27',
    accentHex: '#095D3C',
    badgeBg: '#10B981',
    badgeText: '#052E16',
  },
  blue: {
    key: 'blue',
    label: 'Ocean Blue',
    swatchHex: '#5B8DEF',
    gradientFrom: '#3B6FD8',
    gradientTo: '#23499E',
    accentHex: '#3B6FD8',
    badgeBg: '#60A5FA',
    badgeText: '#0F172A',
  },
  purple: {
    key: 'purple',
    label: 'Royal Indigo',
    swatchHex: '#8F92F5',
    gradientFrom: '#6D6FE3',
    gradientTo: '#4749A8',
    accentHex: '#6D6FE3',
    badgeBg: '#A5B4FC',
    badgeText: '#1E1B4B',
  },
  orange: {
    key: 'orange',
    label: 'Warm Amber',
    swatchHex: '#E8A145',
    gradientFrom: '#D9821E',
    gradientTo: '#9E5409',
    accentHex: '#D9821E',
    badgeBg: '#FBBF24',
    badgeText: '#451A03',
  },
  slate: {
    key: 'slate',
    label: 'Graphite Slate',
    swatchHex: '#646D7A',
    gradientFrom: '#475569',
    gradientTo: '#1E293B',
    accentHex: '#475569',
    badgeBg: '#94A3B8',
    badgeText: '#0F172A',
  },
};

export interface DashboardMetricsSummary {
  totalRevenue: number;
  thisMonthRevenue: number;
  thisWeekRevenue: number;
  todayRevenue: number;
  totalExpenses: number;
  todayExpenses: number;
  netProfit: number;
  todayProfit: number;
  marginPercentage: string;
  posCount: number;
  manualCount: number;
  unitsSold: number;
  lowStockCount: number;
}

export function computeDashboardMetrics(input: {
  orders: Order[];
  expenses: Expense[];
  products: Product[];
  now?: Date;
}): DashboardMetricsSummary {
  const now = input.now ?? new Date();
  const todayIso = now.toISOString().split('T')[0];
  const monthPrefix = todayIso.slice(0, 7);

  const weekStart = new Date(now);
  weekStart.setDate(now.getDate() - 6);
  const weekStartIso = weekStart.toISOString().split('T')[0];

  let totalRevenue = 0;
  let thisMonthRevenue = 0;
  let thisWeekRevenue = 0;
  let todayRevenue = 0;
  let unitsSold = 0;
  let posCount = 0;
  let manualCount = 0;

  for (const order of input.orders) {
    totalRevenue += order.total;
    const orderDay = (order.createdAt || '').slice(0, 10);
    if (orderDay.startsWith(monthPrefix)) {
      thisMonthRevenue += order.total;
    }
    if (orderDay >= weekStartIso) {
      thisWeekRevenue += order.total;
    }
    if (orderDay === todayIso) {
      todayRevenue += order.total;
    }
    if (order.paymentMethod === 'bank_transfer') {
      manualCount += 1;
    } else {
      posCount += 1;
    }
    for (const item of order.items || []) {
      unitsSold += item.quantity;
    }
  }

  let totalExpenses = 0;
  let todayExpenses = 0;
  for (const ex of input.expenses) {
    totalExpenses += ex.amount;
    if ((ex.date || '').slice(0, 10) === todayIso) {
      todayExpenses += ex.amount;
    }
  }

  const netProfit = totalRevenue - totalExpenses;
  const todayProfit = todayRevenue - todayExpenses;
  const rawMargin = totalRevenue > 0 ? (netProfit / totalRevenue) * 100 : 0;
  const marginPercentage = `${rawMargin.toFixed(1)}%`;

  const lowStockCount = input.products.filter((p) => p.stock <= p.minStockAlert).length;

  return {
    totalRevenue,
    thisMonthRevenue,
    thisWeekRevenue,
    todayRevenue,
    totalExpenses,
    todayExpenses,
    netProfit,
    todayProfit,
    marginPercentage,
    posCount,
    manualCount,
    unitsSold,
    lowStockCount,
  };
}

export function getGreetingByHour(hour: number, language: Language): string {
  if (language === 'sw') {
    if (hour < 12) return 'Habari za asubuhi';
    if (hour < 17) return 'Habari za mchana';
    return 'Habari za jioni';
  }
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function getOrdinalDay(day: number): string {
  if (day >= 11 && day <= 13) return `${day}th`;
  switch (day % 10) {
    case 1:
      return `${day}st`;
    case 2:
      return `${day}nd`;
    case 3:
      return `${day}rd`;
    default:
      return `${day}th`;
  }
}

export function formatDashboardDate(date: Date, language: Language): string {
  if (language === 'sw') {
    return date.toLocaleDateString('sw-TZ', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  }
  const weekday = date.toLocaleDateString('en-US', { weekday: 'long' });
  const month = date.toLocaleDateString('en-US', { month: 'long' });
  const day = getOrdinalDay(date.getDate());
  const year = date.getFullYear();
  return `${weekday}, ${month} ${day} ${year}`;
}

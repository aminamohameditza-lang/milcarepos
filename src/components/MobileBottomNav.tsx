import { LayoutGrid, ShoppingBag, Package, PieChart, Menu } from 'lucide-react';
import { Language } from '../types';

interface MobileBottomNavProps {
  activeTab: string;
  language?: Language;
  accentHex?: string;
  onNavigateTab: (tab: string) => void;
  onOpenMobileSidebar: () => void;
}

export function MobileBottomNav({
  activeTab,
  language = 'en',
  accentHex = '#095B3B',
  onNavigateTab,
  onOpenMobileSidebar,
}: MobileBottomNavProps) {
  const isSwahili = language === 'sw';

  return (
    <nav
      aria-label="Mobile Navigation"
      className="fixed bottom-0 left-0 right-0 z-30 lg:hidden bg-white/95 dark:bg-[#111820]/95 backdrop-blur-md border-t border-black/[0.07] dark:border-white/[0.08] px-2 pt-1.5 pb-2 grid grid-cols-5 items-end"
    >
      {/* Home */}
      <button
        type="button"
        onClick={() => onNavigateTab('dashboard')}
        className="flex flex-col items-center justify-center min-h-[44px] gap-1 cursor-pointer transition active:scale-95"
        style={{ color: activeTab === 'dashboard' ? accentHex : undefined }}
      >
        <LayoutGrid
          className={`w-5 h-5 ${activeTab === 'dashboard' ? '' : 'text-slate-500 dark:text-slate-400'}`}
        />
        <span
          className={`text-[11px] font-bold leading-none ${
            activeTab === 'dashboard' ? '' : 'text-slate-500 dark:text-slate-400 font-semibold'
          }`}
        >
          {isSwahili ? 'Mwanzo' : 'Home'}
        </span>
        <span
          className="w-1.5 h-1.5 rounded-full transition-opacity"
          style={{
            backgroundColor: accentHex,
            opacity: activeTab === 'dashboard' ? 1 : 0,
          }}
        />
      </button>

      {/* Elevated POS Button */}
      <button
        type="button"
        onClick={() => onNavigateTab('pos')}
        className="flex flex-col items-center justify-center min-h-[44px] gap-1 cursor-pointer transition active:scale-95"
      >
        <span
          className="w-12 h-12 -mt-6 rounded-2xl text-white flex items-center justify-center shadow-lg transition-transform"
          style={{
            backgroundColor: accentHex,
            boxShadow: `0 10px 22px -6px ${accentHex}70`,
          }}
        >
          <ShoppingBag className="w-5 h-5" />
        </span>
        <span
          className={`text-[11px] font-extrabold leading-none ${
            activeTab === 'pos' ? 'text-slate-900 dark:text-white' : 'text-slate-800 dark:text-slate-200'
          }`}
        >
          POS
        </span>
        <span
          className="w-1.5 h-1.5 rounded-full transition-opacity"
          style={{
            backgroundColor: accentHex,
            opacity: activeTab === 'pos' ? 1 : 0,
          }}
        />
      </button>

      {/* Products */}
      <button
        type="button"
        onClick={() => onNavigateTab('inventory')}
        className="flex flex-col items-center justify-center min-h-[44px] gap-1 cursor-pointer transition active:scale-95"
        style={{ color: activeTab === 'inventory' ? accentHex : undefined }}
      >
        <Package
          className={`w-5 h-5 ${activeTab === 'inventory' ? '' : 'text-slate-500 dark:text-slate-400'}`}
        />
        <span
          className={`text-[11px] leading-none ${
            activeTab === 'inventory' ? 'font-bold' : 'text-slate-500 dark:text-slate-400 font-semibold'
          }`}
        >
          {isSwahili ? 'Bidhaa' : 'Products'}
        </span>
        <span
          className="w-1.5 h-1.5 rounded-full transition-opacity"
          style={{
            backgroundColor: accentHex,
            opacity: activeTab === 'inventory' ? 1 : 0,
          }}
        />
      </button>

      {/* Reports */}
      <button
        type="button"
        onClick={() => onNavigateTab('reports')}
        className="flex flex-col items-center justify-center min-h-[44px] gap-1 cursor-pointer transition active:scale-95"
        style={{ color: activeTab === 'reports' || activeTab === 'finance' ? accentHex : undefined }}
      >
        <PieChart
          className={`w-5 h-5 ${
            activeTab === 'reports' || activeTab === 'finance' ? '' : 'text-slate-500 dark:text-slate-400'
          }`}
        />
        <span
          className={`text-[11px] leading-none ${
            activeTab === 'reports' || activeTab === 'finance'
              ? 'font-bold'
              : 'text-slate-500 dark:text-slate-400 font-semibold'
          }`}
        >
          {isSwahili ? 'Ripoti' : 'Reports'}
        </span>
        <span
          className="w-1.5 h-1.5 rounded-full transition-opacity"
          style={{
            backgroundColor: accentHex,
            opacity: activeTab === 'reports' || activeTab === 'finance' ? 1 : 0,
          }}
        />
      </button>

      {/* Menu */}
      <button
        type="button"
        onClick={onOpenMobileSidebar}
        className="flex flex-col items-center justify-center min-h-[44px] gap-1 cursor-pointer transition active:scale-95 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
      >
        <Menu className="w-5 h-5" />
        <span className="text-[11px] font-semibold leading-none">
          {isSwahili ? 'Menyu' : 'Menu'}
        </span>
        <span className="w-1.5 h-1.5 rounded-full opacity-0" />
      </button>
    </nav>
  );
}

import { useState, useRef, useEffect } from 'react';
import { Tenant, Branch, Language, Product, Order } from '../types';
import {
  Menu,
  Globe,
  Moon,
  Sun,
  Mail,
  LogOut,
  MapPin,
  Search,
  X,
  AlertTriangle,
  CheckCircle2,
  Package,
  ArrowRight,
  Building,
  ChevronDown,
  Check,
} from 'lucide-react';

interface NavbarProps {
  currentTenant: Tenant;
  branches: Branch[];
  currentBranchId: string;
  onBranchChange?: (branchId: string) => void;
  language: Language;
  products: Product[];
  orders: Order[];
  accentHex?: string;
  onLanguageToggle: () => void;
  onOpenMobileSidebar: () => void;
  onNavigateTab: (tab: string) => void;
  onExit: () => void;
}

export function Navbar({
  currentTenant,
  branches,
  currentBranchId,
  onBranchChange,
  language,
  products,
  orders,
  accentHex = '#095B3B',
  onLanguageToggle,
  onOpenMobileSidebar,
  onNavigateTab,
  onExit,
}: NavbarProps) {
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isInboxOpen, setIsInboxOpen] = useState(false);
  const [isBranchMenuOpen, setIsBranchMenuOpen] = useState(false);
  const branchMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (branchMenuRef.current && !branchMenuRef.current.contains(event.target as Node)) {
        setIsBranchMenuOpen(false);
      }
    }
    if (isBranchMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [isBranchMenuOpen]);

  const currentBranch = branches.find((b) => b.id === currentBranchId);
  const branchName = currentBranchId === 'all' ? 'All Branches' : currentBranch?.name || 'Main Branch';
  const userTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  const lowStockProducts = products.filter((p) => p.stock <= p.minStockAlert);
  const unreadAlertsCount = lowStockProducts.length;

  const handleToggleDarkMode = () => {
    document.documentElement.classList.toggle('dark');
  };

  const quickModules = [
    { id: 'dashboard', label: 'Sales Report & Dashboard' },
    { id: 'pos', label: 'Smart POS Register' },
    { id: 'inventory', label: 'Products & Inventory' },
    { id: 'reports', label: 'Reports' },
    { id: 'discounts', label: 'Discount Approvals & Promos' },
    { id: 'crm', label: 'Customers & Loyalty' },
    { id: 'distribution', label: 'Distribution & Suppliers' },
    { id: 'settings', label: 'Settings & Setup' },
  ];

  const matchingModules = quickModules.filter((m) =>
    m.label.toLowerCase().includes(searchQuery.toLowerCase())
  );
  const matchingProducts = products.filter(
    (p) =>
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.sku.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <>
      <header className="bg-[#f3f2ee]/90 dark:bg-[#090d11]/90 backdrop-blur-md border-b border-black/[0.06] dark:border-white/[0.08] text-slate-900 dark:text-slate-100 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-2.5 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-1.5 sm:gap-3">
          {/* Left: Menu + Desktop Brand & Branch Display */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 shrink-0 md:shrink">
            <button
              type="button"
              onClick={onOpenMobileSidebar}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 shadow-sm hover:bg-slate-50 dark:hover:bg-slate-700 flex items-center justify-center transition cursor-pointer active:scale-95 shrink-0"
              aria-label="Open Menu"
              title="Open Menu"
            >
              <Menu className="w-4 h-4 text-slate-700 dark:text-slate-200" />
            </button>

            <div className="hidden md:flex items-center gap-2.5 min-w-0">
              <div
                className="w-8 h-8 rounded-xl flex items-center justify-center text-white font-extrabold text-sm shadow-sm shrink-0"
                style={{ backgroundColor: accentHex }}
              >
                {currentTenant.name.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <span className="font-bold text-sm tracking-tight block truncate max-w-[180px]">
                  {currentTenant.name}
                </span>
                <button
                  type="button"
                  onClick={() => setIsBranchMenuOpen((prev) => !prev)}
                  className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1 truncate hover:text-[#095B3B] dark:hover:text-emerald-400 transition cursor-pointer text-left"
                  title="Click to switch branch"
                >
                  <MapPin className="w-3 h-3 shrink-0" style={{ color: accentHex }} />
                  <span className="truncate">
                    {branchName} ({userTimeZone})
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* Center-Right: Tactile Circular & Capsule Action Controls */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            {/* Branch Switcher Icon Button & Dropdown */}
            <div className="relative" ref={branchMenuRef}>
              <button
                type="button"
                onClick={() => {
                  setIsInboxOpen(false);
                  setIsSearchOpen(false);
                  setIsBranchMenuOpen((prev) => !prev);
                }}
                className={`h-9 sm:h-10 px-2 sm:px-2.5 rounded-full border text-xs font-bold flex items-center gap-1 sm:gap-1.5 transition cursor-pointer active:scale-95 shrink-0 ${
                  isBranchMenuOpen
                    ? 'bg-[#E8F7EF] dark:bg-emerald-950/60 border-[#095B3B] dark:border-emerald-600 text-[#095B3B] dark:text-emerald-300'
                    : 'bg-white dark:bg-slate-800 border-slate-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-200 shadow-sm hover:bg-slate-50 dark:hover:bg-slate-700'
                }`}
                title={`Active Branch: ${branchName} (Click to switch branch)`}
                aria-label={`Branch: ${branchName}`}
              >
                <Building className="w-4 h-4 text-[#095B3B] dark:text-emerald-400 shrink-0" />
                <span className="max-w-[75px] sm:max-w-[125px] truncate hidden xs:inline sm:inline">
                  {branchName}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${
                    isBranchMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {isBranchMenuOpen && (
                <div className="fixed top-14 left-3 right-3 sm:absolute sm:top-full sm:left-auto sm:right-0 sm:mt-2 sm:w-64 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl p-2 z-50 space-y-1">
                  <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900 dark:text-white uppercase tracking-wider">
                      <Building className="w-3.5 h-3.5 text-[#095B3B] dark:text-emerald-400" />
                      <span>Select Branch</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsBranchMenuOpen(false)}
                      className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                      aria-label="Close branch selector"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="max-h-60 overflow-y-auto space-y-1 py-1">
                    <button
                      type="button"
                      onClick={() => {
                        onBranchChange?.('all');
                        setIsBranchMenuOpen(false);
                      }}
                      className={`w-full px-3 py-2 rounded-xl text-left text-xs font-bold flex items-center justify-between transition cursor-pointer ${
                        currentBranchId === 'all'
                          ? 'bg-[#E8F7EF] dark:bg-emerald-950/60 text-[#095B3B] dark:text-emerald-300'
                          : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <span className="truncate">All Branches</span>
                      {currentBranchId === 'all' && (
                        <Check className="w-3.5 h-3.5 text-[#095B3B] dark:text-emerald-400 shrink-0" />
                      )}
                    </button>

                    {branches.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => {
                          onBranchChange?.(b.id);
                          setIsBranchMenuOpen(false);
                        }}
                        className={`w-full px-3 py-2 rounded-xl text-left text-xs font-bold flex items-center justify-between transition cursor-pointer ${
                          currentBranchId === b.id
                            ? 'bg-[#E8F7EF] dark:bg-emerald-950/60 text-[#095B3B] dark:text-emerald-300'
                            : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <div className="min-w-0 pr-2">
                          <div className="truncate">{b.name}</div>
                          {b.location && (
                            <div className="text-[10px] text-slate-400 font-normal truncate">
                              {b.location}
                            </div>
                          )}
                        </div>
                        {currentBranchId === b.id && (
                          <Check className="w-3.5 h-3.5 text-[#095B3B] dark:text-emerald-400 shrink-0" />
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
            {/* Language Switcher */}
            <button
              type="button"
              onClick={onLanguageToggle}
              className="h-9 sm:h-10 px-2.5 sm:px-3 rounded-full bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 shadow-sm hover:bg-slate-50 dark:hover:bg-slate-700 flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 transition cursor-pointer whitespace-nowrap active:scale-95"
              title={`Switch Language (${language.toUpperCase()})`}
              aria-label={`Language ${language}`}
            >
              <Globe className="w-4 h-4" style={{ color: accentHex }} />
              <span className="uppercase">{language}</span>
            </button>

            {/* Dark Mode Toggle */}
            <button
              type="button"
              onClick={handleToggleDarkMode}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-200 shadow-sm hover:bg-slate-50 dark:hover:bg-slate-700 flex items-center justify-center transition cursor-pointer active:scale-95 shrink-0"
              title="Toggle Dark Mode"
              aria-label="Toggle Dark Mode"
            >
              <Moon className="w-4 h-4 block dark:hidden" />
              <Sun className="w-4 h-4 hidden dark:block text-amber-400" />
            </button>

            {/* Quick Global Search */}
            <button
              type="button"
              onClick={() => {
                setIsInboxOpen(false);
                setIsSearchOpen(true);
              }}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-200 shadow-sm hover:bg-slate-50 dark:hover:bg-slate-700 flex items-center justify-center transition cursor-pointer active:scale-95 shrink-0"
              title="Quick Search"
              aria-label="Quick Search"
            >
              <Search className="w-4 h-4" />
            </button>

            {/* Primary Forest Green Logout Button */}
            <button
              type="button"
              onClick={onExit}
              className="h-9 w-9 sm:w-auto sm:h-10 sm:px-3.5 rounded-xl text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm hover:brightness-95 transition cursor-pointer active:scale-95 shrink-0 whitespace-nowrap"
              style={{ backgroundColor: accentHex }}
              title="Logout"
              aria-label="Logout"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Logout</span>
            </button>

            {/* Mail / Notifications Inbox Button */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setIsSearchOpen(false);
                  setIsInboxOpen((prev) => !prev);
                }}
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-200 shadow-sm hover:bg-slate-50 dark:hover:bg-slate-700 flex items-center justify-center transition cursor-pointer active:scale-95 relative shrink-0"
                title="Alerts & Notifications"
                aria-label="Notifications"
              >
                <Mail className="w-4 h-4" />
                {unreadAlertsCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadAlertsCount}
                  </span>
                )}
              </button>

              {isInboxOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xl p-4 z-50 space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                    <span className="font-bold text-sm text-slate-900 dark:text-white">Workspace Alerts</span>
                    <button
                      type="button"
                      onClick={() => setIsInboxOpen(false)}
                      className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {lowStockProducts.length === 0 ? (
                    <div className="text-xs text-slate-500 py-3 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      All inventory stock levels are healthy. Recent orders: {orders.length}.
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-56 overflow-y-auto">
                      {lowStockProducts.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            onNavigateTab('inventory');
                            setIsInboxOpen(false);
                          }}
                          className="w-full text-left p-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 hover:bg-amber-100/70 dark:hover:bg-amber-950/50 border border-amber-200/70 dark:border-amber-800/60 flex items-center justify-between gap-2 transition cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{p.name}</div>
                            <div className="text-[11px] text-amber-700 dark:text-amber-300">
                              Low stock: {p.stock} {p.unit} remaining
                            </div>
                          </div>
                          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

      </header>

      {/* Quick Global Search Modal */}
      {isSearchOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-start justify-center p-4 pt-20">
          <div className="bg-white dark:bg-slate-900 w-full max-w-lg rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-100 dark:border-slate-800">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Jump to module, SKU, or product..."
                className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setIsSearchOpen(false)}
                className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
                aria-label="Close Search"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 max-h-80 overflow-y-auto space-y-3">
              <div>
                <div className="px-2 pb-1 text-[11px] font-bold text-slate-400">Modules</div>
                <div className="space-y-1">
                  {matchingModules.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        onNavigateTab(m.id);
                        setIsSearchOpen(false);
                        setSearchQuery('');
                      }}
                      className="w-full px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-left text-sm font-medium text-slate-800 dark:text-slate-200 flex items-center justify-between transition cursor-pointer"
                    >
                      <span>{m.label}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                    </button>
                  ))}
                </div>
              </div>

              {matchingProducts.length > 0 && (
                <div>
                  <div className="px-2 pb-1 text-[11px] font-bold text-slate-400">Products</div>
                  <div className="space-y-1">
                    {matchingProducts.slice(0, 5).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          onNavigateTab('inventory');
                          setIsSearchOpen(false);
                          setSearchQuery('');
                        }}
                        className="w-full px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-left text-sm flex items-center justify-between transition cursor-pointer"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Package className="w-4 h-4 shrink-0" style={{ color: accentHex }} />
                          <span className="truncate font-medium text-slate-800 dark:text-slate-200">{p.name}</span>
                        </div>
                        <span className="text-xs font-mono text-slate-500 shrink-0">{p.sku}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

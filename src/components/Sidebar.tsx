import { Tenant, Branch, Language } from '../types';
import { translations } from '../i18n/translations';
import { getSidebarTranslations, formatStaffBadge } from '../utils/sidebarNavigation';
import { normalizeCanonicalRole } from '../utils/staffAuthBackend';
import { 
  LayoutDashboard, 
  ShoppingCart, 
  Package, 
  Users, 
  UserCheck, 
  Sparkles, 
  Settings, 
  CreditCard, 
  Briefcase, 
  Percent, 
  Truck, 
  RefreshCw, 
  MessageSquare, 
  Building, 
  ShieldAlert,
  BarChart2,
  Cpu,
  Receipt,
  LogOut, 
  X 
} from 'lucide-react';

interface SidebarProps {
  activeTab: string;
  onTabChange: (tab: string) => void;
  language: Language;
  currentTenant: Tenant;
  branches: Branch[];
  currentBranchId: string;
  onBranchChange?: (branchId: string) => void;
  userName: string;
  userRole?: string;
  userAccountType?: 'super_admin' | 'business_owner' | 'staff';
  userPermissions?: string[];
  userCustomDuties?: string[];
  accentHex?: string;
  pendingDiscountsCount?: number;
  pendingSyncCount?: number;
  staffCount?: number;
  onExit: () => void;
  isOpenMobile?: boolean;
  onCloseMobile?: () => void;
}

export function Sidebar({
  activeTab,
  onTabChange,
  language,
  currentTenant,
  branches,
  currentBranchId,
  onBranchChange,
  userName,
  userRole = 'Super Administrator',
  userAccountType,
  userPermissions,
  userCustomDuties = [],
  accentHex = '#095B3B',
  pendingDiscountsCount = 0,
  pendingSyncCount = 0,
  staffCount = 0,
  onExit,
  isOpenMobile = false,
  onCloseMobile = () => {},
}: SidebarProps) {
  const t = translations[language];
  const tSidebar = getSidebarTranslations(language);

  const canonicalRole = normalizeCanonicalRole(userRole);
  const isSuperAdmin =
    userAccountType === 'super_admin' ||
    userAccountType === 'business_owner' ||
    canonicalRole === 'super_admin';

  const allMenuItems = [
    { id: 'dashboard', label: tSidebar.dashboard, icon: LayoutDashboard, roles: ['all'] },
    { id: 'pos', label: tSidebar.pos, icon: ShoppingCart, roles: ['all'] },
    { id: 'inventory', label: tSidebar.inventory, icon: Package, roles: ['all'] },
    { id: 'discounts', label: tSidebar.discounts, icon: Percent, badge: pendingDiscountsCount > 0 ? pendingDiscountsCount.toString() : undefined, roles: ['owner', 'admin', 'manager', 'super administrator'] },
    { id: 'reports', label: tSidebar.reports, icon: BarChart2, roles: ['owner', 'admin', 'accountant', 'manager', 'super administrator'] },
    { id: 'branches', label: tSidebar.branches, icon: Building, badge: branches.length.toString(), roles: ['owner', 'admin', 'manager', 'super administrator'] },
    { id: 'expenses', label: tSidebar.expenses, icon: Receipt, roles: ['owner', 'admin', 'accountant', 'manager', 'super administrator'] },
    { id: 'crm', label: tSidebar.crm, icon: Users, roles: ['owner', 'admin', 'manager', 'sales person', 'super administrator'] },
    { id: 'credit', label: tSidebar.credit, icon: CreditCard, roles: ['owner', 'admin', 'accountant', 'super administrator'] },
    { id: 'distribution', label: tSidebar.distribution, icon: Truck, roles: ['owner', 'admin', 'super administrator'] },
    { id: 'staff', label: tSidebar.staff, icon: UserCheck, badge: formatStaffBadge(staffCount), roles: ['owner', 'admin', 'super administrator'] },
    { id: 'audit', label: tSidebar.audit, icon: ShieldAlert, roles: ['owner', 'admin', 'super administrator'] },
    { id: 'projects', label: tSidebar.projects, icon: Briefcase, roles: ['owner', 'admin', 'super administrator'] },
    { id: 'aiDocs', label: tSidebar.aiDocs, icon: Cpu, roles: ['owner', 'admin', 'super administrator'] },
    { id: 'sync', label: tSidebar.sync, icon: RefreshCw, badge: pendingSyncCount > 0 ? pendingSyncCount.toString() : undefined, roles: ['all'] },
    { id: 'sms', label: tSidebar.sms, icon: MessageSquare, roles: ['owner', 'admin', 'super administrator'] },
    { id: 'aiAdvisor', label: tSidebar.aiAdvisor, icon: Sparkles, roles: ['owner', 'admin', 'super administrator'] },
    { id: 'settings', label: tSidebar.settings, icon: Settings, roles: ['owner', 'admin', 'super administrator'] },
  ];

  const menuItems = allMenuItems.filter((item) => {
    if (isSuperAdmin) {
      return true;
    }
    if (Array.isArray(userPermissions) && userPermissions.length > 0) {
      return userPermissions.includes(item.id);
    }
    if (canonicalRole === 'cashier') {
      return ['dashboard', 'pos', 'sync'].includes(item.id);
    }
    if (canonicalRole === 'storekeeper') {
      return ['dashboard', 'inventory', 'distribution', 'sync'].includes(item.id);
    }
    if (canonicalRole === 'salesperson') {
      return ['dashboard', 'pos', 'crm', 'credit', 'sync'].includes(item.id);
    }
    if (canonicalRole === 'accountant') {
      return ['dashboard', 'reports', 'credit', 'projects', 'discounts', 'sync'].includes(item.id);
    }
    if (canonicalRole === 'manager') {
      return [
        'dashboard',
        'pos',
        'inventory',
        'discounts',
        'reports',
        'branches',
        'crm',
        'credit',
        'distribution',
        'sync',
      ].includes(item.id);
    }
    return ['dashboard', 'pos', 'sync'].includes(item.id);
  });

  const content = (
    <div className="w-80 bg-white dark:bg-[#111820] border-r border-black/[0.07] dark:border-white/[0.08] h-full flex flex-col justify-between p-5 overflow-y-auto text-slate-900 dark:text-white shadow-xl">
      
      {/* Top Brand & Close */}
      <div className="space-y-4">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center space-x-3">
            <div
              className="w-10 h-10 rounded-2xl flex items-center justify-center text-white font-bold text-lg shadow-sm"
              style={{ backgroundColor: accentHex }}
            >
              {currentTenant.name.charAt(0).toUpperCase()}
            </div>
            <div>
              <h2 className="font-bold text-base tracking-tight">{currentTenant.name}</h2>
              <p className="text-[11px] text-slate-400 font-medium">{tSidebar.smartBusinessSaaS}</p>
            </div>
          </div>
          <button onClick={onCloseMobile} className="md:hidden text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Items */}
        <nav className="space-y-1">
          {menuItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  onTabChange(item.id);
                  onCloseMobile();
                }}
                className={`w-full flex items-center justify-between px-3.5 py-3 rounded-xl text-sm font-semibold transition cursor-pointer ${
                  isActive
                    ? 'text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
                style={isActive ? { backgroundColor: accentHex } : undefined}
              >
                <div className="flex items-center space-x-3">
                  <Icon className={`w-4 h-4 ${isActive ? 'text-white' : 'text-slate-500'}`} />
                  <span>{item.label}</span>
                </div>
                {item.badge !== undefined && (
                  <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${isActive ? 'bg-white/20 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}`}>
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* User Profile & Exit */}
      <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
        <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-100 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between">
            <div>
              <div className="font-bold text-xs text-slate-900 dark:text-white">{userName}</div>
              <div className="text-[10px] text-[#0d6b43] dark:text-emerald-400 font-semibold mt-0.5">{userRole}</div>
            </div>
            <div className="w-8 h-8 rounded-full bg-[#0d6b43] text-white font-bold text-xs flex items-center justify-center">
              {userName.charAt(0)}
            </div>
          </div>

          {userCustomDuties.length > 0 && (
            <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700/70 space-y-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {tSidebar.assignedDuties}
              </div>
              <div className="flex flex-wrap gap-1">
                {userCustomDuties.map((duty) => (
                  <span
                    key={duty}
                    className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-[#095B3B] dark:text-emerald-300 text-[10px] font-semibold"
                  >
                    {duty}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between px-2 text-xs font-semibold">
          <button onClick={() => { onTabChange('settings'); onCloseMobile(); }} className="text-slate-500 hover:text-slate-900 dark:hover:text-white">
            {tSidebar.myProfile}
          </button>
          <button onClick={onExit} className="text-rose-600 hover:text-rose-700 flex items-center">
            <LogOut className="w-3.5 h-3.5 mr-1" /> {tSidebar.exit}
          </button>
        </div>
      </div>

    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <div className="hidden lg:block shrink-0">
        {content}
      </div>

      {/* Mobile Drawer */}
      {isOpenMobile && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex lg:hidden">
          {content}
          <div className="flex-1" onClick={onCloseMobile}></div>
        </div>
      )}
    </>
  );
}

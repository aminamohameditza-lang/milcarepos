/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { 
  Tenant, 
  Branch, 
  UserProfile, 
  Product, 
  Order, 
  Customer, 
  Employee, 
  Expense, 
  DiscountRequest,
  PromoCode,
  DiscountPolicy,
  Language,
  StockHistoryEntry,
} from './types';
import {
  AuthenticatedUser,
  getExistingSupabaseSessionUser,
  subscribeToSupabaseAuthChanges,
  signOutSupabaseAuth,
} from './services/auth';
import { isSupabaseConfigured } from './services/supabaseClient';
import { pullWorkspaceFromSupabase } from './services/supabaseSync';
import { resolveProtectedRouteState } from './utils/authValidation';
import { resolveLandingTabForRole } from './utils/staffAuthBackend';
import { 
  getTenants, 
  getCurrentTenant, 
  setCurrentTenant,
  saveTenant, 
  getBranches, 
  saveBranch,
  deleteBranch,
  getUsers, 
  getProducts, 
  saveProduct, 
  saveProductsBulk,
  deleteProduct, 
  getStockHistory,
  getOrders, 
  saveOrder, 
  getCustomers, 
  saveCustomer, 
  getEmployees, 
  saveEmployee, 
  deleteEmployee,
  getExpenses, 
  saveExpense,
  getDiscountRequests,
  saveDiscountRequest,
  getPromoCodes,
  savePromoCode,
  getDiscountPolicy,
  saveDiscountPolicy,
} from './services/db';
import {
  SyncQueueItem,
  computeSyncStats,
  createSaleSyncRecord,
  createInventorySyncRecord,
} from './utils/offlineSyncQueue';
import {
  ensureSeedSyncHistory,
  getSyncQueueItems,
  enqueueSyncItem,
  triggerBackgroundSync,
  clearSyncedHistory,
  getServiceWorkerDiagnostics,
  subscribeToSyncUpdates,
  ServiceWorkerDiagnostics,
} from './services/offlineSyncDb';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { resolveEmployeeDuties } from './utils/staffDuties';

import { Navbar } from './components/Navbar';
import { Sidebar } from './components/Sidebar';
import { MobileBottomNav } from './components/MobileBottomNav';
import { AuthModal } from './components/AuthModal';
import { OnboardingModal } from './components/OnboardingModal';
import { ReceiptModal } from './components/ReceiptModal';
import { QuickSaleScannerModal } from './components/QuickSaleScannerModal';
import { DASHBOARD_THEMES, DashboardThemeKey } from './utils/dashboardMetrics';
import { WifiOff } from 'lucide-react';

import { DashboardModule } from './components/modules/DashboardModule';
import { PosModule } from './components/modules/PosModule';
import { InventoryModule } from './components/modules/InventoryModule';
import { BranchesModule } from './components/modules/BranchesModule';
import { StaffManagementModule } from './components/modules/StaffManagementModule';
import { AuditLogsModule } from './components/modules/AuditLogsModule';
import { CreditDeniModule } from './components/modules/CreditDeniModule';
import { ProjectsBillingModule } from './components/modules/ProjectsBillingModule';
import { DistributionModule } from './components/modules/DistributionModule';
import { OfflineSyncModule } from './components/modules/OfflineSyncModule';
import { AiDocsGroundingModule } from './components/modules/AiDocsGroundingModule';
import { CrmModule } from './components/modules/CrmModule';
import { HrModule } from './components/modules/HrModule';
import { FinanceModule } from './components/modules/FinanceModule';
import { DiscountApprovalsModule } from './components/modules/DiscountApprovalsModule';
import { AiAdvisorModule } from './components/modules/AiAdvisorModule';
import { SettingsModule } from './components/modules/SettingsModule';

export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [isAuthChecking, setIsAuthChecking] = useState<boolean>(true);
  const [authUser, setAuthUser] = useState<AuthenticatedUser | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [currentTenant, setCurrentTenantState] = useState<Tenant>(getCurrentTenant());
  const [branches, setBranches] = useState<Branch[]>(() => getBranches(getCurrentTenant().id));
  const [currentBranchId, setCurrentBranchId] = useState<string>(() => {
    const curr = getCurrentTenant();
    const bList = getBranches(curr.id);
    return bList[0]?.id || 'b-1';
  });
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [stockHistory, setStockHistory] = useState<StockHistoryEntry[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);

  const branchProducts = products.filter(p => p.branchId === currentBranchId || !p.branchId);
  const branchOrders = orders.filter(o => o.branchId === currentBranchId);
  const branchExpenses = expenses.filter(ex => ex.branchId === currentBranchId);
  const branchCustomers = customers.filter(c => c.branchId === currentBranchId || !c.branchId);
  const branchStockHistory = stockHistory.filter(sh => sh.branchId === currentBranchId);
  const [discountRequests, setDiscountRequests] = useState<DiscountRequest[]>([]);
  const [promoCodes, setPromoCodes] = useState<PromoCode[]>([]);
  const [discountPolicy, setDiscountPolicy] = useState<DiscountPolicy>(
    getDiscountPolicy(getCurrentTenant().id)
  );

  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [language, setLanguage] = useState<Language>('en');
  const [isOnboardingOpen, setIsOnboardingOpen] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isQuickSaleOpen, setIsQuickSaleOpen] = useState(false);
  const [receiptOrder, setReceiptOrder] = useState<Order | null>(null);
  const [themeColor, setThemeColor] = useState<DashboardThemeKey>('green');

  const isBrowserOnline = useOnlineStatus();
  const [simulateOffline, setSimulateOffline] = useState(false);
  const [syncItems, setSyncItems] = useState<SyncQueueItem[]>([]);
  const [isSyncingQueue, setIsSyncingQueue] = useState(false);
  const [swDiagnostics, setSwDiagnostics] = useState<ServiceWorkerDiagnostics>({
    supported: typeof navigator !== 'undefined' && 'serviceWorker' in navigator,
    registered: false,
    active: false,
    syncManagerSupported: typeof window !== 'undefined' && 'SyncManager' in window,
    state: 'Initializing',
  });
  const wasOfflineRef = useRef(false);

  const refreshSyncQueue = useCallback(async (tenantId: string) => {
    const [items, diag] = await Promise.all([
      getSyncQueueItems(tenantId),
      getServiceWorkerDiagnostics(),
    ]);
    setSyncItems(items);
    setSwDiagnostics(diag);
  }, []);

  const runSyncNow = useCallback(
    async (forceSimulateOffline = simulateOffline): Promise<number> => {
      setIsSyncingQueue(true);
      try {
        const result = await triggerBackgroundSync({ simulateOffline: forceSimulateOffline });
        await refreshSyncQueue(currentTenant.id);
        return result.syncedCount;
      } finally {
        setIsSyncingQueue(false);
      }
    },
    [currentTenant.id, refreshSyncQueue, simulateOffline]
  );

  const refreshWorkspace = () => {
    const curr = getCurrentTenant();
    setCurrentTenantState(curr);
    setTenants(getTenants());
    setBranches(getBranches(curr.id));
    setUsers(getUsers(curr.id));
    setProducts(getProducts(curr.id));
    setStockHistory(getStockHistory(curr.id));
    setOrders(getOrders(curr.id));
    setCustomers(getCustomers(curr.id));
    setEmployees(getEmployees(curr.id));
    setExpenses(getExpenses(curr.id));
    setDiscountRequests(getDiscountRequests(curr.id));
    setPromoCodes(getPromoCodes(curr.id));
    setDiscountPolicy(getDiscountPolicy(curr.id));
  };

  useEffect(() => {
    const tList = getTenants();
    const curr = getCurrentTenant();
    if (curr.name === 'Duka Kuu Dar es Salaam' || curr.name === 'milemarket') {
      curr.name = 'milecarepos';
      curr.slug = 'milecarepos';
      saveTenant(curr);
      setTenants(getTenants());
    } else {
      setTenants(tList);
    }
    setCurrentTenantState(curr);
    setLanguage(curr.language || 'en');

    const bList = getBranches(curr.id);
    setBranches(bList);

    setUsers(getUsers(curr.id));
    setProducts(getProducts(curr.id));
    setStockHistory(getStockHistory(curr.id));
    setOrders(getOrders(curr.id));
    setCustomers(getCustomers(curr.id));
    setEmployees(getEmployees(curr.id));
    setExpenses(getExpenses(curr.id));
    setDiscountRequests(getDiscountRequests(curr.id));
    setPromoCodes(getPromoCodes(curr.id));
    setDiscountPolicy(getDiscountPolicy(curr.id));

    ensureSeedSyncHistory(curr.id)
      .then(async (items) => {
        setSyncItems(items);
        if (typeof navigator === 'undefined' || navigator.onLine) {
          const hasPending = items.some((i) => i.status === 'pending' || i.status === 'failed');
          if (hasPending) {
            await triggerBackgroundSync({ simulateOffline: false });
            const refreshed = await getSyncQueueItems(curr.id);
            setSyncItems(refreshed);
          }
        }
      })
      .catch(() => undefined);
    getServiceWorkerDiagnostics().then(setSwDiagnostics).catch(() => undefined);
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.ready
        .then(() => getServiceWorkerDiagnostics())
        .then(setSwDiagnostics)
        .catch(() => undefined);
      const handleControllerChange = () => {
        getServiceWorkerDiagnostics().then(setSwDiagnostics).catch(() => undefined);
      };
      navigator.serviceWorker.addEventListener('controllerchange', handleControllerChange);
      return () => {
        navigator.serviceWorker.removeEventListener('controllerchange', handleControllerChange);
      };
    }
  }, []);

  // Restore active Supabase Auth session, monitor auth state changes, and guard protected routes
  useEffect(() => {
    let active = true;
    const initialPathname = typeof window !== 'undefined' ? window.location.pathname : '/';

    const applyUnauthenticatedRoute = (pathname = initialPathname) => {
      if (typeof window === 'undefined') return;
      const routeState = resolveProtectedRouteState({
        pathname,
        isAuthenticated: false,
      });
      if (routeState.redirectPath) {
        window.history.replaceState(null, '', routeState.redirectPath);
      }
      if (routeState.accessDeniedRedirect) {
        setAuthNotice('Please sign in with a registered account to access that page.');
      }
    };

    const applyAuthenticatedRoute = (
      preferredTab?: string,
      pathname = initialPathname,
      userForGuard?: AuthenticatedUser | null
    ) => {
      if (typeof window === 'undefined') return;
      const routeState = resolveProtectedRouteState({
        pathname,
        isAuthenticated: true,
        activeTab: preferredTab,
      });
      let targetTab = routeState.resolvedTab;
      if (
        userForGuard &&
        userForGuard.accountType === 'staff' &&
        Array.isArray(userForGuard.permissions) &&
        userForGuard.permissions.length > 0 &&
        !userForGuard.permissions.includes(targetTab)
      ) {
        targetTab = resolveLandingTabForRole(
          userForGuard.canonicalRole || userForGuard.role,
          userForGuard.permissions
        );
      }
      setActiveTab(targetTab);
      if (routeState.redirectPath || targetTab !== routeState.resolvedTab) {
        window.history.replaceState(null, '', `/${targetTab}`);
      }
    };

    if (!isSupabaseConfigured()) {
      setIsAuthenticated(false);
      setAuthUser(null);
      setIsAuthChecking(false);
      applyUnauthenticatedRoute();
      return;
    }

    getExistingSupabaseSessionUser()
      .then(async (sessionUser) => {
        if (!active) return;
        if (sessionUser) {
          setAuthUser(sessionUser);
          setIsAuthenticated(true);
          setAuthNotice(null);
          if (sessionUser.businessId) {
            setCurrentTenant(sessionUser.businessId);
            refreshWorkspace();
          }
          const landingTab = resolveLandingTabForRole(
            sessionUser.canonicalRole || sessionUser.role,
            sessionUser.permissions
          );
          applyAuthenticatedRoute(landingTab, initialPathname, sessionUser);
          const synced = await pullWorkspaceFromSupabase();
          if (active && synced.ok && synced.counts.tenants > 0) {
            refreshWorkspace();
          }
        } else {
          setAuthUser(null);
          setIsAuthenticated(false);
          applyUnauthenticatedRoute();
        }
      })
      .catch(() => {
        if (!active) return;
        setAuthUser(null);
        setIsAuthenticated(false);
        applyUnauthenticatedRoute();
      })
      .finally(() => {
        if (active) setIsAuthChecking(false);
      });

    const unsubscribeAuth = subscribeToSupabaseAuthChanges((nextUser, event) => {
      if (!active) return;
      if (nextUser) {
        setAuthUser(nextUser);
        setIsAuthenticated(true);
        setAuthNotice(null);
        if (nextUser.businessId && event !== 'TOKEN_REFRESHED') {
          setCurrentTenant(nextUser.businessId);
          refreshWorkspace();
        }
        if (event === 'SIGNED_IN') {
          const landingTab = resolveLandingTabForRole(
            nextUser.canonicalRole || nextUser.role,
            nextUser.permissions
          );
          applyAuthenticatedRoute(landingTab, '/', nextUser);
          pullWorkspaceFromSupabase()
            .then((res) => {
              if (active && res.ok && res.counts.tenants > 0) {
                refreshWorkspace();
              }
            })
            .catch(() => undefined);
        }
      } else {
        setAuthUser(null);
        setIsAuthenticated(false);
        setActiveTab('dashboard');
        if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
          window.history.replaceState(null, '', '/login');
        }
      }
    });

    return () => {
      active = false;
      unsubscribeAuth();
    };
  }, []);

  // Re-enforce protected route guard on browser back/forward navigation
  useEffect(() => {
    const handlePopState = () => {
      if (typeof window === 'undefined') return;
      const routeState = resolveProtectedRouteState({
        pathname: window.location.pathname,
        isAuthenticated,
        activeTab,
      });
      if (routeState.redirectPath) {
        window.history.replaceState(null, '', routeState.redirectPath);
      }
      if (!isAuthenticated && routeState.accessDeniedRedirect) {
        setAuthNotice('Please sign in with a registered account to access that page.');
      } else if (isAuthenticated) {
        setActiveTab(routeState.resolvedTab);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [isAuthenticated, activeTab]);

  // Listen for Service Worker background sync completion / deferred events
  useEffect(() => {
    const unsubscribe = subscribeToSyncUpdates(() => {
      refreshSyncQueue(currentTenant.id).catch(() => undefined);
    });
    return unsubscribe;
  }, [currentTenant.id, refreshSyncQueue]);

  // Automatically drain IndexedDB sync queue when connectivity is restored
  useEffect(() => {
    const effectivelyOnline = isBrowserOnline && !simulateOffline;
    if (!effectivelyOnline) {
      wasOfflineRef.current = true;
      return;
    }

    if (wasOfflineRef.current) {
      wasOfflineRef.current = false;
      runSyncNow(false).catch(() => undefined);
    }
  }, [isBrowserOnline, simulateOffline, runSyncNow]);

  const handleTenantChange = (tenantId: string) => {
    const curr = getCurrentTenant();
    setCurrentTenantState(curr);
    setLanguage(curr.language || 'en');

    const bList = getBranches(curr.id);
    setBranches(bList);
    if (bList.length > 0) {
      setCurrentBranchId(bList[0].id);
    }

    setUsers(getUsers(curr.id));
    setProducts(getProducts(curr.id));
    setStockHistory(getStockHistory(curr.id));
    setOrders(getOrders(curr.id));
    setCustomers(getCustomers(curr.id));
    setEmployees(getEmployees(curr.id));
    setExpenses(getExpenses(curr.id));
    setDiscountRequests(getDiscountRequests(curr.id));
    setPromoCodes(getPromoCodes(curr.id));
    setDiscountPolicy(getDiscountPolicy(curr.id));
  };

  const handleTenantCreated = (newTenant: Tenant) => {
    saveTenant(newTenant);
    handleTenantChange(newTenant.id);
    setTenants(getTenants());
  };

  const handleLanguageToggle = () => {
    const nextLang: Language = language === 'en' ? 'sw' : 'en';
    setLanguage(nextLang);
    const updated = { ...currentTenant, language: nextLang };
    saveTenant(updated);
    setCurrentTenantState(updated);
  };

  const handleSaveProduct = (product: Product) => {
    const existing = products.find((p) => p.id === product.id);
    saveProduct(product);
    setProducts(getProducts(currentTenant.id));
    setStockHistory(getStockHistory(currentTenant.id));

    const operation = !existing
      ? 'create'
      : existing.stock !== product.stock
      ? 'stock_adjust'
      : 'update';
    const queueRecord = createInventorySyncRecord({
      tenantId: currentTenant.id,
      branchId: product.branchId,
      productId: product.id,
      productName: product.name,
      sku: product.sku,
      operation,
      previousStock: existing?.stock,
      newStock: product.stock,
      price: product.price,
    });
    enqueueSyncItem(queueRecord, { simulateOffline })
      .then(() => refreshSyncQueue(currentTenant.id))
      .catch(() => undefined);
  };

  const handleBulkSaveProducts = (batch: Product[]) => {
    if (batch.length === 0) return;
    const existingMap = new Map(products.map((p) => [p.id, p]));
    saveProductsBulk(batch);
    setProducts(getProducts(currentTenant.id));
    setStockHistory(getStockHistory(currentTenant.id));

    Promise.all(
      batch.map((product) => {
        const existing = existingMap.get(product.id);
        const operation = !existing
          ? 'create'
          : existing.stock !== product.stock
          ? 'stock_adjust'
          : 'update';
        const queueRecord = createInventorySyncRecord({
          tenantId: currentTenant.id,
          branchId: product.branchId,
          productId: product.id,
          productName: product.name,
          sku: product.sku,
          operation,
          previousStock: existing?.stock,
          newStock: product.stock,
          price: product.price,
        });
        return enqueueSyncItem(queueRecord, { simulateOffline });
      })
    )
      .then(() => refreshSyncQueue(currentTenant.id))
      .catch(() => undefined);
  };

  const handleDeleteProduct = (productId: string) => {
    const existing = products.find((p) => p.id === productId);
    deleteProduct(productId);
    setProducts(getProducts(currentTenant.id));

    if (existing) {
      const queueRecord = createInventorySyncRecord({
        tenantId: currentTenant.id,
        branchId: existing.branchId,
        productId: existing.id,
        productName: existing.name,
        sku: existing.sku,
        operation: 'delete',
        previousStock: existing.stock,
        newStock: 0,
        price: existing.price,
      });
      enqueueSyncItem(queueRecord, { simulateOffline })
        .then(() => refreshSyncQueue(currentTenant.id))
        .catch(() => undefined);
    }
  };


  const handleSaveOrder = (order: Order) => {
    saveOrder(order);
    setOrders(getOrders(currentTenant.id));
    setProducts(getProducts(currentTenant.id));
    setStockHistory(getStockHistory(currentTenant.id));

    const saleQueueRecord = createSaleSyncRecord(order);
    enqueueSyncItem(saleQueueRecord, { simulateOffline })
      .then(() => refreshSyncQueue(currentTenant.id))
      .catch(() => undefined);
  };

  const handleEnqueueCustomSyncItem = async (item: SyncQueueItem) => {
    if (item.type === 'inventory_adjustment' && typeof item.payload?.newStock === 'number') {
      const prod = products.find((p) => p.id === item.entityId);
      if (prod) {
        saveProduct({ ...prod, stock: item.payload.newStock });
        setProducts(getProducts(currentTenant.id));
        setStockHistory(getStockHistory(currentTenant.id));
      }
    }
    await enqueueSyncItem(item, { simulateOffline });
    await refreshSyncQueue(currentTenant.id);
  };

  const handleClearSyncedItems = async () => {
    await clearSyncedHistory(currentTenant.id);
    await refreshSyncQueue(currentTenant.id);
  };

  const handleSaveCustomer = (customer: Customer) => {
    saveCustomer(customer);
    setCustomers(getCustomers(currentTenant.id));
  };

  const handleSaveEmployee = (employee: Employee) => {
    saveEmployee(employee);
    setEmployees(getEmployees(currentTenant.id));
    if (authUser && authUser.id === employee.id) {
      setAuthUser({
        ...authUser,
        name: employee.name,
        role: employee.position,
        permissions: resolveEmployeeDuties(employee),
        customDuties: employee.customDuties || [],
      });
    }
  };

  const handleDeleteEmployee = (employeeId: string) => {
    deleteEmployee(employeeId);
    setEmployees(getEmployees(currentTenant.id));
  };

  const handleSaveBranch = (branch: Branch) => {
    saveBranch(branch);
    setBranches(getBranches(currentTenant.id));
  };

  const handleDeleteBranch = (branchId: string) => {
    deleteBranch(branchId);
    setBranches(getBranches(currentTenant.id));
  };

  const handleSaveExpense = (expense: Expense) => {
    saveExpense(expense);
    setExpenses(getExpenses(currentTenant.id));
  };

  const handleUpdateTenant = (updated: Tenant) => {
    saveTenant(updated);
    setCurrentTenantState(updated);
    setTenants(getTenants());
  };

  const handleSaveDiscountRequest = (request: DiscountRequest) => {
    saveDiscountRequest(request);
    setDiscountRequests(getDiscountRequests(currentTenant.id));
  };

  const handleSavePromoCode = (promo: PromoCode) => {
    savePromoCode(promo);
    setPromoCodes(getPromoCodes(currentTenant.id));
  };

  const handleSaveDiscountPolicy = (policy: DiscountPolicy) => {
    saveDiscountPolicy(policy);
    setDiscountPolicy(getDiscountPolicy(currentTenant.id));
  };

  const handleTabNavigate = useCallback((nextTab: string) => {
    let resolvedTab = nextTab;
    if (
      authUser &&
      authUser.accountType === 'staff' &&
      Array.isArray(authUser.permissions) &&
      authUser.permissions.length > 0 &&
      !authUser.permissions.includes(nextTab)
    ) {
      resolvedTab = resolveLandingTabForRole(
        authUser.canonicalRole || authUser.role,
        authUser.permissions
      );
    }
    setActiveTab(resolvedTab);
    if (typeof window !== 'undefined' && isAuthenticated) {
      const targetPath = `/${resolvedTab}`;
      if (window.location.pathname !== targetPath) {
        window.history.replaceState(null, '', targetPath);
      }
    }
  }, [isAuthenticated, authUser]);

  if (isAuthChecking) {
    return (
      <div className="min-h-screen bg-[#f3f2ee] dark:bg-[#090d11] flex flex-col items-center justify-center p-6 text-slate-700 dark:text-slate-200">
        <div className="w-12 h-12 rounded-2xl bg-[#0d6b43] flex items-center justify-center text-white font-bold text-xl shadow-lg shadow-[#0d6b43]/30 mb-4">
          M
        </div>
        <div className="text-sm font-bold tracking-tight">milecarepos</div>
        <div className="text-xs text-slate-500 mt-1">Verifying your session...</div>
      </div>
    );
  }

  if (!isAuthenticated || !authUser) {
    return (
      <AuthModal
        language={language}
        initialNotice={authNotice}
        onLanguageToggle={handleLanguageToggle}
        onSuccessAuth={(user) => {
          setAuthUser(user);
          setIsAuthenticated(true);
          setAuthNotice(null);
          if (user.businessId) {
            setCurrentTenant(user.businessId);
            refreshWorkspace();
          }
          const defaultTab =
            user.defaultRoute ||
            resolveLandingTabForRole(user.canonicalRole || user.role, user.permissions);
          setActiveTab(defaultTab);
          if (typeof window !== 'undefined') {
            window.history.replaceState(null, '', `/${defaultTab}`);
          }
          if (isSupabaseConfigured()) {
            pullWorkspaceFromSupabase()
              .then((res) => {
                if (res.ok && res.counts.tenants > 0) {
                  refreshWorkspace();
                }
              })
              .catch(() => undefined);
          }
        }}
      />
    );
  }

  const activeAccentHex = DASHBOARD_THEMES[themeColor].accentHex;
  const pendingDiscountsCount = discountRequests.filter((r) => r.status === 'pending').length;
  const syncStats = computeSyncStats(syncItems);
  const pendingSyncCount = syncStats.pendingCount + syncStats.failedCount;
  const isOfflineMode = !isBrowserOnline || simulateOffline;

  const handleLogout = async () => {
    try {
      await signOutSupabaseAuth();
    } finally {
      setIsAuthenticated(false);
      setAuthUser(null);
      setAuthNotice(null);
      setActiveTab('dashboard');
      if (typeof window !== 'undefined') {
        window.history.replaceState(null, '', '/login');
      }
    }
  };

  return (
    <div className="min-h-screen bg-[#f3f2ee] dark:bg-[#090d11] text-slate-900 dark:text-slate-100 font-sans selection:bg-[#095B3B] selection:text-white">
      
      {/* Top Navbar */}
      <Navbar
        currentTenant={currentTenant}
        branches={branches}
        currentBranchId={currentBranchId}
        onBranchChange={setCurrentBranchId}
        language={language}
        products={products}
        orders={orders}
        accentHex={activeAccentHex}
        onLanguageToggle={handleLanguageToggle}
        onOpenMobileSidebar={() => setIsMobileSidebarOpen(true)}
        onNavigateTab={handleTabNavigate}
        onExit={handleLogout}
      />

      {/* Live Offline Mode Status Strip */}
      {isOfflineMode && (
        <div className="bg-amber-50 dark:bg-amber-950/70 border-b border-amber-200 dark:border-amber-800/80 px-4 py-2 text-xs font-semibold text-amber-900 dark:text-amber-200">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <WifiOff className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>
                {simulateOffline ? 'Simulated Offline Mode active' : 'Browser offline'} — sales and inventory edits are queued in IndexedDB ({pendingSyncCount} pending).
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleTabNavigate('sync')}
                className="underline font-bold cursor-pointer"
              >
                View Sync Queue
              </button>
              {simulateOffline && isBrowserOnline && (
                <button
                  type="button"
                  onClick={() => setSimulateOffline(false)}
                  className="px-2.5 py-1 rounded-full bg-amber-600 text-white text-[11px] font-bold hover:bg-amber-700 transition cursor-pointer"
                >
                  Restore Online
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="flex">
        {/* Sidebar / Drawer */}
        <Sidebar
          activeTab={activeTab}
          onTabChange={handleTabNavigate}
          language={language}
          currentTenant={currentTenant}
          branches={branches}
          currentBranchId={currentBranchId}
          onBranchChange={setCurrentBranchId}
          userName={authUser.name}
          userRole={authUser.role}
          userAccountType={authUser.accountType}
          userPermissions={authUser.permissions}
          userCustomDuties={authUser.customDuties}
          accentHex={activeAccentHex}
          pendingDiscountsCount={pendingDiscountsCount}
          pendingSyncCount={pendingSyncCount}
          staffCount={employees.length}
          onExit={handleLogout}
          isOpenMobile={isMobileSidebarOpen}
          onCloseMobile={() => setIsMobileSidebarOpen(false)}
        />

        {/* Main Content Area */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto overflow-y-auto pb-24 lg:pb-8">
          {activeTab === 'dashboard' && (
            <DashboardModule
              tenant={currentTenant}
              products={products}
              orders={orders}
              expenses={expenses}
              branches={branches}
              language={language}
              themeColor={themeColor}
              onThemeColorChange={setThemeColor}
              onNavigateTab={handleTabNavigate}
              userName={authUser.name}
              onOpenMobileSidebar={() => setIsMobileSidebarOpen(true)}
              onOpenQuickSale={() => setIsQuickSaleOpen(true)}
              onSaveProduct={handleSaveProduct}
            />
          )}

          {activeTab === 'pos' && (
            <PosModule
              tenant={currentTenant}
              products={products}
              customers={customers}
              promoCodes={promoCodes}
              currentBranchId={currentBranchId === 'all' ? (branches[0]?.id || 'b-1') : currentBranchId}
              language={language}
              onSaveOrder={handleSaveOrder}
              onPromoRedeemed={(promo) =>
                handleSavePromoCode({ ...promo, usageCount: promo.usageCount + 1 })
              }
              onPrintReceipt={(o) => setReceiptOrder(o)}
            />
          )}

          {activeTab === 'inventory' && (
            <InventoryModule
              tenant={currentTenant}
              branches={branches}
              products={products}
              orders={orders}
              stockHistory={stockHistory}
              currentBranchId={currentBranchId}
              language={language}
              onSaveProduct={handleSaveProduct}
              onBulkSaveProducts={handleBulkSaveProducts}
              onDeleteProduct={handleDeleteProduct}
            />
          )}

          {activeTab === 'branches' && (
            <BranchesModule
              tenant={currentTenant}
              branches={branches}
              language={language}
              onSaveBranch={handleSaveBranch}
              onDeleteBranch={handleDeleteBranch}
            />
          )}

          {activeTab === 'staff' && (
            <StaffManagementModule
              tenant={currentTenant}
              branches={branches}
              employees={employees}
              language={language}
              currentUserId={authUser.id}
              currentUserName={authUser.name}
              currentUserRole={authUser.role}
              currentUserAccountType={authUser.accountType}
              accentHex={activeAccentHex}
              onSaveEmployee={handleSaveEmployee}
              onDeleteEmployee={handleDeleteEmployee}
              onRequireReauth={handleLogout}
            />
          )}

          {activeTab === 'audit' && (
            <AuditLogsModule
              tenant={currentTenant}
              language={language}
            />
          )}

          {activeTab === 'credit' && (
            <CreditDeniModule
              tenant={currentTenant}
              customers={customers}
              language={language}
            />
          )}

          {activeTab === 'projects' && (
            <ProjectsBillingModule
              tenant={currentTenant}
              language={language}
            />
          )}

          {activeTab === 'distribution' && (
            <DistributionModule
              tenant={currentTenant}
              language={language}
              products={products}
              onSaveProduct={handleSaveProduct}
            />
          )}

          {activeTab === 'aiDocs' && (
            <AiDocsGroundingModule
              tenant={currentTenant}
              language={language}
            />
          )}

          {activeTab === 'sync' && (
            <OfflineSyncModule
              tenant={currentTenant}
              products={products}
              syncItems={syncItems}
              isBrowserOnline={isBrowserOnline}
              simulateOffline={simulateOffline}
              isSyncing={isSyncingQueue}
              swDiagnostics={swDiagnostics}
              accentHex={activeAccentHex}
              language={language}
              onSyncNow={() => runSyncNow(simulateOffline)}
              onToggleSimulateOffline={(next) => setSimulateOffline(next)}
              onEnqueueCustomItem={handleEnqueueCustomSyncItem}
              onClearSynced={handleClearSyncedItems}
              onNavigateTab={handleTabNavigate}
            />
          )}

          {activeTab === 'crm' && (
            <CrmModule
              tenant={currentTenant}
              customers={branchCustomers}
              currentBranchId={currentBranchId}
              language={language}
              onSaveCustomer={handleSaveCustomer}
            />
          )}

          {activeTab === 'hr' && (
            <HrModule
              tenant={currentTenant}
              employees={employees}
              currentBranchId={currentBranchId === 'all' ? (branches[0]?.id || 'b-1') : currentBranchId}
              language={language}
              onSaveEmployee={handleSaveEmployee}
            />
          )}

          {(activeTab === 'finance' || activeTab === 'reports') && (
            <FinanceModule
              tenant={currentTenant}
              expenses={expenses}
              orders={orders}
              currentBranchId={currentBranchId === 'all' ? (branches[0]?.id || 'b-1') : currentBranchId}
              language={language}
              onSaveExpense={handleSaveExpense}
            />
          )}

          {activeTab === 'discounts' && (
            <DiscountApprovalsModule
              tenant={currentTenant}
              branches={branches}
              customers={customers}
              products={products}
              discountRequests={discountRequests}
              promoCodes={promoCodes}
              discountPolicy={discountPolicy}
              currentBranchId={currentBranchId}
              reviewerName={authUser.name}
              accentHex={activeAccentHex}
              language={language}
              onSaveRequest={handleSaveDiscountRequest}
              onSavePromoCode={handleSavePromoCode}
              onSavePolicy={handleSaveDiscountPolicy}
            />
          )}

          {activeTab === 'aiAdvisor' && (
            <AiAdvisorModule
              tenant={currentTenant}
              products={products}
              orders={orders}
              expenses={expenses}
              language={language}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsModule
              tenant={currentTenant}
              branches={branches}
              users={users}
              language={language}
              onUpdateTenant={handleUpdateTenant}
              onWorkspaceSynced={refreshWorkspace}
            />
          )}
        </main>
      </div>

      {/* Quick Sale Camera Scanner Modal */}
      {isQuickSaleOpen && (
        <QuickSaleScannerModal
          tenant={currentTenant}
          products={products}
          customers={customers}
          currentBranchId={currentBranchId === 'all' ? (branches[0]?.id || 'b-1') : currentBranchId}
          language={language}
          onClose={() => setIsQuickSaleOpen(false)}
          onSaveOrder={handleSaveOrder}
          onPrintReceipt={(o) => setReceiptOrder(o)}
        />
      )}

      {/* Onboarding Modal */}
      {isOnboardingOpen && (
        <OnboardingModal
          language={language}
          onClose={() => setIsOnboardingOpen(false)}
          onTenantCreated={handleTenantCreated}
        />
      )}

      {/* Receipt Modal */}
      {receiptOrder && (
        <ReceiptModal
          tenant={currentTenant}
          order={receiptOrder}
          language={language}
          onClose={() => setReceiptOrder(null)}
        />
      )}

      {/* Mobile Bottom Thumb Navigation */}
      <MobileBottomNav
        activeTab={activeTab}
        language={language}
        accentHex={activeAccentHex}
        onNavigateTab={handleTabNavigate}
        onOpenMobileSidebar={() => setIsMobileSidebarOpen(true)}
      />

    </div>
  );
}

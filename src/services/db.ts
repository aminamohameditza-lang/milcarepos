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
  StockHistoryEntry,
} from '../types';
import { ensureProductIdentifiers } from '../utils/productIdentifiers';
import { deletePhotosForProduct, getProductPhotoBlob } from './productMediaDb';
import {
  syncTenantToSupabase,
  syncBranchToSupabase,
  syncProductToSupabase,
  deleteProductInSupabase,
  syncOrderToSupabase,
  syncCustomerToSupabase,
  syncEmployeeToSupabase,
  deleteEmployeeInSupabase,
  syncExpenseToSupabase,
  syncDiscountRequestToSupabase,
  syncPromoCodeToSupabase,
  syncDiscountPolicyToSupabase,
} from './supabaseSync';
import { deleteBranchInSupabase, deleteExpenseInSupabase } from './supabaseSync';

const STORAGE_KEYS = {
  TENANTS: 'bizvanguard_tenants',
  CURRENT_TENANT: 'bizvanguard_current_tenant',
  BRANCHES: 'bizvanguard_branches',
  USERS: 'bizvanguard_users',
  PRODUCTS: 'bizvanguard_products',
  ORDERS: 'bizvanguard_orders',
  CUSTOMERS: 'bizvanguard_customers',
  EMPLOYEES: 'bizvanguard_employees',
  EXPENSES: 'bizvanguard_expenses',
  DISCOUNT_REQUESTS: 'bizvanguard_discount_requests',
  PROMO_CODES: 'bizvanguard_promo_codes',
  DISCOUNT_POLICIES: 'bizvanguard_discount_policies',
  STOCK_HISTORY: 'bizvanguard_stock_history',
};

// Seed default data if none exists
export function seedInitialData() {
  if (!localStorage.getItem(STORAGE_KEYS.TENANTS)) {
    const defaultTenants: Tenant[] = [
      {
        id: 't-1',
        name: 'milecarepos',
        slug: 'milecarepos',
        businessType: 'retail',
        currency: 'TZS',
        taxRate: 18,
        language: 'sw',
        phone: '+255 712 345 678',
        email: 'info@milecarepos.co.tz',
        address: 'Samora Avenue, Dar es Salaam',
        subscriptionPlan: 'professional',
        createdAt: new Date().toISOString(),
      },
      {
        id: 't-2',
        name: 'Kilimanjaro Coffee & Bistro',
        slug: 'kilimanjaro-coffee',
        businessType: 'restaurant',
        currency: 'USD',
        taxRate: 16,
        language: 'en',
        phone: '+254 700 123 456',
        email: 'hello@kilimanjarocoffee.com',
        address: 'Kimathi Street, Nairobi',
        subscriptionPlan: 'enterprise',
        createdAt: new Date().toISOString(),
      }
    ];
    localStorage.setItem(STORAGE_KEYS.TENANTS, JSON.stringify(defaultTenants));
    localStorage.setItem(STORAGE_KEYS.CURRENT_TENANT, JSON.stringify(defaultTenants[0]));

    const defaultBranches: Branch[] = [
      { id: 'b-1', tenantId: 't-1', name: 'Kariakoo Main Branch', location: 'Kariakoo, Dar es Salaam', managerName: 'Juma Ally', phone: '+255 713 111 222', isHeadquarters: true },
      { id: 'b-2', tenantId: 't-1', name: 'Mbezi Beach Branch', location: 'Mbezi, Dar es Salaam', managerName: 'Aisha Rashid', phone: '+255 714 333 444', isHeadquarters: false },
      { id: 'b-3', tenantId: 't-2', name: 'Nairobi CBD Branch', location: 'CBD, Nairobi', managerName: 'Brian Kiprop', phone: '+254 722 555 666', isHeadquarters: true }
    ];
    localStorage.setItem(STORAGE_KEYS.BRANCHES, JSON.stringify(defaultBranches));

    const defaultUsers: UserProfile[] = [
      { id: 'u-1', tenantId: 't-1', name: 'Baraka Juma (Owner)', email: 'baraka@dukakuu.co.tz', role: 'owner', branchId: 'b-1' },
      { id: 'u-2', tenantId: 't-1', name: 'Neema Kassim (Cashier)', email: 'neema@dukakuu.co.tz', role: 'cashier', branchId: 'b-1' },
      { id: 'u-3', tenantId: 't-2', name: 'Grace Wanjiku (Admin)', email: 'grace@kilimanjarocoffee.com', role: 'admin', branchId: 'b-3' }
    ];
    localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(defaultUsers));

    const rawDefaultProducts: Product[] = [
      { id: 'p-1', tenantId: 't-1', branchId: 'b-1', name: 'Mchele wa Mbeya (5kg)', sku: 'MC-001', category: 'Food & Groceries', description: 'Grade A Mbeya aromatic long-grain rice.', supplier: 'Kilimanjaro Agro Millers Ltd', price: 15000, costPrice: 12000, stock: 45, minStockAlert: 10, unit: 'Bag', barcode: '6201002938105', barcodeFormat: 'EAN13' },
      { id: 'p-2', tenantId: 't-1', branchId: 'b-1', name: 'Sukari ya Kwanza (1kg)', sku: 'SU-002', category: 'Food & Groceries', description: 'Refined white cane sugar pack.', supplier: 'Kilimanjaro Agro Millers Ltd', price: 3200, costPrice: 2800, stock: 8, minStockAlert: 15, unit: 'Kg', barcode: '6201002938204', barcodeFormat: 'EAN13' },
      { id: 'p-3', tenantId: 't-1', branchId: 'b-1', name: 'Mafuta ya Kupikia (Lita 3)', sku: 'MF-003', category: 'Beverages & Drinks', description: 'Pure cholesterol-free sunflower cooking oil.', supplier: 'Coastal Beverage Bottlers', price: 18500, costPrice: 15000, stock: 30, minStockAlert: 5, unit: 'Bottle', barcode: '6201002938303', barcodeFormat: 'EAN13' },
      { id: 'p-4', tenantId: 't-1', branchId: 'b-2', name: 'Unga wa Ngano (2kg)', sku: 'UG-004', category: 'Food & Groceries', description: 'Fortified home baking wheat flour.', supplier: 'Kilimanjaro Agro Millers Ltd', price: 4500, costPrice: 3800, stock: 25, minStockAlert: 8, unit: 'Pack', barcode: '6201002938402', barcodeFormat: 'EAN13' },
      { id: 'p-5', tenantId: 't-2', branchId: 'b-3', name: 'Kilimanjaro Arabica Coffee (250g)', sku: 'COF-001', category: 'Beverages & Drinks', description: 'Single-origin roasted Arabica coffee beans.', supplier: 'Coastal Beverage Bottlers', price: 12.50, costPrice: 8.00, stock: 60, minStockAlert: 15, unit: 'Pack', barcode: '7301002938102', barcodeFormat: 'EAN13' },
      { id: 'p-6', tenantId: 't-2', branchId: 'b-3', name: 'Artisan Croissant', sku: 'BAK-002', category: 'Food & Groceries', description: 'Fresh butter laminated pastry baked daily.', supplier: 'In-House Bakery', price: 3.50, costPrice: 1.50, stock: 12, minStockAlert: 5, unit: 'Piece', barcode: '7301002938201', barcodeFormat: 'EAN13' }
    ];
    const { products: defaultProducts } = ensureProductIdentifiers(rawDefaultProducts);
    localStorage.setItem(STORAGE_KEYS.PRODUCTS, JSON.stringify(defaultProducts));

    const defaultCustomers: Customer[] = [
      { id: 'c-1', tenantId: 't-1', branchId: 'b-1', name: 'Zainab Mohamed', phone: '+255 784 999 888', email: 'zainab@gmail.com', category: 'retail', loyaltyPoints: 140, outstandingBalance: 0, createdAt: new Date().toISOString() },
      { id: 'c-2', tenantId: 't-1', branchId: 'b-2', name: 'Hotel Sea Cliff Purchasing', phone: '+255 715 000 111', email: 'procurement@seacliff.co.tz', category: 'wholesale', loyaltyPoints: 1200, outstandingBalance: 150000, createdAt: new Date().toISOString() },
      { id: 'c-3', tenantId: 't-2', branchId: 'b-3', name: 'David Miller', phone: '+254 733 444 555', email: 'david.m@outlook.com', category: 'retail', loyaltyPoints: 85, outstandingBalance: 0, createdAt: new Date().toISOString() }
    ];
    localStorage.setItem(STORAGE_KEYS.CUSTOMERS, JSON.stringify(defaultCustomers));

    const defaultEmployees: Employee[] = [
      {
        id: 'e-1',
        tenantId: 't-1',
        branchId: 'b-1',
        name: 'Juma Ally',
        email: 'juma@milecarepos.co.tz',
        phone: '+255 713 111 222',
        position: 'Branch Manager',
        salary: 850000,
        status: 'active',
        joinedDate: '2024-01-15',
        duties: ['dashboard', 'pos', 'inventory', 'crm', 'reports', 'discounts', 'distribution', 'branches', 'sync'],
        customDuties: ['Daily Branch Opening Sign-Off'],
      },
      {
        id: 'e-2',
        tenantId: 't-1',
        branchId: 'b-1',
        name: 'Neema Kassim',
        email: 'neema@milecarepos.co.tz',
        phone: '+255 714 222 333',
        position: 'Cashier',
        salary: 450000,
        status: 'active',
        joinedDate: '2024-03-10',
        duties: ['dashboard', 'pos', 'sync'],
        customDuties: ['Opening & Closing Register Count'],
      },
      {
        id: 'e-4',
        tenantId: 't-1',
        branchId: 'b-1',
        name: 'Hassan Omary',
        email: 'keeper@milecarepos.co.tz',
        phone: '+255 715 333 444',
        position: 'Store Keeper',
        salary: 520000,
        status: 'active',
        joinedDate: '2024-04-05',
        duties: ['dashboard', 'inventory', 'sync'],
        customDuties: ['Daily Expiry & Shelf Audit'],
      },
      {
        id: 'e-3',
        tenantId: 't-2',
        branchId: 'b-3',
        name: 'Brian Kiprop',
        email: 'brian@kilimanjarocoffee.com',
        phone: '+254 722 555 666',
        position: 'Head Barista',
        salary: 45000,
        status: 'active',
        joinedDate: '2024-02-01',
        duties: ['dashboard', 'pos', 'inventory', 'sync'],
      },
    ];
    localStorage.setItem(STORAGE_KEYS.EMPLOYEES, JSON.stringify(defaultEmployees));

    const defaultExpenses: Expense[] = [
      { id: 'ex-1', tenantId: 't-1', branchId: 'b-1', category: 'Kodi ya Duka', description: 'Monthly Shop Rent', amount: 350000, date: '2026-12-01', paidBy: 'Baraka Juma' },
      { id: 'ex-2', tenantId: 't-1', branchId: 'b-1', category: 'Umeme (TANESCO)', description: 'Electricity Token', amount: 50000, date: '2026-12-03', paidBy: 'Juma Ally' },
      { id: 'ex-3', tenantId: 't-2', branchId: 'b-3', category: 'Utilities', description: 'Water & Electricity', amount: 200, date: '2026-12-02', paidBy: 'Grace Wanjiku' }
    ];
    localStorage.setItem(STORAGE_KEYS.EXPENSES, JSON.stringify(defaultExpenses));

    const defaultOrders: Order[] = [
      {
        id: 'ord-101',
        tenantId: 't-1',
        branchId: 'b-1',
        customerId: 'c-1',
        customerName: 'Zainab Mohamed',
        items: [
          { productId: 'p-1', productName: 'Mchele wa Mbeya (5kg)', quantity: 2, unitPrice: 15000, total: 30000 },
          { productId: 'p-2', productName: 'Sukari ya Kwanza (1kg)', quantity: 3, unitPrice: 3200, total: 9600 }
        ],
        subtotal: 39600,
        tax: 7128,
        discount: 0,
        total: 46728,
        paymentMethod: 'mobile_money',
        paymentStatus: 'paid',
        cashierName: 'Neema Kassim',
        createdAt: new Date().toISOString()
      }
    ];
    localStorage.setItem(STORAGE_KEYS.ORDERS, JSON.stringify(defaultOrders));
  }
}

// Data Getters and Setters
export function getTenants(): Tenant[] {
  seedInitialData();
  return JSON.parse(localStorage.getItem(STORAGE_KEYS.TENANTS) || '[]');
}

export function getCurrentTenant(): Tenant {
  seedInitialData();
  const current = localStorage.getItem(STORAGE_KEYS.CURRENT_TENANT);
  if (current) {
    return JSON.parse(current);
  }
  const tenants = getTenants();
  return tenants[0];
}

export function setCurrentTenant(tenantId: string) {
  const tenants = getTenants();
  const found = tenants.find(t => t.id === tenantId);
  if (found) {
    localStorage.setItem(STORAGE_KEYS.CURRENT_TENANT, JSON.stringify(found));
  }
}

export function saveTenant(tenant: Tenant) {
  const tenants = getTenants();
  const index = tenants.findIndex(t => t.id === tenant.id);
  if (index >= 0) {
    tenants[index] = tenant;
  } else {
    tenants.push(tenant);
  }
  localStorage.setItem(STORAGE_KEYS.TENANTS, JSON.stringify(tenants));
  localStorage.setItem(STORAGE_KEYS.CURRENT_TENANT, JSON.stringify(tenant));
  syncTenantToSupabase(tenant).catch(() => undefined);
}

export function getBranches(tenantId: string): Branch[] {
  seedInitialData();
  const all: Branch[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.BRANCHES) || '[]');
  return all.filter(b => b.tenantId === tenantId);
}

export function saveBranch(branch: Branch) {
  let all: Branch[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.BRANCHES) || '[]');
  if (branch.isHeadquarters) {
    all = all.map((b) => (b.tenantId === branch.tenantId ? { ...b, isHeadquarters: b.id === branch.id } : b));
  }
  const idx = all.findIndex(b => b.id === branch.id);
  if (idx >= 0) {
    all[idx] = branch;
  } else {
    all.push(branch);
  }
  localStorage.setItem(STORAGE_KEYS.BRANCHES, JSON.stringify(all));
  syncBranchToSupabase(branch).catch(() => undefined);
}

export function deleteBranch(branchId: string) {
  const all: Branch[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.BRANCHES) || '[]');
  const next = all.filter(b => b.id !== branchId);
  localStorage.setItem(STORAGE_KEYS.BRANCHES, JSON.stringify(next));
}

export function getUsers(tenantId: string): UserProfile[] {
  seedInitialData();
  const all: UserProfile[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.USERS) || '[]');
  return all.filter(u => u.tenantId === tenantId);
}

export function getProducts(tenantId: string): Product[] {
  seedInitialData();
  const rawAll: Product[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.PRODUCTS) || '[]');
  const { products: normalizedAll, changed } = ensureProductIdentifiers(rawAll);
  if (changed) {
    localStorage.setItem(STORAGE_KEYS.PRODUCTS, JSON.stringify(normalizedAll));
  }
  return normalizedAll.filter(p => p.tenantId === tenantId);
}

export function getStockHistory(tenantId: string): StockHistoryEntry[] {
  const all: StockHistoryEntry[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.STOCK_HISTORY) || '[]');
  return all.filter((entry) => entry.tenantId === tenantId);
}

function appendStockHistoryEntries(entries: StockHistoryEntry[]) {
  if (entries.length === 0) return;
  const all: StockHistoryEntry[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.STOCK_HISTORY) || '[]');
  const next = [...all, ...entries].slice(-2000);
  localStorage.setItem(STORAGE_KEYS.STOCK_HISTORY, JSON.stringify(next));
}

export function saveProduct(product: Product) {
  const all: Product[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.PRODUCTS) || '[]');
  const idx = all.findIndex(p => p.id === product.id);
  const existing = idx >= 0 ? all[idx] : undefined;
  const { products: normalizedSingle } = ensureProductIdentifiers([product]);
  const readyProduct = normalizedSingle[0];
  if (idx >= 0) {
    all[idx] = readyProduct;
  } else {
    all.push(readyProduct);
  }
  localStorage.setItem(STORAGE_KEYS.PRODUCTS, JSON.stringify(all));

  if (!existing || existing.stock !== readyProduct.stock) {
    const prevStock = existing ? existing.stock : readyProduct.stock;
    appendStockHistoryEntries([
      {
        id: `sh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        tenantId: readyProduct.tenantId,
        branchId: readyProduct.branchId,
        productId: readyProduct.id,
        previousStock: prevStock,
        newStock: readyProduct.stock,
        delta: readyProduct.stock - prevStock,
        reason: !existing ? 'initial' : readyProduct.stock > prevStock ? 'restock' : 'manual_edit',
        createdAt: new Date().toISOString(),
      },
    ]);
  }

  syncProductToSupabase(readyProduct, getProductPhotoBlob).catch(() => undefined);
}

export function saveProductsBulk(productsToSave: Product[]) {
  if (productsToSave.length === 0) return;
  const all: Product[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.PRODUCTS) || '[]');
  const { products: normalizedBatch } = ensureProductIdentifiers(productsToSave);
  const historyEntries: StockHistoryEntry[] = [];
  const nowIso = new Date().toISOString();

  for (const item of normalizedBatch) {
    const idx = all.findIndex((p) => p.id === item.id);
    const existing = idx >= 0 ? all[idx] : undefined;
    if (idx >= 0) {
      all[idx] = item;
    } else {
      all.push(item);
    }

    if (!existing || existing.stock !== item.stock) {
      const prevStock = existing ? existing.stock : item.stock;
      historyEntries.push({
        id: `sh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        tenantId: item.tenantId,
        branchId: item.branchId,
        productId: item.id,
        previousStock: prevStock,
        newStock: item.stock,
        delta: item.stock - prevStock,
        reason: 'csv_import',
        createdAt: nowIso,
      });
    }
  }

  localStorage.setItem(STORAGE_KEYS.PRODUCTS, JSON.stringify(all));
  appendStockHistoryEntries(historyEntries);
  for (const item of normalizedBatch) {
    syncProductToSupabase(item, getProductPhotoBlob).catch(() => undefined);
  }
}

export function deleteProduct(productId: string) {
  const all: Product[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.PRODUCTS) || '[]');
  const target = all.find(p => p.id === productId);
  const storagePaths = (target?.photos || [])
    .map((ph) => ph.storagePath)
    .filter((p): p is string => Boolean(p));
  if (target?.photos && target.photos.length > 0) {
    deletePhotosForProduct(target.photos.map(ph => ph.id)).catch(() => undefined);
  }
  const remaining = all.filter(p => p.id !== productId);
  localStorage.setItem(STORAGE_KEYS.PRODUCTS, JSON.stringify(remaining));
  deleteProductInSupabase(productId, storagePaths).catch(() => undefined);
}

export function getOrders(tenantId: string): Order[] {
  seedInitialData();
  const all: Order[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.ORDERS) || '[]');
  return all.filter(o => o.tenantId === tenantId);
}

export function saveOrder(order: Order) {
  const all: Order[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.ORDERS) || '[]');
  all.unshift(order);
  localStorage.setItem(STORAGE_KEYS.ORDERS, JSON.stringify(all));

  // Deduct stock
  const products: Product[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.PRODUCTS) || '[]');
  const modifiedProducts: Product[] = [];
  const historyEntries: StockHistoryEntry[] = [];
  const nowIso = order.createdAt || new Date().toISOString();

  for (const item of order.items) {
    const prod = products.find((p: Product) => p.id === item.productId);
    if (prod) {
      const prevStock = prod.stock;
      prod.stock = Math.max(0, prod.stock - item.quantity);
      prod.updatedAt = nowIso;
      modifiedProducts.push(prod);
      historyEntries.push({
        id: `sh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        tenantId: prod.tenantId,
        branchId: prod.branchId,
        productId: prod.id,
        previousStock: prevStock,
        newStock: prod.stock,
        delta: prod.stock - prevStock,
        reason: 'sale',
        createdAt: nowIso,
      });
    }
  }
  localStorage.setItem(STORAGE_KEYS.PRODUCTS, JSON.stringify(products));
  appendStockHistoryEntries(historyEntries);
  syncOrderToSupabase(order).catch(() => undefined);
  for (const prod of modifiedProducts) {
    syncProductToSupabase(prod).catch(() => undefined);
  }
}

export function getCustomers(tenantId: string): Customer[] {
  seedInitialData();
  const all: Customer[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.CUSTOMERS) || '[]');
  return all.filter(c => c.tenantId === tenantId);
}

export function saveCustomer(customer: Customer) {
  const all: Customer[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.CUSTOMERS) || '[]');
  const idx = all.findIndex(c => c.id === customer.id);
  if (idx >= 0) {
    all[idx] = customer;
  } else {
    all.push(customer);
  }
  localStorage.setItem(STORAGE_KEYS.CUSTOMERS, JSON.stringify(all));
  syncCustomerToSupabase(customer).catch(() => undefined);
}

export function getEmployees(tenantId: string): Employee[] {
  seedInitialData();
  const all: Employee[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.EMPLOYEES) || '[]');
  return all.filter(e => e.tenantId === tenantId);
}

export function saveEmployee(employee: Employee) {
  const all: Employee[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.EMPLOYEES) || '[]');
  const idx = all.findIndex(e => e.id === employee.id);
  if (idx >= 0) {
    all[idx] = employee;
  } else {
    all.push(employee);
  }
  localStorage.setItem(STORAGE_KEYS.EMPLOYEES, JSON.stringify(all));
  syncEmployeeToSupabase(employee).catch(() => undefined);
}

export function deleteEmployee(employeeId: string) {
  const all: Employee[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.EMPLOYEES) || '[]');
  const remaining = all.filter(e => e.id !== employeeId);
  localStorage.setItem(STORAGE_KEYS.EMPLOYEES, JSON.stringify(remaining));
  deleteEmployeeInSupabase(employeeId).catch(() => undefined);
}

export function getExpenses(tenantId: string): Expense[] {
  seedInitialData();
  const all: Expense[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.EXPENSES) || '[]');
  return all.filter(ex => ex.tenantId === tenantId);
}

export function saveExpense(expense: Expense) {
  const all: Expense[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.EXPENSES) || '[]');
  const idx = all.findIndex(ex => ex.id === expense.id);
  if (idx >= 0) {
    all[idx] = expense;
  } else {
    all.push(expense);
  }
  localStorage.setItem(STORAGE_KEYS.EXPENSES, JSON.stringify(all));
  syncExpenseToSupabase(expense).catch(() => undefined);
}

export function deleteExpense(expenseId: string) {
  const all: Expense[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.EXPENSES) || '[]');
  const remaining = all.filter(ex => ex.id !== expenseId);
  localStorage.setItem(STORAGE_KEYS.EXPENSES, JSON.stringify(remaining));
  deleteExpenseInSupabase(expenseId).catch(() => undefined);
}

function ensureDiscountSeedData() {
  if (!localStorage.getItem(STORAGE_KEYS.DISCOUNT_REQUESTS)) {
    const defaultRequests: DiscountRequest[] = [
      {
        id: 'DA-204',
        tenantId: 't-1',
        branchId: 'b-1',
        customerName: 'Hotel Sea Cliff Purchasing',
        requestedBy: 'Neema Kassim (Cashier)',
        productOrScope: 'Mchele wa Mbeya (10 Bags) + Cooking Oil',
        originalAmount: 242500,
        costBasis: 195000,
        discountType: 'percentage',
        discountValue: 12,
        discountAmount: 29100,
        finalAmount: 213400,
        discountPercent: 12,
        reason: 'Repeat corporate hospitality bulk order',
        status: 'pending',
        createdAt: new Date(Date.now() - 1000 * 60 * 42).toISOString(),
      },
      {
        id: 'DA-203',
        tenantId: 't-1',
        branchId: 'b-2',
        customerName: 'Zainab Mohamed',
        requestedBy: 'Juma Ally (Branch Manager)',
        productOrScope: 'Sukari ya Kwanza (1kg) x 15',
        originalAmount: 48000,
        costBasis: 42000,
        discountType: 'fixed',
        discountValue: 7500,
        discountAmount: 7500,
        finalAmount: 40500,
        discountPercent: 15.6,
        reason: 'Slightly torn outer carton — clearance price',
        status: 'pending',
        createdAt: new Date(Date.now() - 1000 * 60 * 140).toISOString(),
      },
      {
        id: 'DA-202',
        tenantId: 't-1',
        branchId: 'b-1',
        customerName: 'Kariakoo Catering Co.',
        requestedBy: 'Neema Kassim (Cashier)',
        productOrScope: 'Full POS Cart Checkout',
        originalAmount: 185000,
        costBasis: 148000,
        discountType: 'percentage',
        discountValue: 8,
        discountAmount: 14800,
        finalAmount: 170200,
        discountPercent: 8,
        reason: 'Matched wholesale loyalty rate',
        status: 'approved',
        reviewedBy: 'AMINA MOHAMEDI',
        reviewNote: 'Approved for loyal wholesale buyer',
        reviewedAt: new Date(Date.now() - 1000 * 60 * 60 * 18).toISOString(),
        createdAt: new Date(Date.now() - 1000 * 60 * 60 * 19).toISOString(),
      },
    ];
    localStorage.setItem(STORAGE_KEYS.DISCOUNT_REQUESTS, JSON.stringify(defaultRequests));
  }

  if (!localStorage.getItem(STORAGE_KEYS.PROMO_CODES)) {
    const defaultPromos: PromoCode[] = [
      {
        id: 'PR-101',
        tenantId: 't-1',
        code: 'MILE10',
        description: '10% off orders above TSh 30,000',
        discountType: 'percentage',
        discountValue: 10,
        minSpend: 30000,
        usageCount: 14,
        maxUses: 100,
        expiresAt: '2026-12-31',
        isActive: true,
      },
      {
        id: 'PR-102',
        tenantId: 't-1',
        code: 'VIP15',
        description: '15% VIP corporate & wholesale reward',
        discountType: 'percentage',
        discountValue: 15,
        minSpend: 100000,
        usageCount: 6,
        maxUses: 50,
        expiresAt: '2026-12-31',
        isActive: true,
      },
      {
        id: 'PR-103',
        tenantId: 't-1',
        code: 'WELCOME5K',
        description: 'TSh 5,000 instant voucher for new buyers',
        discountType: 'fixed',
        discountValue: 5000,
        minSpend: 25000,
        usageCount: 22,
        maxUses: 60,
        expiresAt: '2026-12-31',
        isActive: false,
      },
    ];
    localStorage.setItem(STORAGE_KEYS.PROMO_CODES, JSON.stringify(defaultPromos));
  }

  if (!localStorage.getItem(STORAGE_KEYS.DISCOUNT_POLICIES)) {
    const defaultPolicies: DiscountPolicy[] = [
      {
        tenantId: 't-1',
        cashierAutoMaxPercent: 5,
        managerMaxPercent: 15,
        minMarginPercent: 10,
        requireReasonAbovePercent: 5,
      },
      {
        tenantId: 't-2',
        cashierAutoMaxPercent: 5,
        managerMaxPercent: 15,
        minMarginPercent: 12,
        requireReasonAbovePercent: 5,
      },
    ];
    localStorage.setItem(STORAGE_KEYS.DISCOUNT_POLICIES, JSON.stringify(defaultPolicies));
  }
}

export function getDiscountRequests(tenantId: string): DiscountRequest[] {
  ensureDiscountSeedData();
  const all: DiscountRequest[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.DISCOUNT_REQUESTS) || '[]');
  return all.filter((r) => r.tenantId === tenantId);
}

export function saveDiscountRequest(request: DiscountRequest) {
  ensureDiscountSeedData();
  const all: DiscountRequest[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.DISCOUNT_REQUESTS) || '[]');
  const idx = all.findIndex((r) => r.id === request.id);
  if (idx >= 0) {
    all[idx] = request;
  } else {
    all.unshift(request);
  }
  localStorage.setItem(STORAGE_KEYS.DISCOUNT_REQUESTS, JSON.stringify(all));
  syncDiscountRequestToSupabase(request).catch(() => undefined);
}

export function getPromoCodes(tenantId: string): PromoCode[] {
  ensureDiscountSeedData();
  const all: PromoCode[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.PROMO_CODES) || '[]');
  return all.filter((p) => p.tenantId === tenantId);
}

export function savePromoCode(promo: PromoCode) {
  ensureDiscountSeedData();
  const all: PromoCode[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.PROMO_CODES) || '[]');
  const idx = all.findIndex((p) => p.id === promo.id);
  if (idx >= 0) {
    all[idx] = promo;
  } else {
    all.unshift(promo);
  }
  localStorage.setItem(STORAGE_KEYS.PROMO_CODES, JSON.stringify(all));
  syncPromoCodeToSupabase(promo).catch(() => undefined);
}

export function getDiscountPolicy(tenantId: string): DiscountPolicy {
  ensureDiscountSeedData();
  const all: DiscountPolicy[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.DISCOUNT_POLICIES) || '[]');
  return (
    all.find((p) => p.tenantId === tenantId) || {
      tenantId,
      cashierAutoMaxPercent: 5,
      managerMaxPercent: 15,
      minMarginPercent: 10,
      requireReasonAbovePercent: 5,
    }
  );
}

export function saveDiscountPolicy(policy: DiscountPolicy) {
  ensureDiscountSeedData();
  const all: DiscountPolicy[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.DISCOUNT_POLICIES) || '[]');
  const idx = all.findIndex((p) => p.tenantId === policy.tenantId);
  if (idx >= 0) {
    all[idx] = policy;
  } else {
    all.push(policy);
  }
  localStorage.setItem(STORAGE_KEYS.DISCOUNT_POLICIES, JSON.stringify(all));
  syncDiscountPolicyToSupabase(policy).catch(() => undefined);
}


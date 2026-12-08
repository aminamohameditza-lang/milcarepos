import {
  Tenant,
  Branch,
  Product,
  Order,
  Customer,
  Employee,
  Expense,
  DiscountRequest,
  PromoCode,
  DiscountPolicy,
  ProductPhotoRef,
} from '../types';
import { getSupabaseClient } from './supabaseClient';
import {
  PRODUCT_PHOTOS_BUCKET,
  buildProductPhotoStoragePath,
  mapTenantToRow,
  mapRowToTenant,
  mapBranchToRow,
  mapRowToBranch,
  mapProductToRow,
  mapRowToProduct,
  mapOrderToRow,
  mapRowToOrder,
  mapCustomerToRow,
  mapRowToCustomer,
  mapEmployeeToRow,
  mapRowToEmployee,
  mapExpenseToRow,
  mapRowToExpense,
  mapDiscountRequestToRow,
  mapRowToDiscountRequest,
  mapPromoCodeToRow,
  mapRowToPromoCode,
  mapDiscountPolicyToRow,
  mapRowToDiscountPolicy,
  TenantRow,
  BranchRow,
  ProductRow,
  OrderRow,
  CustomerRow,
  EmployeeRow,
  ExpenseRow,
  DiscountRequestRow,
  PromoCodeRow,
  DiscountPolicyRow,
} from '../utils/supabaseMapper';

const STORAGE_KEYS = {
  TENANTS: 'bizvanguard_tenants',
  CURRENT_TENANT: 'bizvanguard_current_tenant',
  BRANCHES: 'bizvanguard_branches',
  PRODUCTS: 'bizvanguard_products',
  ORDERS: 'bizvanguard_orders',
  CUSTOMERS: 'bizvanguard_customers',
  EMPLOYEES: 'bizvanguard_employees',
  EXPENSES: 'bizvanguard_expenses',
  DISCOUNT_REQUESTS: 'bizvanguard_discount_requests',
  PROMO_CODES: 'bizvanguard_promo_codes',
  DISCOUNT_POLICIES: 'bizvanguard_discount_policies',
};

async function getAuthenticatedUserId(): Promise<string | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  try {
    const { data } = await client.auth.getUser();
    return data?.user?.id ?? null;
  } catch {
    return null;
  }
}

export async function uploadPhotoBlobToSupabase(
  blob: Blob,
  tenantId: string,
  productId: string,
  photoId: string,
  mimeType: string
): Promise<{ storagePath: string; publicUrl: string } | null> {
  const client = getSupabaseClient();
  if (!client) return null;

  try {
    const { data: sessionData } = await client.auth.getSession();
    if (!sessionData?.session) return null;

    const storagePath = buildProductPhotoStoragePath(tenantId, productId, photoId, mimeType);
    const { error } = await client.storage
      .from(PRODUCT_PHOTOS_BUCKET)
      .upload(storagePath, blob, {
        contentType: mimeType,
        upsert: true,
      });

    if (error) {
      console.warn('Supabase photo upload warning:', error.message);
      return null;
    }

    const { data: urlData } = client.storage
      .from(PRODUCT_PHOTOS_BUCKET)
      .getPublicUrl(storagePath);

    return {
      storagePath,
      publicUrl: urlData.publicUrl,
    };
  } catch (err) {
    console.warn('Supabase storage upload skipped:', err);
    return null;
  }
}

export async function deletePhotoFromSupabase(storagePath?: string): Promise<void> {
  if (!storagePath) return;
  const client = getSupabaseClient();
  if (!client) return;
  try {
    await client.storage.from(PRODUCT_PHOTOS_BUCKET).remove([storagePath]);
  } catch {
    // Non-fatal cleanup
  }
}

export async function syncTenantToSupabase(tenant: Tenant): Promise<boolean> {
  const client = getSupabaseClient();
  if (!client) return false;
  try {
    const ownerUserId = await getAuthenticatedUserId();
    if (!ownerUserId) return false;
    const row = mapTenantToRow(tenant, ownerUserId);
    const { error } = await client.from('tenants').upsert(row, { onConflict: 'id' });
    return !error;
  } catch {
    return false;
  }
}

export async function syncBranchToSupabase(branch: Branch): Promise<boolean> {
  const client = getSupabaseClient();
  if (!client) return false;
  try {
    const ownerUserId = await getAuthenticatedUserId();
    if (!ownerUserId) return false;
    const { error } = await client.from('branches').upsert(mapBranchToRow(branch), { onConflict: 'id' });
    return !error;
  } catch {
    return false;
  }
}

export async function deleteBranchInSupabase(branchId: string): Promise<boolean> {
  const client = getSupabaseClient();
  if (!client) return false;
  try {
    const { error } = await client.from('branches').delete().eq('id', branchId);
    return !error;
  } catch {
    return false;
  }
}

export async function syncProductToSupabase(
  product: Product,
  resolveBlob?: (photoId: string) => Promise<Blob | null>
): Promise<boolean> {
  const client = getSupabaseClient();
  if (!client) return false;
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return false;

    let syncedPhotos: ProductPhotoRef[] | undefined = product.photos;
    if (product.photos && product.photos.length > 0 && resolveBlob) {
      syncedPhotos = await Promise.all(
        product.photos.map(async (photo) => {
          if (photo.publicUrl && photo.storagePath) return photo;
          const blob = await resolveBlob(photo.id);
          if (!blob) return photo;
          const uploaded = await uploadPhotoBlobToSupabase(
            blob,
            product.tenantId,
            product.id,
            photo.id,
            photo.mimeType
          );
          if (!uploaded) return photo;
          return {
            ...photo,
            storagePath: uploaded.storagePath,
            publicUrl: uploaded.publicUrl,
          };
        })
      );
    }

    const row = mapProductToRow({ ...product, photos: syncedPhotos });
    const { error } = await client.from('products').upsert(row, { onConflict: 'id' });
    return !error;
  } catch {
    return false;
  }
}

export async function deleteProductInSupabase(
  productId: string,
  storagePaths: string[] = []
): Promise<boolean> {
  const client = getSupabaseClient();
  if (!client) return false;
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return false;
    if (storagePaths.length > 0) {
      await client.storage.from(PRODUCT_PHOTOS_BUCKET).remove(storagePaths).catch(() => undefined);
    }
    const { error } = await client.from('products').delete().eq('id', productId);
    return !error;
  } catch {
    return false;
  }
}

export async function syncOrderToSupabase(order: Order): Promise<boolean> {
  const client = getSupabaseClient();
  if (!client) return false;
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return false;
    const { error } = await client.from('orders').upsert(mapOrderToRow(order), { onConflict: 'id' });
    return !error;
  } catch {
    return false;
  }
}

export async function syncCustomerToSupabase(customer: Customer): Promise<boolean> {
  const client = getSupabaseClient();
  if (!client) return false;
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return false;
    const { error } = await client.from('customers').upsert(mapCustomerToRow(customer), { onConflict: 'id' });
    return !error;
  } catch {
    return false;
  }
}

export async function syncEmployeeToSupabase(employee: Employee): Promise<boolean> {
  const client = getSupabaseClient();
  if (!client) return false;
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return false;
    const { error } = await client.from('employees').upsert(mapEmployeeToRow(employee), { onConflict: 'id' });
    return !error;
  } catch {
    return false;
  }
}

export async function deleteEmployeeInSupabase(employeeId: string): Promise<boolean> {
  const client = getSupabaseClient();
  if (!client) return false;
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return false;
    const { error } = await client.from('employees').delete().eq('id', employeeId);
    return !error;
  } catch {
    return false;
  }
}

export async function syncExpenseToSupabase(expense: Expense): Promise<boolean> {
  const client = getSupabaseClient();
  if (!client) return false;
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return false;
    const { error } = await client.from('expenses').upsert(mapExpenseToRow(expense), { onConflict: 'id' });
    return !error;
  } catch {
    return false;
  }
}

export async function deleteExpenseInSupabase(expenseId: string): Promise<boolean> {
  const client = getSupabaseClient();
  if (!client) return false;
  try {
    const { error } = await client.from('expenses').delete().eq('id', expenseId);
    return !error;
  } catch {
    return false;
  }
}

export async function syncDiscountRequestToSupabase(req: DiscountRequest): Promise<boolean> {
  const client = getSupabaseClient();
  if (!client) return false;
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return false;
    const { error } = await client
      .from('discount_requests')
      .upsert(mapDiscountRequestToRow(req), { onConflict: 'id' });
    return !error;
  } catch {
    return false;
  }
}

export async function syncPromoCodeToSupabase(promo: PromoCode): Promise<boolean> {
  const client = getSupabaseClient();
  if (!client) return false;
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return false;
    const { error } = await client.from('promo_codes').upsert(mapPromoCodeToRow(promo), { onConflict: 'id' });
    return !error;
  } catch {
    return false;
  }
}

export async function syncDiscountPolicyToSupabase(policy: DiscountPolicy): Promise<boolean> {
  const client = getSupabaseClient();
  if (!client) return false;
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return false;
    const { error } = await client
      .from('discount_policies')
      .upsert(mapDiscountPolicyToRow(policy), { onConflict: 'tenant_id' });
    return !error;
  } catch {
    return false;
  }
}

export interface SupabaseSyncSummary {
  ok: boolean;
  counts: {
    tenants: number;
    branches: number;
    products: number;
    orders: number;
    customers: number;
    employees: number;
    expenses: number;
  };
  message: string;
}

/**
 * Pulls live records from Supabase PostgreSQL into localStorage cache so all modules
 * stay synchronized across devices while preserving instant offline operation.
 */
export async function pullWorkspaceFromSupabase(): Promise<SupabaseSyncSummary> {
  const client = getSupabaseClient();
  if (!client) {
    return {
      ok: false,
      counts: { tenants: 0, branches: 0, products: 0, orders: 0, customers: 0, employees: 0, expenses: 0 },
      message: 'Supabase is not configured.',
    };
  }

  const userId = await getAuthenticatedUserId();
  if (!userId) {
    return {
      ok: false,
      counts: { tenants: 0, branches: 0, products: 0, orders: 0, customers: 0, employees: 0, expenses: 0 },
      message: 'Please sign in with a Supabase Auth account first.',
    };
  }

  try {
    const [
      tenantsRes,
      branchesRes,
      productsRes,
      ordersRes,
      customersRes,
      employeesRes,
      expensesRes,
      discountsRes,
      promosRes,
      policiesRes,
    ] = await Promise.all([
      client.from('tenants').select('*'),
      client.from('branches').select('*'),
      client.from('products').select('*'),
      client.from('orders').select('*').order('created_at', { ascending: false }),
      client.from('customers').select('*'),
      client.from('employees').select('*'),
      client.from('expenses').select('*'),
      client.from('discount_requests').select('*').order('created_at', { ascending: false }),
      client.from('promo_codes').select('*'),
      client.from('discount_policies').select('*'),
    ]);

    if (tenantsRes.error) {
      throw new Error(tenantsRes.error.message);
    }

    const remoteTenants = ((tenantsRes.data || []) as TenantRow[]).map(mapRowToTenant);
    if (remoteTenants.length === 0) {
      return {
        ok: true,
        counts: { tenants: 0, branches: 0, products: 0, orders: 0, customers: 0, employees: 0, expenses: 0 },
        message: 'Supabase connected. No cloud tenants found yet — click Push Local Workspace to upload your initial catalog.',
      };
    }

    const remoteBranches = ((branchesRes.data || []) as BranchRow[]).map(mapRowToBranch);
    const remoteProducts = ((productsRes.data || []) as ProductRow[]).map(mapRowToProduct);
    const remoteOrders = ((ordersRes.data || []) as OrderRow[]).map(mapRowToOrder);
    const remoteCustomers = ((customersRes.data || []) as CustomerRow[]).map(mapRowToCustomer);
    const remoteEmployees = ((employeesRes.data || []) as EmployeeRow[]).map(mapRowToEmployee);
    const remoteExpenses = ((expensesRes.data || []) as ExpenseRow[]).map(mapRowToExpense);
    const remoteDiscounts = ((discountsRes.data || []) as DiscountRequestRow[]).map(mapRowToDiscountRequest);
    const remotePromos = ((promosRes.data || []) as PromoCodeRow[]).map(mapRowToPromoCode);
    const remotePolicies = ((policiesRes.data || []) as DiscountPolicyRow[]).map(mapRowToDiscountPolicy);

    localStorage.setItem(STORAGE_KEYS.TENANTS, JSON.stringify(remoteTenants));
    const currentRaw = localStorage.getItem(STORAGE_KEYS.CURRENT_TENANT);
    const currentId = currentRaw ? (JSON.parse(currentRaw) as Tenant).id : remoteTenants[0].id;
    const matchedCurrent = remoteTenants.find((t) => t.id === currentId) || remoteTenants[0];
    localStorage.setItem(STORAGE_KEYS.CURRENT_TENANT, JSON.stringify(matchedCurrent));

    localStorage.setItem(STORAGE_KEYS.BRANCHES, JSON.stringify(remoteBranches));
    localStorage.setItem(STORAGE_KEYS.PRODUCTS, JSON.stringify(remoteProducts));
    localStorage.setItem(STORAGE_KEYS.ORDERS, JSON.stringify(remoteOrders));
    localStorage.setItem(STORAGE_KEYS.CUSTOMERS, JSON.stringify(remoteCustomers));
    localStorage.setItem(STORAGE_KEYS.EMPLOYEES, JSON.stringify(remoteEmployees));
    localStorage.setItem(STORAGE_KEYS.EXPENSES, JSON.stringify(remoteExpenses));
    if (remoteDiscounts.length > 0) {
      localStorage.setItem(STORAGE_KEYS.DISCOUNT_REQUESTS, JSON.stringify(remoteDiscounts));
    }
    if (remotePromos.length > 0) {
      localStorage.setItem(STORAGE_KEYS.PROMO_CODES, JSON.stringify(remotePromos));
    }
    if (remotePolicies.length > 0) {
      localStorage.setItem(STORAGE_KEYS.DISCOUNT_POLICIES, JSON.stringify(remotePolicies));
    }

    return {
      ok: true,
      counts: {
        tenants: remoteTenants.length,
        branches: remoteBranches.length,
        products: remoteProducts.length,
        orders: remoteOrders.length,
        customers: remoteCustomers.length,
        employees: remoteEmployees.length,
        expenses: remoteExpenses.length,
      },
      message: `Synced ${remoteProducts.length} products and ${remoteOrders.length} orders from Supabase.`,
    };
  } catch (err) {
    return {
      ok: false,
      counts: { tenants: 0, branches: 0, products: 0, orders: 0, customers: 0, employees: 0, expenses: 0 },
      message: err instanceof Error ? err.message : 'Failed to pull from Supabase.',
    };
  }
}

/**
 * Pushes all current localStorage records & IndexedDB product photos into Supabase PostgreSQL & Storage.
 */
export async function pushAllLocalDataToSupabase(
  resolvePhotoBlob?: (photoId: string) => Promise<Blob | null>
): Promise<SupabaseSyncSummary> {
  const client = getSupabaseClient();
  if (!client) {
    return {
      ok: false,
      counts: { tenants: 0, branches: 0, products: 0, orders: 0, customers: 0, employees: 0, expenses: 0 },
      message: 'Supabase is not configured.',
    };
  }

  const userId = await getAuthenticatedUserId();
  if (!userId) {
    return {
      ok: false,
      counts: { tenants: 0, branches: 0, products: 0, orders: 0, customers: 0, employees: 0, expenses: 0 },
      message: 'Sign in with your Supabase email/password or Google account before pushing data.',
    };
  }

  try {
    const tenants: Tenant[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.TENANTS) || '[]');
    const branches: Branch[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.BRANCHES) || '[]');
    const products: Product[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.PRODUCTS) || '[]');
    const orders: Order[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.ORDERS) || '[]');
    const customers: Customer[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.CUSTOMERS) || '[]');
    const employees: Employee[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.EMPLOYEES) || '[]');
    const expenses: Expense[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.EXPENSES) || '[]');
    const discounts: DiscountRequest[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.DISCOUNT_REQUESTS) || '[]');
    const promos: PromoCode[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.PROMO_CODES) || '[]');
    const policies: DiscountPolicy[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.DISCOUNT_POLICIES) || '[]');

    if (tenants.length > 0) {
      const { error } = await client
        .from('tenants')
        .upsert(tenants.map((t) => mapTenantToRow(t, userId)), { onConflict: 'id' });
      if (error) throw new Error(`Tenants sync failed: ${error.message}`);
    }

    if (branches.length > 0) {
      const { error } = await client.from('branches').upsert(branches.map(mapBranchToRow), { onConflict: 'id' });
      if (error) throw new Error(`Branches sync failed: ${error.message}`);
    }

    // Upload any local IndexedDB photo blobs that don't yet have Supabase Storage URLs
    const updatedProducts: Product[] = [];
    for (const product of products) {
      let nextPhotos = product.photos;
      if (product.photos && product.photos.length > 0 && resolvePhotoBlob) {
        nextPhotos = await Promise.all(
          product.photos.map(async (photo) => {
            if (photo.publicUrl && photo.storagePath) return photo;
            const blob = await resolvePhotoBlob(photo.id);
            if (!blob) return photo;
            const uploaded = await uploadPhotoBlobToSupabase(
              blob,
              product.tenantId,
              product.id,
              photo.id,
              photo.mimeType
            );
            return uploaded
              ? { ...photo, storagePath: uploaded.storagePath, publicUrl: uploaded.publicUrl }
              : photo;
          })
        );
      }
      updatedProducts.push({ ...product, photos: nextPhotos });
    }

    if (updatedProducts.length > 0) {
      const { error } = await client
        .from('products')
        .upsert(updatedProducts.map(mapProductToRow), { onConflict: 'id' });
      if (error) throw new Error(`Products sync failed: ${error.message}`);
      localStorage.setItem(STORAGE_KEYS.PRODUCTS, JSON.stringify(updatedProducts));
    }

    if (orders.length > 0) {
      const { error } = await client.from('orders').upsert(orders.map(mapOrderToRow), { onConflict: 'id' });
      if (error) throw new Error(`Orders sync failed: ${error.message}`);
    }

    if (customers.length > 0) {
      const { error } = await client.from('customers').upsert(customers.map(mapCustomerToRow), { onConflict: 'id' });
      if (error) throw new Error(`Customers sync failed: ${error.message}`);
    }

    if (employees.length > 0) {
      const { error } = await client.from('employees').upsert(employees.map(mapEmployeeToRow), { onConflict: 'id' });
      if (error) throw new Error(`Employees sync failed: ${error.message}`);
    }

    if (expenses.length > 0) {
      const { error } = await client.from('expenses').upsert(expenses.map(mapExpenseToRow), { onConflict: 'id' });
      if (error) throw new Error(`Expenses sync failed: ${error.message}`);
    }

    if (discounts.length > 0) {
      await client.from('discount_requests').upsert(discounts.map(mapDiscountRequestToRow), { onConflict: 'id' });
    }

    if (promos.length > 0) {
      await client.from('promo_codes').upsert(promos.map(mapPromoCodeToRow), { onConflict: 'id' });
    }

    if (policies.length > 0) {
      await client
        .from('discount_policies')
        .upsert(policies.map(mapDiscountPolicyToRow), { onConflict: 'tenant_id' });
    }

    return {
      ok: true,
      counts: {
        tenants: tenants.length,
        branches: branches.length,
        products: updatedProducts.length,
        orders: orders.length,
        customers: customers.length,
        employees: employees.length,
        expenses: expenses.length,
      },
      message: `Successfully pushed ${updatedProducts.length} products, ${orders.length} orders, and ${tenants.length} business profile(s) to Supabase.`,
    };
  } catch (err) {
    return {
      ok: false,
      counts: { tenants: 0, branches: 0, products: 0, orders: 0, customers: 0, employees: 0, expenses: 0 },
      message: err instanceof Error ? err.message : 'Failed pushing data to Supabase.',
    };
  }
}

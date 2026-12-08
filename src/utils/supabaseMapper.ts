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
  ProductPhotoRef,
  BarcodeFormat,
} from '../types';

export const PRODUCT_PHOTOS_BUCKET = 'product-photos';

export function normalizeSupabaseUrl(rawUrl: string): string {
  const clean = (rawUrl || '').replace(/^["'\s]+|["'\s]+$/g, '').trim().replace(/\/+$/, '');
  if (!clean) return '';
  try {
    const parsed = new URL(clean);
    const lowerPath = parsed.pathname.toLowerCase();
    if (
      parsed.hostname.endsWith('.supabase.co') ||
      parsed.hostname.endsWith('.supabase.in') ||
      lowerPath.startsWith('/rest/v1') ||
      lowerPath.startsWith('/auth/v1') ||
      lowerPath.startsWith('/storage/v1') ||
      lowerPath.startsWith('/functions/v1') ||
      lowerPath.startsWith('/graphql/v1')
    ) {
      return parsed.origin;
    }
  } catch {
    // Let validateSupabaseConfig report invalid URL format
  }
  return clean;
}

export function validateSupabaseConfig(
  url: string,
  anonKey: string
): { valid: boolean; normalizedUrl: string; error?: string } {
  const normalizedUrl = normalizeSupabaseUrl(url);
  const trimmedKey = (anonKey || '').trim();

  if (!normalizedUrl || !trimmedKey) {
    return {
      valid: false,
      normalizedUrl,
      error: 'Both Supabase Project URL and Publishable/Anon Key are required.',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(normalizedUrl);
  } catch {
    return {
      valid: false,
      normalizedUrl,
      error: 'Supabase URL must be a valid https:// URL (e.g. https://xyz.supabase.co).',
    };
  }

  if (parsed.protocol !== 'https:' && parsed.hostname !== 'localhost' && parsed.hostname !== '127.0.0.1') {
    return {
      valid: false,
      normalizedUrl,
      error: 'Supabase Project URL must use https:// in production.',
    };
  }

  if (trimmedKey.length < 10 && !trimmedKey.startsWith('sb_publishable_')) {
    return {
      valid: false,
      normalizedUrl,
      error: 'Supabase Anon Key looks too short.',
    };
  }

  return { valid: true, normalizedUrl };
}

export function buildProductPhotoStoragePath(
  tenantId: string,
  productId: string,
  photoId: string,
  mimeType: string
): string {
  const cleanTenant = tenantId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const cleanProduct = productId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const cleanPhoto = photoId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const ext =
    mimeType === 'image/png'
      ? 'png'
      : mimeType === 'image/webp'
      ? 'webp'
      : 'jpg';
  return `${cleanTenant}/${cleanProduct}/${cleanPhoto}.${ext}`;
}

// ============================================================================
// Database Row Types (PostgreSQL snake_case)
// ============================================================================

export interface TenantRow {
  id: string;
  name: string;
  slug: string;
  business_type: Tenant['businessType'];
  currency: Tenant['currency'];
  tax_rate: number;
  language: Tenant['language'];
  logo_url?: string | null;
  phone: string;
  email: string;
  address: string;
  subscription_plan: Tenant['subscriptionPlan'];
  owner_user_id?: string | null;
  created_at: string;
}

export function mapTenantToRow(tenant: Tenant, ownerUserId?: string | null): TenantRow {
  return {
    id: tenant.id,
    name: tenant.name,
    slug: tenant.slug,
    business_type: tenant.businessType,
    currency: tenant.currency,
    tax_rate: Number(tenant.taxRate) || 0,
    language: tenant.language,
    logo_url: tenant.logoUrl ?? null,
    phone: tenant.phone,
    email: tenant.email,
    address: tenant.address,
    subscription_plan: tenant.subscriptionPlan,
    ...(ownerUserId !== undefined ? { owner_user_id: ownerUserId } : {}),
    created_at: tenant.createdAt || new Date().toISOString(),
  };
}

export function mapRowToTenant(row: TenantRow): Tenant {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    businessType: row.business_type,
    currency: row.currency,
    taxRate: Number(row.tax_rate) || 0,
    language: row.language || 'en',
    logoUrl: row.logo_url ?? undefined,
    phone: row.phone || '',
    email: row.email || '',
    address: row.address || '',
    subscriptionPlan: row.subscription_plan || 'professional',
    createdAt: row.created_at,
  };
}

export interface BranchRow {
  id: string;
  tenant_id: string;
  name: string;
  location: string;
  manager_name: string;
  phone: string;
  is_headquarters?: boolean | null;
}

export function mapBranchToRow(branch: Branch): BranchRow {
  return {
    id: branch.id,
    tenant_id: branch.tenantId,
    name: branch.name,
    location: branch.location,
    manager_name: branch.managerName,
    phone: branch.phone,
    is_headquarters: Boolean(branch.isHeadquarters),
  };
}

export function mapRowToBranch(row: BranchRow): Branch {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    name: row.name,
    location: row.location || '',
    managerName: row.manager_name || '',
    phone: row.phone || '',
    isHeadquarters: Boolean(row.is_headquarters),
  };
}

export interface TenantUserRow {
  id: string;
  tenant_id: string;
  auth_user_id?: string | null;
  name: string;
  email: string;
  role: UserProfile['role'];
  branch_id: string;
  avatar?: string | null;
}

export function mapRowToUserProfile(row: TenantUserRow): UserProfile {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    name: row.name,
    email: row.email,
    role: row.role,
    branchId: row.branch_id,
    avatar: row.avatar ?? undefined,
  };
}

export interface ProductRow {
  id: string;
  tenant_id: string;
  branch_id: string;
  name: string;
  sku: string;
  category: string;
  description?: string | null;
  supplier?: string | null;
  price: number;
  cost_price: number;
  stock: number;
  min_stock_alert: number;
  unit: string;
  barcode?: string | null;
  barcode_format?: BarcodeFormat | null;
  qr_code_id?: string | null;
  photos?: ProductPhotoRef[] | null;
  image_url?: string | null;
  updated_at?: string | null;
}

export function mapProductToRow(product: Product): ProductRow {
  return {
    id: product.id,
    tenant_id: product.tenantId,
    branch_id: product.branchId,
    name: product.name,
    sku: product.sku,
    category: product.category,
    description: product.description ?? null,
    supplier: product.supplier ?? null,
    price: Number(product.price) || 0,
    cost_price: Number(product.costPrice) || 0,
    stock: Number(product.stock) || 0,
    min_stock_alert: Number(product.minStockAlert) || 0,
    unit: product.unit || 'Piece',
    barcode: product.barcode ?? null,
    barcode_format: product.barcodeFormat ?? 'EAN13',
    qr_code_id: product.qrCodeId ?? null,
    photos: Array.isArray(product.photos) ? product.photos : [],
    image_url: product.imageUrl ?? null,
    updated_at: product.updatedAt || new Date().toISOString(),
  };
}

export function mapRowToProduct(row: ProductRow): Product {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    branchId: row.branch_id,
    name: row.name,
    sku: row.sku,
    category: row.category,
    description: row.description ?? undefined,
    supplier: row.supplier ?? undefined,
    price: Number(row.price) || 0,
    costPrice: Number(row.cost_price) || 0,
    stock: Number(row.stock) || 0,
    minStockAlert: Number(row.min_stock_alert) || 0,
    unit: row.unit || 'Piece',
    barcode: row.barcode ?? undefined,
    barcodeFormat: row.barcode_format ?? undefined,
    qrCodeId: row.qr_code_id ?? undefined,
    photos: Array.isArray(row.photos) ? row.photos : [],
    imageUrl: row.image_url ?? undefined,
    updatedAt: row.updated_at ?? undefined,
  };
}

export interface OrderRow {
  id: string;
  tenant_id: string;
  branch_id: string;
  customer_id?: string | null;
  customer_name?: string | null;
  items: Order['items'];
  subtotal: number;
  tax: number;
  discount: number;
  total: number;
  payment_method: Order['paymentMethod'];
  payment_status: Order['paymentStatus'];
  cashier_name: string;
  created_at: string;
}

export function mapOrderToRow(order: Order): OrderRow {
  return {
    id: order.id,
    tenant_id: order.tenantId,
    branch_id: order.branchId,
    customer_id: order.customerId ?? null,
    customer_name: order.customerName ?? null,
    items: order.items,
    subtotal: Number(order.subtotal) || 0,
    tax: Number(order.tax) || 0,
    discount: Number(order.discount) || 0,
    total: Number(order.total) || 0,
    payment_method: order.paymentMethod,
    payment_status: order.paymentStatus,
    cashier_name: order.cashierName,
    created_at: order.createdAt || new Date().toISOString(),
  };
}

export function mapRowToOrder(row: OrderRow): Order {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    branchId: row.branch_id,
    customerId: row.customer_id ?? undefined,
    customerName: row.customer_name ?? undefined,
    items: Array.isArray(row.items) ? row.items : [],
    subtotal: Number(row.subtotal) || 0,
    tax: Number(row.tax) || 0,
    discount: Number(row.discount) || 0,
    total: Number(row.total) || 0,
    paymentMethod: row.payment_method,
    paymentStatus: row.payment_status,
    cashierName: row.cashier_name || '',
    createdAt: row.created_at,
  };
}

export interface CustomerRow {
  id: string;
  tenant_id: string;
  name: string;
  phone: string;
  email: string;
  category: Customer['category'];
  loyalty_points: number;
  outstanding_balance: number;
  created_at: string;
}

export function mapCustomerToRow(customer: Customer): CustomerRow {
  return {
    id: customer.id,
    tenant_id: customer.tenantId,
    name: customer.name,
    phone: customer.phone,
    email: customer.email,
    category: customer.category,
    loyalty_points: Number(customer.loyaltyPoints) || 0,
    outstanding_balance: Number(customer.outstandingBalance) || 0,
    created_at: customer.createdAt || new Date().toISOString(),
  };
}

export function mapRowToCustomer(row: CustomerRow): Customer {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    name: row.name,
    phone: row.phone || '',
    email: row.email || '',
    category: row.category || 'retail',
    loyaltyPoints: Number(row.loyalty_points) || 0,
    outstandingBalance: Number(row.outstanding_balance) || 0,
    createdAt: row.created_at,
  };
}

export interface EmployeeRow {
  id: string;
  tenant_id: string;
  branch_id: string;
  name: string;
  email: string;
  phone: string;
  position: string;
  salary: number;
  status: Employee['status'];
  joined_date: string;
  duties?: string[] | null;
  custom_duties?: string[] | null;
  assigned_by?: string | null;
  duties_updated_at?: string | null;
}

export function mapEmployeeToRow(employee: Employee): EmployeeRow {
  return {
    id: employee.id,
    tenant_id: employee.tenantId,
    branch_id: employee.branchId,
    name: employee.name,
    email: employee.email,
    phone: employee.phone,
    position: employee.position,
    salary: Number(employee.salary) || 0,
    status: employee.status,
    joined_date: employee.joinedDate,
    duties: employee.duties ?? null,
    custom_duties: employee.customDuties ?? null,
    assigned_by: employee.assignedBy ?? null,
    duties_updated_at: employee.dutiesUpdatedAt ?? null,
  };
}

export function mapRowToEmployee(row: EmployeeRow): Employee {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    branchId: row.branch_id,
    name: row.name,
    email: row.email,
    phone: row.phone || '',
    position: row.position || 'Staff',
    salary: Number(row.salary) || 0,
    status: row.status || 'active',
    joinedDate: row.joined_date || '',
    duties: row.duties ?? undefined,
    customDuties: row.custom_duties ?? undefined,
    assignedBy: row.assigned_by ?? undefined,
    dutiesUpdatedAt: row.duties_updated_at ?? undefined,
  };
}

export interface ExpenseRow {
  id: string;
  tenant_id: string;
  branch_id: string;
  category: string;
  description: string;
  amount: number;
  date: string;
  paid_by: string;
}

export function mapExpenseToRow(expense: Expense): ExpenseRow {
  return {
    id: expense.id,
    tenant_id: expense.tenantId,
    branch_id: expense.branchId,
    category: expense.category,
    description: expense.description,
    amount: Number(expense.amount) || 0,
    date: expense.date,
    paid_by: expense.paidBy,
  };
}

export function mapRowToExpense(row: ExpenseRow): Expense {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    branchId: row.branch_id,
    category: row.category,
    description: row.description || '',
    amount: Number(row.amount) || 0,
    date: row.date,
    paidBy: row.paid_by || '',
  };
}

export interface DiscountRequestRow {
  id: string;
  tenant_id: string;
  branch_id: string;
  customer_name: string;
  requested_by: string;
  product_or_scope: string;
  original_amount: number;
  cost_basis?: number | null;
  discount_type: DiscountRequest['discountType'];
  discount_value: number;
  discount_amount: number;
  final_amount: number;
  discount_percent: number;
  reason: string;
  status: DiscountRequest['status'];
  reviewed_by?: string | null;
  review_note?: string | null;
  reviewed_at?: string | null;
  created_at: string;
}

export function mapDiscountRequestToRow(req: DiscountRequest): DiscountRequestRow {
  return {
    id: req.id,
    tenant_id: req.tenantId,
    branch_id: req.branchId,
    customer_name: req.customerName,
    requested_by: req.requestedBy,
    product_or_scope: req.productOrScope,
    original_amount: Number(req.originalAmount) || 0,
    cost_basis: req.costBasis ?? null,
    discount_type: req.discountType,
    discount_value: Number(req.discountValue) || 0,
    discount_amount: Number(req.discountAmount) || 0,
    final_amount: Number(req.finalAmount) || 0,
    discount_percent: Number(req.discountPercent) || 0,
    reason: req.reason,
    status: req.status,
    reviewed_by: req.reviewedBy ?? null,
    review_note: req.reviewNote ?? null,
    reviewed_at: req.reviewedAt ?? null,
    created_at: req.createdAt || new Date().toISOString(),
  };
}

export function mapRowToDiscountRequest(row: DiscountRequestRow): DiscountRequest {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    branchId: row.branch_id,
    customerName: row.customer_name,
    requestedBy: row.requested_by,
    productOrScope: row.product_or_scope,
    originalAmount: Number(row.original_amount) || 0,
    costBasis: row.cost_basis ?? undefined,
    discountType: row.discount_type,
    discountValue: Number(row.discount_value) || 0,
    discountAmount: Number(row.discount_amount) || 0,
    finalAmount: Number(row.final_amount) || 0,
    discountPercent: Number(row.discount_percent) || 0,
    reason: row.reason,
    status: row.status,
    reviewedBy: row.reviewed_by ?? undefined,
    reviewNote: row.review_note ?? undefined,
    reviewedAt: row.reviewed_at ?? undefined,
    createdAt: row.created_at,
  };
}

export interface PromoCodeRow {
  id: string;
  tenant_id: string;
  code: string;
  description: string;
  discount_type: PromoCode['discountType'];
  discount_value: number;
  min_spend: number;
  usage_count: number;
  max_uses: number;
  expires_at: string;
  is_active: boolean;
}

export function mapPromoCodeToRow(promo: PromoCode): PromoCodeRow {
  return {
    id: promo.id,
    tenant_id: promo.tenantId,
    code: promo.code,
    description: promo.description,
    discount_type: promo.discountType,
    discount_value: Number(promo.discountValue) || 0,
    min_spend: Number(promo.minSpend) || 0,
    usage_count: Number(promo.usageCount) || 0,
    max_uses: Number(promo.maxUses) || 0,
    expires_at: promo.expiresAt,
    is_active: Boolean(promo.isActive),
  };
}

export function mapRowToPromoCode(row: PromoCodeRow): PromoCode {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    code: row.code,
    description: row.description,
    discountType: row.discount_type,
    discountValue: Number(row.discount_value) || 0,
    minSpend: Number(row.min_spend) || 0,
    usageCount: Number(row.usage_count) || 0,
    maxUses: Number(row.max_uses) || 0,
    expiresAt: row.expires_at,
    isActive: Boolean(row.is_active),
  };
}

export interface DiscountPolicyRow {
  tenant_id: string;
  cashier_auto_max_percent: number;
  manager_max_percent: number;
  min_margin_percent: number;
  require_reason_above_percent: number;
}

export function mapDiscountPolicyToRow(policy: DiscountPolicy): DiscountPolicyRow {
  return {
    tenant_id: policy.tenantId,
    cashier_auto_max_percent: Number(policy.cashierAutoMaxPercent) || 0,
    manager_max_percent: Number(policy.managerMaxPercent) || 0,
    min_margin_percent: Number(policy.minMarginPercent) || 0,
    require_reason_above_percent: Number(policy.requireReasonAbovePercent) || 0,
  };
}

export function mapRowToDiscountPolicy(row: DiscountPolicyRow): DiscountPolicy {
  return {
    tenantId: row.tenant_id,
    cashierAutoMaxPercent: Number(row.cashier_auto_max_percent) || 5,
    managerMaxPercent: Number(row.manager_max_percent) || 15,
    minMarginPercent: Number(row.min_margin_percent) || 10,
    requireReasonAbovePercent: Number(row.require_reason_above_percent) || 5,
  };
}

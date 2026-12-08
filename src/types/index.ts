export type Language = 'en' | 'sw';

export type BusinessType = 'retail' | 'restaurant' | 'services' | 'healthcare' | 'logistics' | 'manufacturing';

export type Currency = 'TZS' | 'KES' | 'USD' | 'EUR' | 'GBP' | 'UGX';

export type UserRole = 'owner' | 'admin' | 'manager' | 'cashier' | 'accountant' | 'staff';

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  businessType: BusinessType;
  currency: Currency;
  taxRate: number;
  language: Language;
  logoUrl?: string;
  phone: string;
  email: string;
  address: string;
  subscriptionPlan: 'starter' | 'professional' | 'enterprise';
  createdAt: string;
}

export interface Branch {
  id: string;
  tenantId: string;
  name: string;
  location: string;
  managerName: string;
  phone: string;
  isHeadquarters?: boolean;
}

export interface UserProfile {
  id: string;
  tenantId: string;
  name: string;
  email: string;
  role: UserRole;
  branchId: string;
  avatar?: string;
}

export type BarcodeFormat = 'EAN13' | 'CODE128';

export interface ProductPhotoRef {
  id: string;
  fileName: string;
  mimeType: string;
  originalSize: number;
  compressedSize: number;
  width?: number;
  height?: number;
  isPrimary?: boolean;
  storagePath?: string;
  publicUrl?: string;
  createdAt: string;
}

export interface Product {
  id: string;
  tenantId: string;
  branchId: string;
  name: string;
  sku: string;
  category: string;
  description?: string;
  supplier?: string;
  price: number;
  costPrice: number;
  stock: number;
  minStockAlert: number;
  unit: string;
  barcode?: string;
  barcodeFormat?: BarcodeFormat;
  qrCodeId?: string;
  photos?: ProductPhotoRef[];
  imageUrl?: string;
  updatedAt?: string;
}

export interface CartItem {
  product: Product;
  quantity: number;
  discount: number; // percentage
}

export interface Order {
  id: string;
  tenantId: string;
  branchId: string;
  customerId?: string;
  customerName?: string;
  items: {
    productId: string;
    productName: string;
    quantity: number;
    unitPrice: number;
    total: number;
  }[];
  subtotal: number;
  tax: number;
  discount: number;
  total: number;
  paymentMethod: 'cash' | 'card' | 'mobile_money' | 'bank_transfer';
  paymentStatus: 'paid' | 'pending' | 'refunded';
  cashierName: string;
  createdAt: string;
}

export interface Customer {
  id: string;
  tenantId: string;
  branchId?: string;
  name: string;
  phone: string;
  email: string;
  category: 'retail' | 'wholesale' | 'corporate';
  loyaltyPoints: number;
  outstandingBalance: number;
  createdAt: string;
}

export interface Employee {
  id: string;
  tenantId: string;
  branchId: string;
  name: string;
  email: string;
  phone: string;
  position: string;
  salary: number;
  status: 'active' | 'inactive' | 'suspended' | 'on_leave' | 'terminated';
  joinedDate: string;
  duties?: string[];
  customDuties?: string[];
  assignedBy?: string;
  dutiesUpdatedAt?: string;
}

export interface Expense {
  id: string;
  tenantId: string;
  branchId: string;
  category: string;
  description: string;
  amount: number;
  date: string;
  paidBy: string;
}

export interface ActivityLog {
  id: string;
  tenantId: string;
  user: string;
  action: string;
  details: string;
  timestamp: string;
}

export interface DiscountRequest {
  id: string;
  tenantId: string;
  branchId: string;
  customerName: string;
  requestedBy: string;
  productOrScope: string;
  originalAmount: number;
  costBasis?: number;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  discountAmount: number;
  finalAmount: number;
  discountPercent: number;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewedBy?: string;
  reviewNote?: string;
  reviewedAt?: string;
  createdAt: string;
}

export interface PromoCode {
  id: string;
  tenantId: string;
  code: string;
  description: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  minSpend: number;
  usageCount: number;
  maxUses: number;
  expiresAt: string;
  isActive: boolean;
}

export interface DiscountPolicy {
  tenantId: string;
  cashierAutoMaxPercent: number;
  managerMaxPercent: number;
  minMarginPercent: number;
  requireReasonAbovePercent: number;
}

export interface StockHistoryEntry {
  id: string;
  tenantId: string;
  branchId: string;
  productId: string;
  previousStock: number;
  newStock: number;
  delta: number;
  reason: 'sale' | 'restock' | 'csv_import' | 'manual_edit' | 'initial';
  createdAt: string;
}


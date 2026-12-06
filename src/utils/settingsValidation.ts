import { Currency, Tenant } from '../types';

export interface TenantSettingsDraft {
  name: string;
  currency: Currency;
  taxRate: number | string;
  phone: string;
  email: string;
  address: string;
}

export type TenantValidationResult =
  | {
      ok: true;
      tenant: Tenant;
    }
  | {
      ok: false;
      error: string;
      fieldErrors: Partial<Record<keyof TenantSettingsDraft, string>>;
    };

const VALID_CURRENCIES: Currency[] = ['TZS', 'KES', 'USD', 'EUR', 'GBP', 'UGX'];
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateAndBuildTenantUpdate(
  tenant: Tenant,
  draft: TenantSettingsDraft
): TenantValidationResult {
  const fieldErrors: Partial<Record<keyof TenantSettingsDraft, string>> = {};

  const name = draft.name.trim();
  const phone = draft.phone.trim();
  const email = draft.email.trim();
  const address = draft.address.trim();
  const taxRate = Number(draft.taxRate);

  if (!name) {
    fieldErrors.name = 'Business name is required.';
  }
  if (!VALID_CURRENCIES.includes(draft.currency)) {
    fieldErrors.currency = 'Select a valid currency.';
  }
  if (!Number.isFinite(taxRate) || taxRate < 0 || taxRate > 100) {
    fieldErrors.taxRate = 'Tax rate must be between 0 and 100.';
  }
  if (!phone) {
    fieldErrors.phone = 'Phone number is required.';
  }
  if (!email || !EMAIL_REGEX.test(email)) {
    fieldErrors.email = 'Enter a valid email address.';
  }
  if (!address) {
    fieldErrors.address = 'Business address is required.';
  }

  const errorKeys = Object.keys(fieldErrors) as (keyof TenantSettingsDraft)[];
  if (errorKeys.length > 0) {
    return {
      ok: false,
      error: fieldErrors[errorKeys[0]] || 'Please review highlighted fields.',
      fieldErrors,
    };
  }

  const slug =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') || tenant.slug;

  return {
    ok: true,
    tenant: {
      ...tenant,
      name,
      slug,
      currency: draft.currency,
      taxRate,
      phone,
      email,
      address,
    },
  };
}

export function hasTenantDraftChanges(tenant: Tenant, draft: TenantSettingsDraft): boolean {
  return (
    draft.name.trim() !== tenant.name.trim() ||
    draft.currency !== tenant.currency ||
    Number(draft.taxRate) !== Number(tenant.taxRate) ||
    draft.phone.trim() !== tenant.phone.trim() ||
    draft.email.trim() !== tenant.email.trim() ||
    draft.address.trim() !== tenant.address.trim()
  );
}

export interface SimpleValidationResult {
  ok: boolean;
  error?: string;
}

export function validateProductDraft(input: {
  name: string;
  sku: string;
  price: number;
  costPrice: number;
  stock: number;
  minStockAlert?: number;
}): SimpleValidationResult {
  if (!input.name.trim()) return { ok: false, error: 'Product name is required.' };
  if (!input.sku.trim()) return { ok: false, error: 'SKU code is required.' };
  if (!Number.isFinite(input.price) || input.price < 0) {
    return { ok: false, error: 'Price must be 0 or greater.' };
  }
  if (!Number.isFinite(input.costPrice) || input.costPrice < 0) {
    return { ok: false, error: 'Cost price must be 0 or greater.' };
  }
  if (!Number.isFinite(input.stock) || input.stock < 0) {
    return { ok: false, error: 'Stock quantity cannot be negative.' };
  }
  if (input.minStockAlert !== undefined && (!Number.isFinite(input.minStockAlert) || input.minStockAlert < 0)) {
    return { ok: false, error: 'Minimum stock level cannot be negative.' };
  }
  return { ok: true };
}

export function validateCustomerDraft(input: { name: string; phone: string; email?: string }): SimpleValidationResult {
  if (!input.name.trim()) return { ok: false, error: 'Customer name is required.' };
  if (!input.phone.trim()) return { ok: false, error: 'Phone number is required.' };
  if (input.email && input.email.trim() && !EMAIL_REGEX.test(input.email.trim())) {
    return { ok: false, error: 'Enter a valid email address.' };
  }
  return { ok: true };
}

export function validateEmployeeDraft(input: {
  name: string;
  position: string;
  salary: number;
  email?: string;
}): SimpleValidationResult {
  if (!input.name.trim()) return { ok: false, error: 'Employee name is required.' };
  if (!input.position.trim()) return { ok: false, error: 'Position is required.' };
  if (input.email && input.email.trim() && !EMAIL_REGEX.test(input.email.trim())) {
    return { ok: false, error: 'Enter a valid email address.' };
  }
  if (!Number.isFinite(input.salary) || input.salary < 0) {
    return { ok: false, error: 'Salary must be 0 or greater.' };
  }
  return { ok: true };
}

export function validateExpenseDraft(input: {
  category: string;
  description: string;
  amount: number;
}): SimpleValidationResult {
  if (!input.category.trim()) return { ok: false, error: 'Expense category is required.' };
  if (!input.description.trim()) return { ok: false, error: 'Description is required.' };
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    return { ok: false, error: 'Amount must be greater than 0.' };
  }
  return { ok: true };
}

import type { Employee } from '../types';

export type DutyCategory =
  | 'Sales & POS'
  | 'Inventory & Supply'
  | 'Finance & Approvals'
  | 'Customers & Operations'
  | 'Administration';

export interface StaffDutyDefinition {
  id: string;
  label: string;
  category: DutyCategory;
  description: string;
}

export const STAFF_ROLE_OPTIONS = [
  'Cashier',
  'Sales Person',
  'Store Keeper',
  'Branch Manager',
  'Accountant',
  'General Manager',
] as const;

export const STAFF_DUTY_CATALOG: StaffDutyDefinition[] = [
  {
    id: 'dashboard',
    label: 'Dashboard Overview',
    category: 'Sales & POS',
    description: 'View sales summary metrics, quick actions, and recent transactions.',
  },
  {
    id: 'pos',
    label: 'Smart POS & Quick Sale',
    category: 'Sales & POS',
    description: 'Process customer checkouts, receipts, and camera barcode quick sales.',
  },
  {
    id: 'discounts',
    label: 'Discount Approvals & Promos',
    category: 'Finance & Approvals',
    description: 'Review discount requests, manage promo codes, and adjust policy caps.',
  },
  {
    id: 'inventory',
    label: 'Products & Inventory',
    category: 'Inventory & Supply',
    description: 'Add products, adjust stock quantities, and monitor low-stock alerts.',
  },
  {
    id: 'distribution',
    label: 'Distribution & Suppliers',
    category: 'Inventory & Supply',
    description: 'Manage supplier directory, restock dispatches, and fleet routes.',
  },
  {
    id: 'crm',
    label: 'Customers & Loyalty',
    category: 'Customers & Operations',
    description: 'Register customers, manage loyalty points, and view purchase tiers.',
  },
  {
    id: 'credit',
    label: 'Credit / Deni Ledger',
    category: 'Finance & Approvals',
    description: 'Record customer credit balances, repayments, and payment reminders.',
  },
  {
    id: 'reports',
    label: 'Reports',
    category: 'Finance & Approvals',
    description: 'Access P&L reports, expenses, tax analytics, and CSV/PDF exports.',
  },
  {
    id: 'projects',
    label: 'Projects & Billing',
    category: 'Finance & Approvals',
    description: 'Manage client projects, milestones, and recurring invoices.',
  },
  {
    id: 'branches',
    label: 'Branches Management',
    category: 'Administration',
    description: 'Create and manage store branches and branch managers.',
  },
  {
    id: 'sms',
    label: 'SMS Campaigns & Alerts',
    category: 'Customers & Operations',
    description: 'Send bulk customer SMS notifications and transactional alerts.',
  },
  {
    id: 'sync',
    label: 'Offline Sync Queue',
    category: 'Administration',
    description: 'Inspect IndexedDB offline queue and trigger manual synchronization.',
  },
  {
    id: 'staff',
    label: 'Staffs',
    category: 'Administration',
    description: 'Create staff accounts, reset passwords, and manage roles.',
  },
  {
    id: 'audit',
    label: 'Audit Logs & Security',
    category: 'Administration',
    description: 'Inspect security activity logs and sensitive operation history.',
  },
  {
    id: 'aiDocs',
    label: 'AI Docs & Grounding',
    category: 'Administration',
    description: 'Manage business knowledge documents for grounded AI guidance.',
  },
  {
    id: 'aiAdvisor',
    label: 'AI Business Advisor',
    category: 'Customers & Operations',
    description: 'Run automated inventory, margin, and sales advisory insights.',
  },
  {
    id: 'settings',
    label: 'Business Settings',
    category: 'Administration',
    description: 'Configure tenant profile, tax rate, currency, and timezone.',
  },
];

export const ALL_MODULE_DUTY_IDS: string[] = STAFF_DUTY_CATALOG.map((d) => d.id);

export const PRESET_CUSTOM_DUTIES: string[] = [
  'Opening & Closing Register Count',
  'Supplier Delivery Verification',
  'Daily Expiry & Shelf Audit',
  'VIP Credit Follow-Up Calls',
  'Evening Cash Vault Reconciliation',
];

export function getDefaultDutiesForRole(role: string): string[] {
  const normalized = role.trim().toLowerCase();
  if (normalized.includes('cashier')) {
    return ['dashboard', 'pos', 'sync'];
  }
  if (normalized.includes('store') || normalized.includes('keeper')) {
    return ['dashboard', 'inventory', 'sync'];
  }
  if (normalized.includes('sales')) {
    return ['dashboard', 'pos', 'crm', 'sync'];
  }
  if (normalized.includes('accountant')) {
    return ['dashboard', 'reports', 'credit', 'projects', 'sync'];
  }
  if (normalized.includes('branch') || normalized === 'manager') {
    return ['dashboard', 'pos', 'inventory', 'crm', 'reports', 'discounts', 'distribution', 'branches', 'sync'];
  }
  if (normalized.includes('general') || normalized.includes('owner') || normalized.includes('admin')) {
    return [...ALL_MODULE_DUTY_IDS];
  }
  return ['dashboard', 'pos', 'sync'];
}

export function resolveEmployeeDuties(employee: Pick<Employee, 'position' | 'duties'>): string[] {
  if (Array.isArray(employee.duties) && employee.duties.length > 0) {
    return Array.from(new Set(employee.duties));
  }
  return getDefaultDutiesForRole(employee.position);
}

export function addDutyToList(current: string[], dutyId: string): string[] {
  if (!dutyId || current.includes(dutyId)) return current;
  return [...current, dutyId];
}

export function removeDutyFromList(current: string[], dutyId: string): string[] {
  return current.filter((id) => id !== dutyId);
}

export function toggleDutyInList(current: string[], dutyId: string): string[] {
  return current.includes(dutyId)
    ? removeDutyFromList(current, dutyId)
    : addDutyToList(current, dutyId);
}

export function normalizeCustomDuty(raw: string): string | null {
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  return cleaned.length >= 2 ? cleaned : null;
}

export function addCustomDuty(current: string[], raw: string): string[] {
  const normalized = normalizeCustomDuty(raw);
  if (!normalized) return current;
  const exists = current.some((item) => item.toLowerCase() === normalized.toLowerCase());
  if (exists) return current;
  return [...current, normalized];
}

export function removeCustomDuty(current: string[], dutyText: string): string[] {
  return current.filter((item) => item !== dutyText);
}

export function getDutyLabel(dutyId: string): string {
  return STAFF_DUTY_CATALOG.find((d) => d.id === dutyId)?.label || dutyId;
}

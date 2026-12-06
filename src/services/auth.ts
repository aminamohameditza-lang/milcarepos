import { getTenants, getEmployees } from './db';
import { resolveEmployeeDuties } from '../utils/staffDuties';

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
  accountType: 'super_admin' | 'business_owner' | 'staff';
  role: string;
  tenantId: string;
  branchId: string;
  permissions: string[];
  customDuties?: string[];
}

export function authenticateUser(email: string, _password?: string): AuthenticatedUser {
  const cleanEmail = email.trim().toLowerCase();

  // 1. Check if Super Administrator
  if (cleanEmail.includes('superadmin') || cleanEmail === 'admin@milecarepos.com' || cleanEmail === 'admin@milemarket.com') {
    return {
      id: 'sa-01',
      name: 'Platform Super Admin',
      email: cleanEmail,
      accountType: 'super_admin',
      role: 'Super Administrator',
      tenantId: 'platform-global',
      branchId: 'global',
      permissions: ['all_tenants', 'platform_settings', 'billing', 'audit_logs'],
    };
  }

  // 2. Check if Business Owner
  if (cleanEmail.includes('amina') || cleanEmail.includes('owner') || cleanEmail.includes('baraka')) {
    return {
      id: 'owner-01',
      name: 'AMINA MOHAMEDI',
      email: cleanEmail,
      accountType: 'business_owner',
      role: 'General Manager',
      tenantId: 't-1',
      branchId: 'all',
      permissions: ['all_modules', 'manage_staff', 'view_financials', 'approve_discounts', 'manage_branches'],
    };
  }

  // 3. Check registered Staff / Employees in DB (supports custom duties assigned by Super Admin)
  const tenants = getTenants();
  for (const tenant of tenants) {
    const employees = getEmployees(tenant.id);
    const foundEmp = employees.find((e) => {
      const empEmail = e.email.toLowerCase();
      if (empEmail === cleanEmail) return true;
      if ((cleanEmail === 'neema@milecarepos.co.tz' || cleanEmail === 'neema@milemarket.co.tz') && (empEmail === 'neema@dukakuu.co.tz' || empEmail === 'neema@milemarket.co.tz')) return true;
      if ((cleanEmail === 'keeper@milecarepos.co.tz' || cleanEmail === 'keeper@milemarket.co.tz') && e.position.toLowerCase().includes('keeper')) return true;
      return false;
    });

    if (foundEmp) {
      return {
        id: foundEmp.id,
        name: foundEmp.name,
        email: foundEmp.email,
        accountType: 'staff',
        role: foundEmp.position,
        tenantId: tenant.id,
        branchId: foundEmp.branchId,
        permissions: resolveEmployeeDuties(foundEmp),
        customDuties: foundEmp.customDuties || [],
      };
    }
  }

  // Default fallback for quick-test Cashier Neema
  if (cleanEmail.includes('neema') || cleanEmail.includes('cashier')) {
    return {
      id: 'emp-cashier-1',
      name: 'Neema Kassim',
      email: cleanEmail,
      accountType: 'staff',
      role: 'Cashier',
      tenantId: 't-1',
      branchId: 'b-1',
      permissions: ['dashboard', 'pos', 'sync'],
      customDuties: [],
    };
  }

  if (cleanEmail.includes('keeper') || cleanEmail.includes('juma')) {
    return {
      id: 'emp-keeper-1',
      name: 'Juma Ally',
      email: cleanEmail,
      accountType: 'staff',
      role: 'Store Keeper',
      tenantId: 't-1',
      branchId: 'b-1',
      permissions: ['dashboard', 'inventory', 'sync'],
      customDuties: [],
    };
  }

  // Default generic staff account
  return {
    id: 'emp-default',
    name: 'Staff Member',
    email: cleanEmail,
    accountType: 'staff',
    role: 'Sales Person',
    tenantId: 't-1',
    branchId: 'b-1',
    permissions: ['dashboard', 'pos', 'crm', 'sync'],
    customDuties: [],
  };
}

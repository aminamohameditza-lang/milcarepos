import { Language } from '../types';

export interface SidebarTranslations {
  dashboard: string;
  pos: string;
  inventory: string;
  discounts: string;
  reports: string;
  branches: string;
  expenses: string;
  crm: string;
  credit: string;
  distribution: string;
  staff: string;
  audit: string;
  projects: string;
  aiDocs: string;
  sync: string;
  sms: string;
  aiAdvisor: string;
  settings: string;
  assignedDuties: string;
  myProfile: string;
  exit: string;
  smartBusinessSaaS: string;
}

export const SIDEBAR_TRANSLATIONS: Record<Language, SidebarTranslations> = {
  en: {
    dashboard: 'Dashboard',
    pos: 'Smart POS',
    inventory: 'Products & Inventory',
    discounts: 'Discount Approvals',
    reports: 'Reports',
    branches: 'Branches',
    expenses: 'Expense Ledger',
    crm: 'Customers',
    credit: 'Credit / Deni',
    distribution: 'Distribution & Suppliers',
    staff: 'Staffs',
    audit: 'Audit Logs & Security',
    projects: 'Projects & Billing',
    aiDocs: 'AI Docs & Grounding',
    sync: 'Offline Sync History',
    sms: 'SMS Management',
    aiAdvisor: 'AI Business Advisor',
    settings: 'Settings & Setup',
    assignedDuties: 'Assigned Duties',
    myProfile: 'My Profile',
    exit: 'Exit',
    smartBusinessSaaS: 'Smart Business SaaS',
  },
  sw: {
    dashboard: 'Dashibodi',
    pos: 'Smart POS',
    inventory: 'Bidhaa na Ghala',
    discounts: 'Idhini za Punguzo',
    reports: 'Ripoti',
    branches: 'Matawi',
    expenses: 'Matumizi ya Biashara',
    crm: 'Wateja',
    credit: 'Mikopo na Madeni',
    distribution: 'Usambazaji na Wasambazaji',
    staff: 'Wafanyakazi',
    audit: 'Kumbukumbu na Usalama',
    projects: 'Miradi na Ankara',
    aiDocs: 'Nyaraka za AI na Muktadha',
    sync: 'Historia ya Usawazishaji Nje ya Mtandao',
    sms: 'Usimamizi wa SMS',
    aiAdvisor: 'Mshauri wa Biashara wa AI',
    settings: 'Mipangilio',
    assignedDuties: 'Majukumu Uliyopewa',
    myProfile: 'Wasifu Wangu',
    exit: 'Toka',
    smartBusinessSaaS: 'Mfumo wa Biashara Mahiri',
  },
};

export function getSidebarTranslations(language: Language): SidebarTranslations {
  return SIDEBAR_TRANSLATIONS[language] || SIDEBAR_TRANSLATIONS.en;
}

export function formatStaffBadge(staffCount?: number): string {
  if (typeof staffCount !== 'number' || isNaN(staffCount) || staffCount < 0) {
    return '0';
  }
  return staffCount.toString();
}

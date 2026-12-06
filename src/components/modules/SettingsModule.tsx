import { useState, useEffect, useRef } from 'react';
import { Tenant, Branch, UserProfile, Language, Currency } from '../../types';
import { translations } from '../../i18n/translations';
import {
  validateAndBuildTenantUpdate,
  hasTenantDraftChanges,
  TenantSettingsDraft,
} from '../../utils/settingsValidation';
import { Settings, Building2, Shield, Save, CheckCircle2, AlertCircle, RotateCcw } from 'lucide-react';

interface SettingsModuleProps {
  tenant: Tenant;
  branches: Branch[];
  users: UserProfile[];
  language: Language;
  onUpdateTenant: (updated: Tenant) => void;
}

export function SettingsModule({ tenant, branches, users, language, onUpdateTenant }: SettingsModuleProps) {
  const t = translations[language];

  const [name, setName] = useState(tenant.name);
  const [currency, setCurrency] = useState<Currency>(tenant.currency);
  const [taxRate, setTaxRate] = useState<string>(String(tenant.taxRate));
  const [phone, setPhone] = useState(tenant.phone);
  const [email, setEmail] = useState(tenant.email);
  const [address, setAddress] = useState(tenant.address);

  const [saveStatus, setSaveStatus] = useState<'idle' | 'saved' | 'error'>('idle');
  const [feedbackMessage, setFeedbackMessage] = useState<string>('');
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof TenantSettingsDraft, string>>>({});
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setName(tenant.name);
    setCurrency(tenant.currency);
    setTaxRate(String(tenant.taxRate));
    setPhone(tenant.phone);
    setEmail(tenant.email);
    setAddress(tenant.address);
    setFieldErrors({});
  }, [tenant.id, tenant.name, tenant.currency, tenant.taxRate, tenant.phone, tenant.email, tenant.address]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const draft: TenantSettingsDraft = {
    name,
    currency,
    taxRate,
    phone,
    email,
    address,
  };

  const isDirty = hasTenantDraftChanges(tenant, draft);

  const clearTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const handleFieldChange = (field: keyof TenantSettingsDraft) => {
    if (saveStatus !== 'idle') {
      setSaveStatus('idle');
      setFeedbackMessage('');
    }
    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const handleReset = () => {
    setName(tenant.name);
    setCurrency(tenant.currency);
    setTaxRate(String(tenant.taxRate));
    setPhone(tenant.phone);
    setEmail(tenant.email);
    setAddress(tenant.address);
    setFieldErrors({});
    setSaveStatus('idle');
    setFeedbackMessage('');
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    clearTimer();

    const result = validateAndBuildTenantUpdate(tenant, draft);
    if (!result.ok) {
      setFieldErrors(result.fieldErrors);
      setSaveStatus('error');
      setFeedbackMessage(result.error);
      return;
    }

    onUpdateTenant(result.tenant);
    setFieldErrors({});
    setSaveStatus('saved');
    setFeedbackMessage(t.successUpdated);
    setLastSavedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));

    timerRef.current = setTimeout(() => {
      setSaveStatus('idle');
    }, 3500);
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center">
            <Settings className="w-5 h-5 mr-2 text-[#0d6b43]" /> {t.settings}
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5">
            Configure business profile, tax rates, currency, and RBAC policies.
          </p>
        </div>
        {saveStatus === 'saved' && (
          <span
            role="status"
            aria-live="polite"
            className="inline-flex items-center gap-1.5 text-xs bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 px-3 py-1.5 rounded-lg font-semibold border border-emerald-200 dark:border-emerald-800"
          >
            <CheckCircle2 className="w-4 h-4" /> {t.successUpdated}
          </span>
        )}
        {saveStatus === 'error' && (
          <span
            role="alert"
            className="inline-flex items-center gap-1.5 text-xs bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 px-3 py-1.5 rounded-lg font-semibold border border-rose-200 dark:border-rose-800"
          >
            <AlertCircle className="w-4 h-4" /> {feedbackMessage}
          </span>
        )}
      </div>

      {/* Tenant Profile Form */}
      <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-6">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center">
            <Building2 className="w-5 h-5 mr-2 text-[#0d6b43]" /> Business Profile & Localization
          </h2>
          {isDirty && (
            <span className="text-xs font-semibold text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 px-2.5 py-1 rounded-lg">
              Unsaved changes
            </span>
          )}
        </div>

        <form onSubmit={handleSave} noValidate className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="settings-business-name" className="block text-xs font-semibold text-slate-500 mb-1">
                Business Name
              </label>
              <input
                id="settings-business-name"
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  handleFieldChange('name');
                }}
                className={`w-full p-2.5 bg-slate-50 dark:bg-slate-800 border rounded-xl text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0d6b43] ${
                  fieldErrors.name ? 'border-rose-500' : 'border-slate-200 dark:border-slate-700'
                }`}
              />
              {fieldErrors.name && <p className="mt-1 text-xs text-rose-600 font-medium">{fieldErrors.name}</p>}
            </div>
            <div>
              <label htmlFor="settings-currency" className="block text-xs font-semibold text-slate-500 mb-1">
                {t.currency}
              </label>
              <select
                id="settings-currency"
                value={currency}
                onChange={(e) => {
                  setCurrency(e.target.value as Currency);
                  handleFieldChange('currency');
                }}
                className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0d6b43]"
              >
                <option value="TZS">TZS (Tanzanian Shilling)</option>
                <option value="KES">KES (Kenyan Shilling)</option>
                <option value="USD">USD (US Dollar)</option>
                <option value="EUR">EUR (Euro)</option>
                <option value="GBP">GBP (British Pound)</option>
                <option value="UGX">UGX (Ugandan Shilling)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="settings-tax-rate" className="block text-xs font-semibold text-slate-500 mb-1">
                {t.taxRate}
              </label>
              <input
                id="settings-tax-rate"
                type="number"
                step="0.1"
                value={taxRate}
                onChange={(e) => {
                  setTaxRate(e.target.value);
                  handleFieldChange('taxRate');
                }}
                className={`w-full p-2.5 bg-slate-50 dark:bg-slate-800 border rounded-xl text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0d6b43] ${
                  fieldErrors.taxRate ? 'border-rose-500' : 'border-slate-200 dark:border-slate-700'
                }`}
              />
              {fieldErrors.taxRate && <p className="mt-1 text-xs text-rose-600 font-medium">{fieldErrors.taxRate}</p>}
            </div>
            <div>
              <label htmlFor="settings-phone" className="block text-xs font-semibold text-slate-500 mb-1">
                Phone
              </label>
              <input
                id="settings-phone"
                type="text"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  handleFieldChange('phone');
                }}
                className={`w-full p-2.5 bg-slate-50 dark:bg-slate-800 border rounded-xl text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0d6b43] ${
                  fieldErrors.phone ? 'border-rose-500' : 'border-slate-200 dark:border-slate-700'
                }`}
              />
              {fieldErrors.phone && <p className="mt-1 text-xs text-rose-600 font-medium">{fieldErrors.phone}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="settings-email" className="block text-xs font-semibold text-slate-500 mb-1">
                Email
              </label>
              <input
                id="settings-email"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  handleFieldChange('email');
                }}
                className={`w-full p-2.5 bg-slate-50 dark:bg-slate-800 border rounded-xl text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0d6b43] ${
                  fieldErrors.email ? 'border-rose-500' : 'border-slate-200 dark:border-slate-700'
                }`}
              />
              {fieldErrors.email && <p className="mt-1 text-xs text-rose-600 font-medium">{fieldErrors.email}</p>}
            </div>
            <div>
              <label htmlFor="settings-address" className="block text-xs font-semibold text-slate-500 mb-1">
                Address
              </label>
              <input
                id="settings-address"
                type="text"
                value={address}
                onChange={(e) => {
                  setAddress(e.target.value);
                  handleFieldChange('address');
                }}
                className={`w-full p-2.5 bg-slate-50 dark:bg-slate-800 border rounded-xl text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0d6b43] ${
                  fieldErrors.address ? 'border-rose-500' : 'border-slate-200 dark:border-slate-700'
                }`}
              />
              {fieldErrors.address && <p className="mt-1 text-xs text-rose-600 font-medium">{fieldErrors.address}</p>}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
            <div className="text-xs min-h-[24px] flex items-center">
              {saveStatus === 'saved' ? (
                <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-semibold">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  {t.successUpdated}
                  {lastSavedAt ? ` (${lastSavedAt})` : ''}
                </span>
              ) : saveStatus === 'error' ? (
                <span className="inline-flex items-center gap-1.5 text-rose-600 dark:text-rose-400 font-semibold">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  {feedbackMessage}
                </span>
              ) : lastSavedAt ? (
                <span className="text-slate-400">Last saved at {lastSavedAt}</span>
              ) : (
                <span className="text-slate-400">Changes update your workspace and persist automatically.</span>
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5">
              {isDirty && (
                <button
                  type="button"
                  onClick={handleReset}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-medium text-sm flex items-center gap-1.5 transition cursor-pointer active:scale-95"
                >
                  <RotateCcw className="w-4 h-4" /> {t.cancel}
                </button>
              )}
              <button
                type="submit"
                className={`px-6 py-2.5 rounded-xl font-semibold text-sm flex items-center gap-2 shadow transition-all cursor-pointer active:scale-95 ${
                  saveStatus === 'saved'
                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-600/25'
                    : 'bg-[#0d6b43] hover:bg-[#094e31] text-white shadow-[#0d6b43]/25'
                }`}
              >
                {saveStatus === 'saved' ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{t.successUpdated}</span>
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    <span>{t.save}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* Branches & RBAC Users */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Branches */}
        <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Active Branches</h2>
          <div className="space-y-3">
            {branches.map(b => (
              <div key={b.id} className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                <div className="font-semibold text-sm text-slate-900 dark:text-white">{b.name}</div>
                <div className="text-xs text-slate-400 mt-0.5">{b.location} • Manager: {b.managerName}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Users & RBAC */}
        <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center">
            <Shield className="w-5 h-5 mr-2 text-[#0d6b43]" /> Team & RBAC Roles
          </h2>
          <div className="space-y-3">
            {users.map(u => (
              <div key={u.id} className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <div className="font-semibold text-sm text-slate-900 dark:text-white">{u.name}</div>
                  <div className="text-xs text-slate-400">{u.email}</div>
                </div>
                <span className="px-2.5 py-1 bg-emerald-50 dark:bg-emerald-950/50 text-[#0d6b43] dark:text-emerald-400 rounded-lg text-xs font-bold uppercase">
                  {u.role}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

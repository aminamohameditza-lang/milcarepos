import { useState, useEffect, useRef } from 'react';
import { Tenant, Branch, UserProfile, Language, Currency } from '../../types';
import { translations } from '../../i18n/translations';
import {
  validateAndBuildTenantUpdate,
  hasTenantDraftChanges,
  TenantSettingsDraft,
} from '../../utils/settingsValidation';
import {
  getSupabaseConfigInfo,
  testSupabaseConnection,
  setSessionSupabaseConfig,
  SupabaseConnectionTestResult,
} from '../../services/supabaseClient';
import {
  pullWorkspaceFromSupabase,
  pushAllLocalDataToSupabase,
} from '../../services/supabaseSync';
import { getProductPhotoBlob } from '../../services/productMediaDb';
import schemaSqlRaw from '../../../supabase/schema.sql?raw';
import {
  Settings,
  Building2,
  Shield,
  Save,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
  Cloud,
  UploadCloud,
  DownloadCloud,
  Copy,
  Download,
  PlugZap,
  Loader2,
} from 'lucide-react';

interface SettingsModuleProps {
  tenant: Tenant;
  branches: Branch[];
  users: UserProfile[];
  language: Language;
  onUpdateTenant: (updated: Tenant) => void;
  onWorkspaceSynced?: () => void;
}

export function SettingsModule({
  tenant,
  branches,
  users,
  language,
  onUpdateTenant,
  onWorkspaceSynced,
}: SettingsModuleProps) {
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

  // Supabase & Vercel Cloud Setup State
  const supabaseConfig = getSupabaseConfigInfo();
  const [sbBusy, setSbBusy] = useState<'test' | 'push' | 'pull' | null>(null);
  const [sbTestResult, setSbTestResult] = useState<SupabaseConnectionTestResult | null>(null);
  const [sbActionNotice, setSbActionNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedSchema, setCopiedSchema] = useState(false);

  const [showSupabaseForm, setShowSupabaseForm] = useState(false);
  const [editSupabaseUrl, setEditSupabaseUrl] = useState(supabaseConfig.url || 'https://inbpqtepkhifirknvptj.supabase.co');
  const [editSupabaseAnonKey, setEditSupabaseAnonKey] = useState('sb_publishable_hRTE49bUBVEdhF00NogiUA_-55J6JnU');

  const handleSaveSupabaseConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSbBusy('test');
    setSbActionNotice(null);
    const testRes = await testSupabaseConnection({ url: editSupabaseUrl, anonKey: editSupabaseAnonKey });
    if (!testRes.ok && !testRes.databaseReachable) {
      setSbActionNotice({ ok: false, text: testRes.message });
      setSbBusy(null);
      return;
    }
    const res = setSessionSupabaseConfig(editSupabaseUrl, editSupabaseAnonKey);
    if (!res.ok) {
      setSbActionNotice({ ok: false, text: res.error || 'Invalid configuration.' });
      setSbBusy(null);
      return;
    }
    setSbActionNotice({ ok: true, text: 'Supabase environment variables configured successfully!' });
    setSbBusy(null);
    setShowSupabaseForm(false);
  };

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

      {/* Supabase & Vercel Cloud Deployment */}
      <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Cloud className="w-5 h-5 text-[#0d6b43]" /> Supabase & Vercel Production Connection
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Connect your live Supabase PostgreSQL database, Storage bucket, and Auth for multi-device Vercel deployments.
            </p>
          </div>
          <span
            className={`px-3 py-1 rounded-lg text-xs font-bold self-start sm:self-center ${
              supabaseConfig.configured
                ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            {supabaseConfig.configured ? 'Supabase Connected' : 'Local Offline Mode'}
          </span>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 dark:bg-slate-800/40 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
          <div className="space-y-0.5">
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Configured Supabase Project
            </div>
            <div className="text-xs font-mono font-semibold text-slate-800 dark:text-slate-200">
              {supabaseConfig.configured
                ? supabaseConfig.url
                : 'Set VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY in environment variables'}
            </div>
          </div>
          <div className="flex items-center gap-2 self-start sm:self-center">
            <button
              type="button"
              onClick={() => setShowSupabaseForm(prev => !prev)}
              className="px-3.5 py-2 rounded-xl bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 text-slate-800 dark:text-slate-100 text-xs font-bold cursor-pointer transition"
            >
              {showSupabaseForm ? 'Hide Config' : 'Configure Env Vars'}
            </button>
            {supabaseConfig.configured && (
              <button
                type="button"
                disabled={sbBusy !== null}
                onClick={async () => {
                  setSbBusy('test');
                  setSbActionNotice(null);
                  const res = await testSupabaseConnection();
                  setSbTestResult(res);
                  setSbBusy(null);
                }}
                className="px-4 py-2 rounded-xl bg-[#0d6b43] hover:bg-[#094e31] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {sbBusy === 'test' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <PlugZap className="w-3.5 h-3.5" />
                )}
                Verify Supabase & Storage
              </button>
            )}
          </div>
        </div>

        {showSupabaseForm && (
          <form onSubmit={handleSaveSupabaseConfig} className="bg-slate-50 dark:bg-slate-800/80 p-4 rounded-xl border border-slate-200 dark:border-slate-700 space-y-3">
            <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
              Update Supabase Environment Variables
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">SUPABASE PROJECT URL</label>
              <input
                type="text"
                required
                value={editSupabaseUrl}
                onChange={e => setEditSupabaseUrl(e.target.value)}
                placeholder="https://your-ref.supabase.co"
                className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">SUPABASE ANON / PUBLISHABLE KEY</label>
              <input
                type="password"
                required
                value={editSupabaseAnonKey}
                onChange={e => setEditSupabaseAnonKey(e.target.value)}
                placeholder="sb_publishable_..."
                className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono"
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowSupabaseForm(false)}
                className="px-3 py-2 bg-slate-200 dark:bg-slate-700 text-xs font-bold rounded-xl"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={sbBusy !== null}
                className="px-4 py-2 bg-[#0d6b43] hover:bg-[#094e31] text-white text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {sbBusy === 'test' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Save & Connect
              </button>
            </div>
          </form>
        )}

        {sbTestResult && (
          <div
            role={sbTestResult.ok ? 'status' : 'alert'}
            className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
              sbTestResult.ok
                ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                : 'bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200'
            }`}
          >
            {sbTestResult.ok ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <div className="space-y-1">
              <div className="font-semibold">{sbTestResult.message}</div>
              <div className="text-[11px] opacity-85">
                Database: {sbTestResult.databaseReachable ? 'Reachable' : 'Unreachable'} • Schema:{' '}
                {sbTestResult.schemaReady ? 'Ready' : 'Run schema.sql'} • Photo Bucket:{' '}
                {sbTestResult.storageReady ? 'Ready' : 'Pending'}
              </div>
            </div>
          </div>
        )}

        {sbActionNotice && (
          <div
            role={sbActionNotice.ok ? 'status' : 'alert'}
            className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
              sbActionNotice.ok
                ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
            }`}
          >
            {sbActionNotice.ok ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{sbActionNotice.text}</span>
          </div>
        )}

        {/* Sync Actions & Schema / Vercel Setup Tools */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
              1. SQL Schema & Cloud Sync
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Run <code className="font-mono">supabase/schema.sql</code> in Supabase SQL Editor, then push or pull your business catalog and photos.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(schemaSqlRaw).catch(() => undefined);
                  setCopiedSchema(true);
                  setTimeout(() => setCopiedSchema(false), 2500);
                }}
                className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                {copiedSchema ? 'Copied schema.sql' : 'Copy schema.sql'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const blob = new Blob([schemaSqlRaw], { type: 'text/sql;charset=utf-8' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = 'milecarepos-supabase-schema.sql';
                  a.click();
                  URL.revokeObjectURL(url);
                }}
                className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Download SQL
              </button>
              <button
                type="button"
                disabled={sbBusy !== null}
                onClick={async () => {
                  setSbBusy('push');
                  setSbActionNotice(null);
                  const res = await pushAllLocalDataToSupabase(getProductPhotoBlob);
                  setSbActionNotice({ ok: res.ok, text: res.message });
                  if (res.ok) onWorkspaceSynced?.();
                  setSbBusy(null);
                }}
                className="px-3 py-2 rounded-xl bg-[#0d6b43] hover:bg-[#094e31] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {sbBusy === 'push' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <UploadCloud className="w-3.5 h-3.5" />
                )}
                Push Local to Cloud
              </button>
              <button
                type="button"
                disabled={sbBusy !== null}
                onClick={async () => {
                  setSbBusy('pull');
                  setSbActionNotice(null);
                  const res = await pullWorkspaceFromSupabase();
                  setSbActionNotice({ ok: res.ok, text: res.message });
                  if (res.ok && res.counts.tenants > 0) onWorkspaceSynced?.();
                  setSbBusy(null);
                }}
                className="px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {sbBusy === 'pull' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <DownloadCloud className="w-3.5 h-3.5" />
                )}
                Pull from Cloud
              </button>
            </div>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
              2. Vercel Environment Variables
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Add these variables in <strong>Vercel → Project Settings → Environment Variables</strong> and redeploy:
            </p>
            <div className="bg-slate-950 text-emerald-300 rounded-xl p-3 font-mono text-[11px] space-y-1 overflow-x-auto">
              <div>VITE_SUPABASE_URL=https://your-ref.supabase.co</div>
              <div>VITE_SUPABASE_ANON_KEY=your_publishable_anon_key</div>
              <div>GEMINI_API_KEY=your_server_side_gemini_key</div>
            </div>
          </div>
        </div>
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

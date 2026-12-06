import { useState } from 'react';
import { Tenant, BusinessType, Currency, Language } from '../types';
import { translations } from '../i18n/translations';
import { Building2, Sparkles } from 'lucide-react';
import confetti from 'canvas-confetti';

interface OnboardingModalProps {
  language: Language;
  onClose: () => void;
  onTenantCreated: (tenant: Tenant) => void;
}

export function OnboardingModal({ language, onClose, onTenantCreated }: OnboardingModalProps) {
  const t = translations[language];

  const [name, setName] = useState('');
  const [businessType, setBusinessType] = useState<BusinessType>('retail');
  const [currency, setCurrency] = useState<Currency>('TZS');
  const [taxRate, setTaxRate] = useState(18);
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !phone) return;

    const slug = name.toLowerCase().replace(/[^a-z0-9]/g, '-');
    const newTenant: Tenant = {
      id: `tenant-${Date.now()}`,
      name,
      slug,
      businessType,
      currency,
      taxRate: Number(taxRate),
      language,
      phone,
      email,
      address,
      subscriptionPlan: 'professional',
      createdAt: new Date().toISOString(),
    };

    onTenantCreated(newTenant);
    confetti({ particleCount: 150, spread: 80, origin: { y: 0.6 } });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 max-w-lg w-full p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl text-slate-900 dark:text-white space-y-6">
        <div className="flex items-center space-x-3">
          <div className="bg-indigo-600 p-2.5 rounded-2xl text-white shadow-lg shadow-indigo-600/30">
            <Building2 className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold">{t.onboardNew}</h2>
            <p className="text-xs text-slate-400">Set up a new business workspace with multi-branch isolation.</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">Business Name</label>
            <input
              type="text"
              required
              placeholder="e.g. Arusha Supermarket Ltd"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">{t.businessType}</label>
              <select
                value={businessType}
                onChange={(e) => setBusinessType(e.target.value as BusinessType)}
                className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm capitalize"
              >
                <option value="retail">Retail & Shop</option>
                <option value="restaurant">Restaurant & Cafe</option>
                <option value="services">Professional Services</option>
                <option value="healthcare">Healthcare & Clinic</option>
                <option value="logistics">Logistics & Transport</option>
                <option value="manufacturing">Manufacturing</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">{t.currency}</label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as Currency)}
                className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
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

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">{t.taxRate} (%)</label>
              <input
                type="number"
                required
                value={taxRate}
                onChange={(e) => setTaxRate(Number(e.target.value))}
                className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">Phone</label>
              <input
                type="text"
                required
                placeholder="+255 700 000 000"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">Email & Location</label>
            <div className="grid grid-cols-2 gap-4">
              <input
                type="email"
                placeholder="info@business.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
              />
              <input
                type="text"
                placeholder="City, Country"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end space-x-3 pt-4 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-3 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-white text-sm font-medium"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              className="px-5 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium shadow-lg shadow-indigo-600/30 flex items-center"
            >
              <Sparkles className="w-4 h-4 mr-2" /> Launch Workspace
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

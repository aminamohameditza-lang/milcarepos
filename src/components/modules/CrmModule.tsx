import { useState } from 'react';
import { Tenant, Customer, Language } from '../../types';
import { translations } from '../../i18n/translations';
import { Users, Search, Plus, Phone, Mail, Award, CreditCard } from 'lucide-react';

interface CrmModuleProps {
  tenant: Tenant;
  customers: Customer[];
  currentBranchId: string;
  language: Language;
  onSaveCustomer: (customer: Customer) => void;
}

export function CrmModule({ tenant, customers, currentBranchId, language, onSaveCustomer }: CrmModuleProps) {
  const t = translations[language];

  const [searchQuery, setSearchQuery] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [category, setCategory] = useState<'retail' | 'wholesale' | 'corporate'>('retail');
  const [formError, setFormError] = useState('');
  const [savedBanner, setSavedBanner] = useState(false);

  const currencySymbol = tenant.currency === 'TZS' ? 'TZS ' : tenant.currency === 'KES' ? 'KES ' : '$';

  const tenantCustomers = customers.filter(c => 
    (c.branchId === currentBranchId || !c.branchId) &&
    (c.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
    c.phone.includes(searchQuery))
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim()) {
      setFormError('Customer name and phone number are required.');
      return;
    }

    const customer: Customer = {
      id: `cust-${Date.now()}`,
      tenantId: tenant.id,
      branchId: currentBranchId,
      name: name.trim(),
      phone: phone.trim(),
      email: email.trim(),
      category,
      loyaltyPoints: 0,
      outstandingBalance: 0,
      createdAt: new Date().toISOString(),
    };

    onSaveCustomer(customer);
    setFormError('');
    setIsModalOpen(false);
    setName('');
    setPhone('');
    setEmail('');
    setSavedBanner(true);
    setTimeout(() => setSavedBanner(false), 3000);
  };

  return (
    <div className="space-y-6">
      
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center">
            <Users className="w-5 h-5 mr-2 text-indigo-600" /> {t.crm}
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5">
            Manage customer profiles, loyalty tiers, and outstanding credit balances.
          </p>
        </div>
        <div className="flex items-center space-x-3 w-full sm:w-auto">
          {savedBanner && (
            <span role="status" className="text-xs bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 px-3 py-1.5 rounded-xl font-semibold">
              {t.successUpdated}
            </span>
          )}
          <div className="relative flex-1 sm:w-64">
            <Search className="absolute left-3.5 top-3 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder={t.searchPlaceholder}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none text-slate-900 dark:text-white"
            />
          </div>
          <button
            onClick={() => {
              setFormError('');
              setIsModalOpen(true);
            }}
            className="bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2.5 rounded-xl font-medium text-sm flex items-center shadow-lg shadow-indigo-600/30 transition cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4 mr-1.5" /> {t.addCustomer}
          </button>
        </div>
      </div>

      {/* Customer Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {tenantCustomers.map(customer => (
          <div key={customer.id} className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between space-y-4">
            <div>
              <div className="flex justify-between items-start mb-2">
                <span className="px-2.5 py-1 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 rounded-lg text-xs font-semibold uppercase">
                  {customer.category}
                </span>
                <span className="flex items-center text-xs text-amber-600 dark:text-amber-400 font-semibold bg-amber-50 dark:bg-amber-950/50 px-2.5 py-1 rounded-lg">
                  <Award className="w-3.5 h-3.5 mr-1" /> {customer.loyaltyPoints} Pts
                </span>
              </div>
              <h3 className="font-bold text-base text-slate-900 dark:text-white mb-2">{customer.name}</h3>
              
              <div className="space-y-1.5 text-xs text-slate-500 dark:text-slate-400">
                <div className="flex items-center">
                  <Phone className="w-3.5 h-3.5 mr-2 text-indigo-500" /> {customer.phone}
                </div>
                <div className="flex items-center">
                  <Mail className="w-3.5 h-3.5 mr-2 text-indigo-500" /> {customer.email || 'No email provided'}
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <span className="text-xs text-slate-400">Credit Balance</span>
              <span className={`font-bold text-sm ${customer.outstandingBalance > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                {currencySymbol}{customer.outstandingBalance.toLocaleString()}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Add Customer Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 max-w-md w-full p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl text-slate-900 dark:text-white space-y-4">
            <h3 className="text-xl font-bold">{t.addCustomer}</h3>

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              {formError && (
                <div role="alert" className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-300">
                  {formError}
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">{t.name}</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => { setName(e.target.value); setFormError(''); }}
                  className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Phone Number</label>
                <input
                  type="text"
                  required
                  value={phone}
                  onChange={(e) => { setPhone(e.target.value); setFormError(''); }}
                  className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Email Address</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as any)}
                  className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                >
                  <option value="retail">Retail Customer</option>
                  <option value="wholesale">Wholesale Buyer</option>
                  <option value="corporate">Corporate Account</option>
                </select>
              </div>

              <div className="flex justify-end space-x-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-white text-sm font-medium cursor-pointer"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium shadow transition cursor-pointer active:scale-95"
                >
                  {t.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}

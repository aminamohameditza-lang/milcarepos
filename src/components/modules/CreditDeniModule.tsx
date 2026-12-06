import { useState } from 'react';
import { Tenant, Customer, Language } from '../../types';
import { translations } from '../../i18n/translations';
import { CreditCard, Plus, Phone, CheckCircle, AlertCircle, DollarSign } from 'lucide-react';
import confetti from 'canvas-confetti';

interface CreditDeniModuleProps {
  tenant: Tenant;
  customers: Customer[];
  language: Language;
}

interface CreditRecord {
  id: string;
  customerName: string;
  phone: string;
  amount: number;
  dueDate: string;
  status: 'pending' | 'paid' | 'overdue';
  description: string;
}

export function CreditDeniModule({ tenant, customers, language }: CreditDeniModuleProps) {
  const t = translations[language];

  const [credits, setCredits] = useState<CreditRecord[]>([
    { id: 'CR-001', customerName: 'Zainab Mohamed', phone: '+255 784 999 888', amount: 45000, dueDate: '2026-12-15', status: 'pending', description: 'Mchele na Sukari mkopo' },
    { id: 'CR-002', customerName: 'Hotel Sea Cliff Purchasing', phone: '+255 715 000 111', amount: 350000, dueDate: '2026-12-10', status: 'overdue', description: 'Bulk wholesale delivery' }
  ]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [amount, setAmount] = useState(0);
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState('');

  const currencySymbol = tenant.currency === 'TZS' ? 'TSh ' : tenant.currency === 'KES' ? 'KES ' : '$';

  const totalCredit = credits.reduce((sum, c) => c.status !== 'paid' ? sum + c.amount : sum, 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName || !amount) return;

    const newRecord: CreditRecord = {
      id: `CR-${Math.floor(100 + Math.random() * 900)}`,
      customerName,
      phone: phone || '+255 700 000 000',
      amount: Number(amount),
      dueDate: dueDate || new Date().toISOString().split('T')[0],
      status: 'pending',
      description: description || 'General Credit Sale'
    };

    setCredits([newRecord, ...credits]);
    confetti({ particleCount: 80, spread: 60, origin: { y: 0.6 } });
    setIsModalOpen(false);
    setCustomerName('');
    setPhone('');
    setAmount(0);
    setDescription('');
  };

  const markAsPaid = (id: string) => {
    setCredits(credits.map(c => c.id === id ? { ...c, status: 'paid' as const } : c));
    confetti({ particleCount: 100, spread: 70, origin: { y: 0.6 } });
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center">
            <CreditCard className="w-5 h-5 mr-2 text-[#0d6b43]" /> Credit / Deni Ledger
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5">
            Track customer debts, credit sales, due dates, and record repayments.
          </p>
        </div>
        <button
          onClick={() => setIsModalOpen(true)}
          className="bg-[#0d6b43] hover:bg-[#094e31] text-white px-4 py-2.5 rounded-2xl font-bold text-sm flex items-center shadow-lg shadow-[#0d6b43]/30 transition cursor-pointer"
        >
          <Plus className="w-4 h-4 mr-1.5" /> Issue Credit (Deni)
        </button>
      </div>

      {/* Summary Card */}
      <div className="bg-gradient-to-r from-rose-950 via-slate-900 to-slate-950 p-6 rounded-3xl border border-rose-800/40 shadow-xl text-white flex justify-between items-center">
        <div>
          <div className="text-xs uppercase tracking-wider text-rose-300 font-bold">Total Outstanding Credit (Deni Kuu)</div>
          <div className="text-3xl font-black mt-1 text-rose-400">
            {currencySymbol}{totalCredit.toLocaleString()}
          </div>
        </div>
        <div className="bg-rose-500/20 px-4 py-2 rounded-2xl border border-rose-500/30 text-rose-300 text-xs font-semibold">
          {credits.filter(c => c.status !== 'paid').length} Active Debtors
        </div>
      </div>

      {/* Credit Table */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400 uppercase text-[11px]">
              <tr>
                <th className="p-4">Customer & Phone</th>
                <th className="p-4">Description</th>
                <th className="p-4">Due Date</th>
                <th className="p-4">Amount</th>
                <th className="p-4">Status</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {credits.map(c => (
                <tr key={c.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition">
                  <td className="p-4">
                    <div className="font-bold text-slate-900 dark:text-white">{c.customerName}</div>
                    <div className="text-xs text-slate-400 flex items-center mt-0.5">
                      <Phone className="w-3.5 h-3.5 mr-1 text-[#0d6b43]" /> {c.phone}
                    </div>
                  </td>
                  <td className="p-4 text-slate-600 dark:text-slate-300 font-medium">
                    {c.description}
                  </td>
                  <td className="p-4 text-xs font-mono text-slate-500">
                    {c.dueDate}
                  </td>
                  <td className="p-4 font-black text-slate-900 dark:text-white">
                    {currencySymbol}{c.amount.toLocaleString()}
                  </td>
                  <td className="p-4">
                    {c.status === 'paid' ? (
                      <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-[#0d6b43] dark:bg-emerald-950/50 dark:text-emerald-400">
                        <CheckCircle className="w-3.5 h-3.5 mr-1" /> Settled (Paid)
                      </span>
                    ) : c.status === 'overdue' ? (
                      <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400">
                        <AlertCircle className="w-3.5 h-3.5 mr-1" /> Overdue
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400">
                        Pending
                      </span>
                    )}
                  </td>
                  <td className="p-4 text-right">
                    {c.status !== 'paid' ? (
                      <button
                        onClick={() => markAsPaid(c.id)}
                        className="bg-emerald-50 hover:bg-emerald-100 text-[#0d6b43] dark:bg-emerald-950/50 dark:text-emerald-300 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer"
                      >
                        Settle Debt
                      </button>
                    ) : (
                      <span className="text-xs text-slate-400 font-medium">Completed</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Issue Credit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 max-w-md w-full p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl text-slate-900 dark:text-white space-y-4">
            <h3 className="text-xl font-bold">Issue Credit (Record Deni)</h3>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Customer Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Zainab Mohamed"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Phone Number</label>
                <input
                  type="text"
                  required
                  placeholder="+255 700 000 000"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Amount ({tenant.currency})</label>
                  <input
                    type="number"
                    required
                    value={amount}
                    onChange={(e) => setAmount(Number(e.target.value))}
                    className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Due Date</label>
                  <input
                    type="date"
                    required
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Description / Items</label>
                <input
                  type="text"
                  placeholder="e.g. Wholesale goods credit"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                />
              </div>

              <div className="flex justify-end space-x-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-5 py-3 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-white text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-3 rounded-xl bg-[#0d6b43] hover:bg-[#094e31] text-white text-sm font-bold shadow"
                >
                  Save Credit Record
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}

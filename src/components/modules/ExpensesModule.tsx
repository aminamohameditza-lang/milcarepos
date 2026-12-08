import { useState } from 'react';
import { Tenant, Branch, Expense, Order, Language } from '../../types';
import { translations } from '../../i18n/translations';
import {
  Receipt,
  Plus,
  Search,
  Filter,
  DollarSign,
  Calendar,
  Building,
  User,
  Edit3,
  Trash2,
  X,
  CheckCircle2,
  AlertCircle,
  Loader2,
  PieChart,
  TrendingDown,
} from 'lucide-react';
import confetti from 'canvas-confetti';

interface ExpensesModuleProps {
  tenant: Tenant;
  branches: Branch[];
  expenses: Expense[];
  orders: Order[];
  currentBranchId: string;
  language: Language;
  accentHex?: string;
  onSaveExpense: (expense: Expense) => void;
  onDeleteExpense?: (expenseId: string) => void;
}

const EXPENSE_CATEGORIES = [
  'Rent & Lease',
  'Utilities & Power',
  'Salaries & Wages',
  'Transport & Logistics',
  'Marketing & Ads',
  'Maintenance & Repairs',
  'Inventory & Supplies',
  'Taxes & Permits',
  'Miscellaneous',
];

export function ExpensesModule({
  tenant,
  branches,
  expenses,
  orders,
  currentBranchId,
  language,
  accentHex = '#095B3B',
  onSaveExpense,
  onDeleteExpense,
}: ExpensesModuleProps) {
  const t = translations[language];
  const currencySymbol = tenant.currency === 'TZS' ? 'TSh ' : tenant.currency === 'KES' ? 'KES ' : '$';

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState('all');
  const [selectedBranchFilter, setSelectedBranchFilter] = useState(currentBranchId);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);

  const [category, setCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [branchId, setBranchId] = useState(currentBranchId === 'all' ? (branches[0]?.id || 'b-1') : currentBranchId);
  const [paidBy, setPaidBy] = useState('');
  const [modalError, setModalError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deleteConfirmExpense, setDeleteConfirmExpense] = useState<Expense | null>(null);

  // Filter expenses by branch and search
  const filteredExpenses = expenses.filter((ex) => {
    const matchBranch = selectedBranchFilter === 'all' || ex.branchId === selectedBranchFilter;
    const matchCat = selectedCategoryFilter === 'all' || ex.category === selectedCategoryFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchSearch =
      !q ||
      ex.description.toLowerCase().includes(q) ||
      ex.category.toLowerCase().includes(q) ||
      (ex.paidBy || '').toLowerCase().includes(q);
    return matchBranch && matchCat && matchSearch;
  });

  // Calculate metrics for the filtered scope
  const scopedOrders = orders.filter((o) => selectedBranchFilter === 'all' || o.branchId === selectedBranchFilter);
  const totalRevenue = scopedOrders.reduce((sum, o) => sum + (o.total || 0), 0);
  const totalExpenses = filteredExpenses.reduce((sum, ex) => sum + (ex.amount || 0), 0);
  const netProfit = totalRevenue - totalExpenses;

  const todayStr = new Date().toISOString().split('T')[0];
  const todayExpenses = filteredExpenses
    .filter((ex) => ex.date === todayStr)
    .reduce((sum, ex) => sum + (ex.amount || 0), 0);

  const openAddModal = () => {
    setEditingExpense(null);
    setCategory(EXPENSE_CATEGORIES[0]);
    setDescription('');
    setAmount('');
    setDate(new Date().toISOString().split('T')[0]);
    setBranchId(selectedBranchFilter === 'all' ? (branches[0]?.id || 'b-1') : selectedBranchFilter);
    setPaidBy('');
    setModalError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (ex: Expense) => {
    setEditingExpense(ex);
    setCategory(ex.category);
    setDescription(ex.description);
    setAmount(ex.amount.toString());
    setDate(ex.date);
    setBranchId(ex.branchId || branches[0]?.id || 'b-1');
    setPaidBy(ex.paidBy || '');
    setModalError(null);
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = Number(amount);
    if (!description.trim()) {
      setModalError('Expense description is required.');
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setModalError('Please enter a valid expense amount greater than 0.');
      return;
    }

    setIsSubmitting(true);
    try {
      const newExpense: Expense = {
        id: editingExpense ? editingExpense.id : `EXP-${Math.floor(100000 + Math.random() * 900000)}`,
        tenantId: tenant.id,
        branchId,
        category,
        description: description.trim(),
        amount: parsedAmount,
        date,
        paidBy: paidBy.trim() || 'Admin',
      };

      onSaveExpense(newExpense);
      confetti({ particleCount: 75, spread: 60, origin: { y: 0.6 } });
      setIsModalOpen(false);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Failed to save expense.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelete = () => {
    if (!deleteConfirmExpense || !onDeleteExpense) return;
    setIsSubmitting(true);
    try {
      onDeleteExpense(deleteConfirmExpense.id);
      setDeleteConfirmExpense(null);
    } catch {
      // non-fatal
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 pb-24 lg:pb-8">
      {/* Header */}
      <div className="bg-white dark:bg-[#111820] p-6 rounded-[26px] border border-slate-200/80 dark:border-white/[0.08] shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div
              className="w-10 h-10 rounded-2xl flex items-center justify-center text-white shadow-sm"
              style={{ backgroundColor: accentHex }}
            >
              <Receipt className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">
                {language === 'sw' ? 'Matumizi na Gharama (Expenses)' : 'Expense Tracker & Ledger'}
              </h1>
              <p className="text-slate-500 dark:text-slate-400 text-xs sm:text-sm mt-0.5">
                {language === 'sw'
                  ? 'Fuatilia na udhibiti matumizi yote ya biashara kwa kila tawi kwa usahihi.'
                  : 'Track operational costs, categorize overheads, and monitor net profitability per branch.'}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto">
          <button
            type="button"
            onClick={openAddModal}
            className="text-white px-4 py-2.5 rounded-2xl font-bold text-sm flex items-center justify-center gap-1.5 shadow-sm hover:brightness-95 transition cursor-pointer w-full sm:w-auto"
            style={{ backgroundColor: accentHex }}
          >
            <Plus className="w-4 h-4" /> {language === 'sw' ? 'Weka Gharama Mpya' : 'Record Expense'}
          </button>
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-[#111820] p-5 rounded-3xl border border-slate-200/80 dark:border-white/[0.08] shadow-sm flex items-center justify-between">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
              {language === 'sw' ? 'Jumla ya Matumizi' : 'Total Expenses'}
            </div>
            <div className="text-2xl font-extrabold text-rose-600 dark:text-rose-400 mt-1">
              {currencySymbol}{totalExpenses.toLocaleString()}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              {filteredExpenses.length} {language === 'sw' ? 'rekodi za matumizi' : 'expense records'}
            </div>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center">
            <TrendingDown className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white dark:bg-[#111820] p-5 rounded-3xl border border-slate-200/80 dark:border-white/[0.08] shadow-sm flex items-center justify-between">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
              {language === 'sw' ? 'Matumizi ya Leo' : "Today's Expenses"}
            </div>
            <div className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 mt-1">
              {currencySymbol}{todayExpenses.toLocaleString()}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              {todayStr}
            </div>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <Calendar className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white dark:bg-[#111820] p-5 rounded-3xl border border-slate-200/80 dark:border-white/[0.08] shadow-sm flex items-center justify-between">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
              {language === 'sw' ? 'Faida Halisi (Net Profit)' : 'Net Profit After Expenses'}
            </div>
            <div className={`text-2xl font-extrabold mt-1 ${netProfit >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
              {currencySymbol}{netProfit.toLocaleString()}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              Revenue: {currencySymbol}{totalRevenue.toLocaleString()}
            </div>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <PieChart className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Filters & Search Bar */}
      <div className="bg-white dark:bg-[#111820] p-4 sm:p-5 rounded-3xl border border-slate-200/80 dark:border-white/[0.08] shadow-sm space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder={language === 'sw' ? 'Tafuta kwa maelezo au kategoria...' : 'Search description, category, or staff...'}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <select
              value={selectedCategoryFilter}
              onChange={(e) => setSelectedCategoryFilter(e.target.value)}
              className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-white"
            >
              <option value="all">{language === 'sw' ? 'Kategoria Zote za Matumizi' : 'All Categories'}</option>
              {EXPENSE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>

          <div>
            <select
              value={selectedBranchFilter}
              onChange={(e) => setSelectedBranchFilter(e.target.value)}
              className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-white"
            >
              <option value="all">{language === 'sw' ? 'Matawi Yote (All Branches Combined)' : 'All Branches Combined'}</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} {b.isHeadquarters ? '(HQ)' : ''}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Expense List Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800 text-[11px] uppercase tracking-wider text-slate-400 font-bold">
                <th className="py-3 px-4">{language === 'sw' ? 'Tarehe' : 'Date'}</th>
                <th className="py-3 px-4">{language === 'sw' ? 'Kategoria' : 'Category'}</th>
                <th className="py-3 px-4">{language === 'sw' ? 'Maelezo' : 'Description'}</th>
                <th className="py-3 px-4">{language === 'sw' ? 'Tawi' : 'Branch'}</th>
                <th className="py-3 px-4">{language === 'sw' ? 'Imelipwa na' : 'Paid By'}</th>
                <th className="py-3 px-4 text-right">{language === 'sw' ? 'Kiasi' : 'Amount'}</th>
                <th className="py-3 px-4 text-center">{language === 'sw' ? 'Vitendo' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {filteredExpenses.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    {language === 'sw' ? 'Hakuna rekodi za matumizi zilizopatikana.' : 'No expense records found matching filter.'}
                  </td>
                </tr>
              ) : (
                filteredExpenses.map((ex) => {
                  const bObj = branches.find((b) => b.id === ex.branchId);
                  return (
                    <tr key={ex.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition">
                      <td className="py-3.5 px-4 font-mono text-xs text-slate-500">{ex.date}</td>
                      <td className="py-3.5 px-4 font-semibold text-slate-900 dark:text-white">
                        <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs">
                          {ex.category}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-slate-700 dark:text-slate-300 font-medium">{ex.description}</td>
                      <td className="py-3.5 px-4 text-xs text-slate-500">
                        {bObj?.name || 'Main Branch'}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-500">{ex.paidBy || 'Admin'}</td>
                      <td className="py-3.5 px-4 text-right font-extrabold text-rose-600 dark:text-rose-400 font-mono">
                        {currencySymbol}{ex.amount.toLocaleString()}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(ex)}
                            className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 transition cursor-pointer"
                            title="Edit expense"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteConfirmExpense(ex)}
                            className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 hover:bg-rose-100 transition cursor-pointer"
                            title="Delete expense"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Expense Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white dark:bg-slate-900 max-w-md w-full p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl text-slate-900 dark:text-white space-y-4 my-auto">
            <div className="flex items-start justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div
                  className="w-10 h-10 rounded-2xl flex items-center justify-center text-white"
                  style={{ backgroundColor: accentHex }}
                >
                  <Receipt className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-extrabold">
                    {editingExpense ? (language === 'sw' ? 'Hariri Gharama' : 'Edit Expense') : (language === 'sw' ? 'Weka Gharama Mpya' : 'Record New Expense')}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {language === 'sw' ? 'Jaza taarifa sahihi za matumizi' : 'Enter operational expenditure details'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-white transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {modalError && (
                <div role="alert" className="flex items-center gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  {language === 'sw' ? 'Kategoria ya Matumizi' : 'Expense Category'}
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                >
                  {EXPENSE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  {language === 'sw' ? 'Maelezo / Maelezo Mafupi' : 'Description'}
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Monthly Shop Rent / Electricity Bill"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    {language === 'sw' ? 'Kiasi (' + currencySymbol + ')' : `Amount (${currencySymbol})`}
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    required
                    placeholder="0.00"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-mono font-bold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    {language === 'sw' ? 'Tarehe' : 'Date'}
                  </label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    {language === 'sw' ? 'Tawi Husika' : 'Branch'}
                  </label>
                  <select
                    value={branchId}
                    onChange={(e) => setBranchId(e.target.value)}
                    className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>{b.name} {b.isHeadquarters ? '(HQ)' : ''}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    {language === 'sw' ? 'Aliyelipa / Aliyeidhinisha' : 'Paid By'}
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Manager Juma"
                    value={paidBy}
                    onChange={(e) => setPaidBy(e.target.value)}
                    className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-white text-sm font-medium cursor-pointer"
                >
                  {language === 'sw' ? 'Ghairi' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2.5 rounded-xl text-white font-bold text-sm shadow cursor-pointer flex items-center gap-2"
                  style={{ backgroundColor: accentHex }}
                >
                  {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{editingExpense ? (language === 'sw' ? 'Sasisha' : 'Save Changes') : (language === 'sw' ? 'Hifadhi' : 'Record Expense')}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirmExpense && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto" role="dialog">
          <div className="bg-white dark:bg-slate-900 max-w-md w-full p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl text-slate-900 dark:text-white space-y-4 my-auto">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-extrabold">{language === 'sw' ? 'Futa Gharama' : 'Delete Expense'}</h3>
                <p className="text-xs text-slate-500">{deleteConfirmExpense.category} · {currencySymbol}{deleteConfirmExpense.amount.toLocaleString()}</p>
              </div>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {language === 'sw'
                ? `Je, una uhakika unataka kufuta gharama hii "${deleteConfirmExpense.description}"?`
                : `Are you sure you want to delete expense "${deleteConfirmExpense.description}"?`}
            </p>
            <div className="flex justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setDeleteConfirmExpense(null)}
                className="px-4 py-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-white text-sm font-medium cursor-pointer"
              >
                {language === 'sw' ? 'Ghairi' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleConfirmDelete}
                className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold shadow cursor-pointer flex items-center gap-2"
              >
                {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{language === 'sw' ? 'Futa' : 'Delete Expense'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

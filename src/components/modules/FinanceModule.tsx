import { useState } from 'react';
import { Tenant, Expense, Order, Language } from '../../types';
import { translations } from '../../i18n/translations';
import { Wallet, Plus, Download, FileText, TrendingUp, TrendingDown, DollarSign } from 'lucide-react';

interface FinanceModuleProps {
  tenant: Tenant;
  expenses: Expense[];
  orders: Order[];
  currentBranchId: string;
  language: Language;
  onSaveExpense: (expense: Expense) => void;
}

export function FinanceModule({ tenant, expenses, orders, currentBranchId, language, onSaveExpense }: FinanceModuleProps) {
  const t = translations[language];

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState(0);
  const [formError, setFormError] = useState('');
  const [savedBanner, setSavedBanner] = useState(false);

  const currencySymbol = tenant.currency === 'TZS' ? 'TSh ' : tenant.currency === 'KES' ? 'KES ' : '$';

  const branchExpenses = expenses.filter(ex => currentBranchId === 'all' || ex.branchId === currentBranchId);
  const branchOrders = orders.filter(o => currentBranchId === 'all' || o.branchId === currentBranchId);

  const totalRevenue = branchOrders.reduce((sum, o) => sum + o.total, 0);
  const totalExpenses = branchExpenses.reduce((sum, ex) => sum + ex.amount, 0);
  const netProfit = totalRevenue - totalExpenses;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!category.trim() || !description.trim() || Number(amount) <= 0) {
      setFormError('Please enter category, description, and an amount greater than 0.');
      return;
    }

    const expense: Expense = {
      id: `ex-${Date.now()}`,
      tenantId: tenant.id,
      branchId: currentBranchId === 'all' ? (branchExpenses[0]?.branchId || 'b-1') : currentBranchId,
      category: category.trim(),
      description: description.trim(),
      amount: Number(amount),
      date: new Date().toISOString().split('T')[0],
      paidBy: 'AMINA MOHAMEDI',
    };

    onSaveExpense(expense);
    setFormError('');
    setIsModalOpen(false);
    setCategory('');
    setDescription('');
    setAmount(0);
    setSavedBanner(true);
    setTimeout(() => setSavedBanner(false), 3000);
  };

  const downloadCsv = () => {
    const csvContent = "data:text/csv;charset=utf-8," 
      + "Category,Description,Amount,Date\n"
      + branchExpenses.map(e => `${e.category},"${e.description}",${e.amount},${e.date}`).join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `financial_report_${tenant.slug}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const downloadPdf = () => {
    // Opens browser print dialog formatted for clean PDF saving
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      window.print();
      return;
    }

    printWindow.document.write(`
      <html>
        <head>
          <title>Financial & P&L Report - ${tenant.name}</title>
          <style>
            body { font-family: 'Poppins', -apple-system, BlinkMacSystemFont, sans-serif; padding: 20px; color: #111; }
            h1 { color: #0d6b43; }
            table { width: 100%; border-collapse: collapse; margin-top: 20px; }
            th, td { border: 1px solid #ddd; padding: 8px; text-align: left; font-size: 12px; }
            th { background-color: #0d6b43; color: white; }
            .summary { margin: 20px 0; padding: 15px; background: #f9f9f9; border-radius: 8px; }
          </style>
        </head>
        <body>
          <h1>${tenant.name} - Financial Statement & P&L Report</h1>
          <p>Generated on: ${new Date().toLocaleDateString()} | Currency: ${tenant.currency}</p>
          <div class="summary">
            <h3>Summary</h3>
            <p><strong>Total Revenue:</strong> ${currencySymbol}${totalRevenue.toLocaleString()}</p>
            <p><strong>Total Expenses:</strong> ${currencySymbol}${totalExpenses.toLocaleString()}</p>
            <p><strong>Net Profit:</strong> ${currencySymbol}${netProfit.toLocaleString()}</p>
          </div>
          <h3>Expenses Log</h3>
          <table>
            <thead>
              <tr><th>Category</th><th>Description</th><th>Date</th><th>Amount</th></tr>
            </thead>
            <tbody>
              ${branchExpenses.map(e => `<tr><td>${e.category}</td><td>${e.description}</td><td>${e.date}</td><td>${currencySymbol}${e.amount.toLocaleString()}</td></tr>`).join('')}
            </tbody>
          </table>
          <script>
            window.onload = function() { window.print(); window.close(); }
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  return (
    <div className="space-y-6">
      
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center">
            <Wallet className="w-5 h-5 mr-2 text-[#0d6b43]" /> {t.finance}
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5">
            Income statements, branch expense logs, and P&L financial reports.
          </p>
        </div>
        <div className="flex items-center space-x-3 flex-wrap gap-y-2">
          {savedBanner && (
            <span role="status" className="text-xs bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 px-3 py-1.5 rounded-xl font-semibold">
              {t.successUpdated}
            </span>
          )}
          <button
            onClick={downloadPdf}
            className="bg-[#0d6b43] hover:bg-[#094e31] text-white px-4 py-2.5 rounded-2xl font-bold text-sm flex items-center shadow transition cursor-pointer"
          >
            <FileText className="w-4 h-4 mr-2" /> Download PDF Report
          </button>
          <button
            onClick={downloadCsv}
            className="bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-white px-4 py-2.5 rounded-2xl font-medium text-sm border border-slate-200 dark:border-slate-700 flex items-center transition cursor-pointer"
          >
            <Download className="w-4 h-4 mr-2" /> {t.downloadReport}
          </button>
          <button
            onClick={() => {
              setFormError('');
              setIsModalOpen(true);
            }}
            className="bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 text-white px-4 py-2.5 rounded-2xl font-bold text-sm flex items-center shadow transition cursor-pointer"
          >
            <Plus className="w-4 h-4 mr-1.5" /> Add Expense
          </button>
        </div>
      </div>

      {/* P&L Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="text-xs font-semibold text-slate-400 uppercase mb-1">Branch Revenue</div>
          <div className="text-2xl font-bold text-[#0d6b43] dark:text-emerald-400">
            {currencySymbol}{totalRevenue.toLocaleString()}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="text-xs font-semibold text-slate-400 uppercase mb-1">{t.totalExpenses}</div>
          <div className="text-2xl font-bold text-rose-600">
            {currencySymbol}{totalExpenses.toLocaleString()}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="text-xs font-semibold text-slate-400 uppercase mb-1">{t.netProfit}</div>
          <div className={`text-2xl font-bold ${netProfit >= 0 ? 'text-[#0d6b43] dark:text-emerald-400' : 'text-rose-600'}`}>
            {currencySymbol}{netProfit.toLocaleString()}
          </div>
        </div>
      </div>

      {/* Expenses Table */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="p-6 border-b border-slate-100 dark:border-slate-800 font-bold text-lg text-slate-900 dark:text-white">
          {t.expenses} Log
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400 uppercase text-[11px]">
              <tr>
                <th className="p-4">Category</th>
                <th className="p-4">Description</th>
                <th className="p-4">{t.date}</th>
                <th className="p-4">Paid By</th>
                <th className="p-4 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {branchExpenses.map(ex => (
                <tr key={ex.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition">
                  <td className="p-4 font-bold text-slate-900 dark:text-white">{ex.category}</td>
                  <td className="p-4 text-slate-600 dark:text-slate-300">{ex.description}</td>
                  <td className="p-4 text-slate-500">{ex.date}</td>
                  <td className="p-4 text-slate-500">{ex.paidBy}</td>
                  <td className="p-4 text-right font-bold text-rose-600">
                    -{currencySymbol}{ex.amount.toLocaleString()}
                  </td>
                </tr>
              ))}
              {branchExpenses.length === 0 && (
                <tr>
                  <td colSpan={5} className="p-12 text-center text-slate-400">
                    No expenses recorded for this branch.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Expense Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 max-w-md w-full p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl text-slate-900 dark:text-white space-y-4">
            <h3 className="text-xl font-bold">Record Expense</h3>

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              {formError && (
                <div role="alert" className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-300">
                  {formError}
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Category (e.g. Rent, Utilities)</label>
                <input
                  type="text"
                  required
                  value={category}
                  onChange={(e) => { setCategory(e.target.value); setFormError(''); }}
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Description</label>
                <input
                  type="text"
                  required
                  value={description}
                  onChange={(e) => { setDescription(e.target.value); setFormError(''); }}
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Amount ({tenant.currency})</label>
                <input
                  type="number"
                  required
                  value={amount}
                  onChange={(e) => { setAmount(Number(e.target.value)); setFormError(''); }}
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                />
              </div>

              <div className="flex justify-end space-x-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-5 py-3 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-white text-sm font-medium cursor-pointer"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  className="px-5 py-3 rounded-xl bg-[#0d6b43] hover:bg-[#094e31] text-white text-sm font-bold shadow transition cursor-pointer active:scale-95"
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

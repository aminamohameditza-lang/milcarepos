import { useState } from 'react';
import { Tenant, Employee, Language } from '../../types';
import { translations } from '../../i18n/translations';
import { UserCheck, Plus, Phone, Mail, Briefcase, DollarSign } from 'lucide-react';

interface HrModuleProps {
  tenant: Tenant;
  employees: Employee[];
  currentBranchId: string;
  language: Language;
  onSaveEmployee: (employee: Employee) => void;
}

export function HrModule({ tenant, employees, currentBranchId, language, onSaveEmployee }: HrModuleProps) {
  const t = translations[language];

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [position, setPosition] = useState('');
  const [salary, setSalary] = useState(500000);
  const [formError, setFormError] = useState('');
  const [savedBanner, setSavedBanner] = useState(false);

  const currencySymbol = tenant.currency === 'TZS' ? 'TZS ' : tenant.currency === 'KES' ? 'KES ' : '$';

  const branchEmployees = employees.filter(e => e.branchId === currentBranchId);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !position.trim()) {
      setFormError('Employee name and position are required.');
      return;
    }

    const employee: Employee = {
      id: `emp-${Date.now()}`,
      tenantId: tenant.id,
      branchId: currentBranchId,
      name: name.trim(),
      email: email.trim(),
      phone: phone.trim(),
      position: position.trim(),
      salary: Number(salary),
      status: 'active',
      joinedDate: new Date().toISOString().split('T')[0],
    };

    onSaveEmployee(employee);
    setFormError('');
    setIsModalOpen(false);
    setName('');
    setEmail('');
    setPhone('');
    setPosition('');
    setSavedBanner(true);
    setTimeout(() => setSavedBanner(false), 3000);
  };

  return (
    <div className="space-y-6">
      
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center">
            <UserCheck className="w-5 h-5 mr-2 text-indigo-600" /> {t.hr}
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5">
            Manage branch staff directory, roles, and payroll schedules.
          </p>
        </div>
        <div className="flex items-center space-x-3">
          {savedBanner && (
            <span role="status" className="text-xs bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 px-3 py-1.5 rounded-xl font-semibold">
              {t.successUpdated}
            </span>
          )}
          <button
            onClick={() => {
              setFormError('');
              setIsModalOpen(true);
            }}
            className="bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2.5 rounded-xl font-medium text-sm flex items-center shadow-lg shadow-indigo-600/30 transition cursor-pointer"
          >
            <Plus className="w-4 h-4 mr-1.5" /> {t.runPayroll}
          </button>
        </div>
      </div>

      {/* Employee Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {branchEmployees.map(emp => (
          <div key={emp.id} className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between space-y-4">
            <div>
              <div className="flex justify-between items-start mb-2">
                <span className="px-2.5 py-1 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 rounded-lg text-xs font-semibold">
                  {emp.position}
                </span>
                <span className="px-2.5 py-1 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 rounded-full text-xs font-medium">
                  {emp.status}
                </span>
              </div>
              <h3 className="font-bold text-base text-slate-900 dark:text-white mb-2">{emp.name}</h3>

              <div className="space-y-1.5 text-xs text-slate-500 dark:text-slate-400">
                <div className="flex items-center">
                  <Phone className="w-3.5 h-3.5 mr-2 text-indigo-500" /> {emp.phone}
                </div>
                <div className="flex items-center">
                  <Mail className="w-3.5 h-3.5 mr-2 text-indigo-500" /> {emp.email}
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <span className="text-xs text-slate-400">{t.salary}</span>
              <span className="font-bold text-sm text-slate-900 dark:text-white">
                {currencySymbol}{emp.salary.toLocaleString()} / mo
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Add Employee Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 max-w-md w-full p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl text-slate-900 dark:text-white space-y-4">
            <h3 className="text-xl font-bold">Add Staff Member</h3>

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
                <label className="block text-xs font-semibold text-slate-500 mb-1">{t.position}</label>
                <input
                  type="text"
                  required
                  value={position}
                  onChange={(e) => { setPosition(e.target.value); setFormError(''); }}
                  className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Phone</label>
                <input
                  type="text"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">{t.salary}</label>
                <input
                  type="number"
                  required
                  value={salary}
                  onChange={(e) => setSalary(Number(e.target.value))}
                  className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                />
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

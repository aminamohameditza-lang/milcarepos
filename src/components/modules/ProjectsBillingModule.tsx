import { useState } from 'react';
import { Tenant, Language } from '../../types';
import { translations } from '../../i18n/translations';
import { Briefcase, Plus, CheckCircle, Clock, DollarSign } from 'lucide-react';
import confetti from 'canvas-confetti';

interface ProjectsBillingModuleProps {
  tenant: Tenant;
  language: Language;
}

interface Project {
  id: string;
  name: string;
  client: string;
  budget: number;
  status: 'active' | 'completed' | 'on_hold';
  deadline: string;
  milestone: string;
}

export function ProjectsBillingModule({ tenant, language }: ProjectsBillingModuleProps) {
  const t = translations[language];

  const [projects, setProjects] = useState<Project[]>([
    { id: 'PRJ-101', name: 'POS System Integration & Hardware Setup', client: 'Serena Hotel Arusha', budget: 3500000, status: 'active', deadline: '2026-12-20', milestone: 'Hardware Delivery & Testing' },
    { id: 'PRJ-102', name: 'Wholesale Supply Contract Q4', client: 'Coastal Distributors Ltd', budget: 7500000, status: 'completed', deadline: '2026-11-30', milestone: 'All Deliveries Settled' }
  ]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [client, setClient] = useState('');
  const [budget, setBudget] = useState(1000000);
  const [deadline, setDeadline] = useState('');
  const [milestone, setMilestone] = useState('');

  const currencySymbol = tenant.currency === 'TZS' ? 'TSh ' : tenant.currency === 'KES' ? 'KES ' : '$';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !client) return;

    const newPrj: Project = {
      id: `PRJ-${Math.floor(100 + Math.random() * 900)}`,
      name,
      client,
      budget: Number(budget),
      status: 'active',
      deadline: deadline || '2026-12-31',
      milestone: milestone || 'Initial Phase'
    };

    setProjects([newPrj, ...projects]);
    confetti({ particleCount: 80, spread: 60, origin: { y: 0.6 } });
    setIsModalOpen(false);
    setName('');
    setClient('');
    setMilestone('');
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center">
            <Briefcase className="w-5 h-5 mr-2 text-[#0d6b43]" /> Projects & Billing Management
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5">
            Manage client contracts, milestone deliverables, project budgets, and billable invoices.
          </p>
        </div>
        <button
          onClick={() => setIsModalOpen(true)}
          className="bg-[#0d6b43] hover:bg-[#094e31] text-white px-4 py-2.5 rounded-2xl font-bold text-sm flex items-center shadow-lg shadow-[#0d6b43]/30 transition cursor-pointer"
        >
          <Plus className="w-4 h-4 mr-1.5" /> Create New Project
        </button>
      </div>

      {/* Projects Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {projects.map(p => (
          <div key={p.id} className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between space-y-4">
            <div>
              <div className="flex justify-between items-start mb-3">
                <span className="text-xs font-mono font-bold text-slate-400">{p.id}</span>
                <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                  p.status === 'completed' 
                    ? 'bg-emerald-50 text-[#0d6b43] dark:bg-emerald-950/50 dark:text-emerald-400' 
                    : 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-400'
                }`}>
                  {p.status}
                </span>
              </div>

              <h3 className="font-bold text-base text-slate-900 dark:text-white mb-1">{p.name}</h3>
              <p className="text-xs font-medium text-slate-500 mb-3">Client: {p.client}</p>

              <div className="bg-slate-50 dark:bg-slate-800/50 p-3 rounded-2xl space-y-1 text-xs">
                <div className="flex justify-between text-slate-500">
                  <span>Milestone:</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{p.milestone}</span>
                </div>
                <div className="flex justify-between text-slate-500">
                  <span>Deadline:</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{p.deadline}</span>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center">
              <span className="text-xs text-slate-400">Contract Budget</span>
              <span className="font-black text-sm text-[#0d6b43] dark:text-emerald-400">
                {currencySymbol}{p.budget.toLocaleString()}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Create Project Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 max-w-md w-full p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl text-slate-900 dark:text-white space-y-4">
            <h3 className="text-xl font-bold">Create New Project</h3>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Project Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Retail POS Setup"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Client Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Serena Hotel"
                  value={client}
                  onChange={(e) => setClient(e.target.value)}
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Budget ({tenant.currency})</label>
                  <input
                    type="number"
                    required
                    value={budget}
                    onChange={(e) => setBudget(Number(e.target.value))}
                    className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Deadline</label>
                  <input
                    type="date"
                    required
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Current Milestone</label>
                <input
                  type="text"
                  placeholder="e.g. Initial Deposit & Setup"
                  value={milestone}
                  onChange={(e) => setMilestone(e.target.value)}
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
                  Save Project
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}

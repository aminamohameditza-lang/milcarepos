import { useState } from 'react';
import { Tenant, Branch, Language } from '../../types';
import { translations } from '../../i18n/translations';
import { Building, Plus, MapPin, Phone, User, CheckCircle2 } from 'lucide-react';

interface BranchesModuleProps {
  tenant: Tenant;
  branches: Branch[];
  language: Language;
  onSaveBranch: (branch: Branch) => void;
}

export function BranchesModule({ tenant, branches, language, onSaveBranch }: BranchesModuleProps) {
  const t = translations[language];

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const [managerName, setManagerName] = useState('');
  const [phone, setPhone] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !location) return;

    const newBranch: Branch = {
      id: `branch-${Date.now()}`,
      tenantId: tenant.id,
      name,
      location,
      managerName: managerName || 'Branch Manager',
      phone: phone || '+255 700 000 000',
    };

    onSaveBranch(newBranch);
    setIsModalOpen(false);
    setName('');
    setLocation('');
    setManagerName('');
    setPhone('');
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center">
            <Building className="w-5 h-5 mr-2 text-[#0d6b43]" /> Multi-Branch Management
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5">
            Manage your store locations, stock distribution, and branch managers.
          </p>
        </div>
        <button
          onClick={() => setIsModalOpen(true)}
          className="bg-[#0d6b43] hover:bg-[#094e31] text-white px-4 py-2.5 rounded-2xl font-bold text-sm flex items-center shadow-lg shadow-[#0d6b43]/30 transition cursor-pointer"
        >
          <Plus className="w-4 h-4 mr-1.5" /> Add New Branch
        </button>
      </div>

      {/* Branches Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {branches.map(branch => (
          <div key={branch.id} className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between space-y-4">
            <div>
              <div className="flex justify-between items-start mb-3">
                <span className="px-2.5 py-1 bg-emerald-50 dark:bg-emerald-950/50 text-[#0d6b43] dark:text-emerald-400 rounded-lg text-xs font-bold uppercase">
                  Active Branch
                </span>
                <CheckCircle2 className="w-5 h-5 text-[#0d6b43]" />
              </div>

              <h3 className="font-bold text-lg text-slate-900 dark:text-white mb-2">{branch.name}</h3>

              <div className="space-y-2 text-xs text-slate-500 dark:text-slate-400">
                <div className="flex items-center">
                  <MapPin className="w-3.5 h-3.5 mr-2 text-[#0d6b43]" /> {branch.location}
                </div>
                <div className="flex items-center">
                  <User className="w-3.5 h-3.5 mr-2 text-[#0d6b43]" /> {branch.managerName}
                </div>
                <div className="flex items-center">
                  <Phone className="w-3.5 h-3.5 mr-2 text-[#0d6b43]" /> {branch.phone}
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center text-xs">
              <span className="text-slate-400">Tenant ID: {tenant.slug}</span>
              <span className="font-bold text-[#0d6b43] dark:text-emerald-400">Connected</span>
            </div>
          </div>
        ))}
      </div>

      {/* Add Branch Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 max-w-md w-full p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl text-slate-900 dark:text-white space-y-4">
            <h3 className="text-xl font-bold">Add New Branch</h3>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Branch Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Kariakoo Main Branch"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Location / Address</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Lumumba Street, Dar es Salaam"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Branch Manager</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Juma Ally"
                  value={managerName}
                  onChange={(e) => setManagerName(e.target.value)}
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Phone Number</label>
                <input
                  type="text"
                  required
                  placeholder="+255 712 000 000"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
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
                  Save Branch
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}

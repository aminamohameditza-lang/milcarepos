import { useState } from 'react';
import { Tenant, Branch, Language } from '../../types';
import { translations } from '../../i18n/translations';
import { Building, Plus, MapPin, Phone, User, CheckCircle2, Trash2, Star, AlertCircle, X } from 'lucide-react';

interface BranchesModuleProps {
  tenant: Tenant;
  branches: Branch[];
  language: Language;
  onSaveBranch: (branch: Branch) => void;
  onDeleteBranch: (branchId: string) => void;
}

export function BranchesModule({ tenant, branches, language, onSaveBranch, onDeleteBranch }: BranchesModuleProps) {
  const t = translations[language];

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState<Branch | null>(null);
  const [deleteConfirmBranch, setDeleteConfirmBranch] = useState<Branch | null>(null);

  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const [managerName, setManagerName] = useState('');
  const [phone, setPhone] = useState('');
  const [isHeadquarters, setIsHeadquarters] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const notify = (msg: string) => {
    setStatusNotice(msg);
    setTimeout(() => setStatusNotice(null), 4000);
  };

  const openAddModal = () => {
    setEditingBranch(null);
    setModalError(null);
    setName('');
    setLocation('');
    setManagerName('');
    setPhone('');
    setIsHeadquarters(branches.length === 0);
    setIsModalOpen(true);
  };

  const openEditModal = (branch: Branch) => {
    setEditingBranch(branch);
    setModalError(null);
    setName(branch.name);
    setLocation(branch.location);
    setManagerName(branch.managerName);
    setPhone(branch.phone);
    setIsHeadquarters(Boolean(branch.isHeadquarters));
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !location.trim()) {
      setModalError('Branch name and location are required.');
      return;
    }

    const branch: Branch = {
      id: editingBranch ? editingBranch.id : `branch-${Date.now()}`,
      tenantId: tenant.id,
      name: name.trim(),
      location: location.trim(),
      managerName: managerName.trim() || 'Branch Manager',
      phone: phone.trim() || '+255 700 000 000',
      isHeadquarters,
    };

    onSaveBranch(branch);
    setIsModalOpen(false);
    notify(editingBranch ? `Updated branch ${branch.name}.` : `Created new branch ${branch.name}.`);
  };

  const handleConfirmDelete = () => {
    if (!deleteConfirmBranch) return;
    if (branches.length <= 1) {
      setModalError('You must maintain at least one active branch.');
      return;
    }

    const branchName = deleteConfirmBranch.name;
    onDeleteBranch(deleteConfirmBranch.id);
    setDeleteConfirmBranch(null);
    notify(`Deleted branch ${branchName}.`);
  };

  const handleToggleHeadquarters = (branch: Branch) => {
    const updated = { ...branch, isHeadquarters: !branch.isHeadquarters };
    onSaveBranch(updated);
    notify(updated.isHeadquarters ? `${branch.name} is now set as Headquarters.` : `${branch.name} headquarters status removed.`);
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-16">
      
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center">
            <Building className="w-5 h-5 mr-2 text-[#0d6b43]" /> Multi-Branch Management &amp; Headquarters
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5">
            Manage your store locations, assign headquarters, and configure regional managers.
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="bg-[#0d6b43] hover:bg-[#094e31] text-white px-4 py-2.5 rounded-2xl font-bold text-sm flex items-center shadow-lg shadow-[#0d6b43]/35 transition cursor-pointer"
        >
          <Plus className="w-4 h-4 mr-1.5" /> Add New Branch
        </button>
      </div>

      {statusNotice && (
        <div role="status" className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-[#0d6b43] dark:text-emerald-300">
          {statusNotice}
        </div>
      )}

      {/* Branches Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {branches.map(branch => {
          const isHq = Boolean(branch.isHeadquarters);
          return (
            <div
              key={branch.id}
              className={`bg-white dark:bg-slate-900 p-6 rounded-3xl border transition shadow-sm flex flex-col justify-between space-y-4 ${
                isHq ? 'border-emerald-500/80 dark:border-emerald-500/60 ring-2 ring-emerald-500/20' : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <div>
                <div className="flex justify-between items-start mb-3">
                  <div className="flex items-center gap-1.5">
                    <span className="px-2.5 py-1 bg-emerald-50 dark:bg-emerald-950/50 text-[#0d6b43] dark:text-emerald-400 rounded-lg text-xs font-bold uppercase">
                      Active Branch
                    </span>
                    {isHq && (
                      <span className="px-2.5 py-1 bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 rounded-lg text-xs font-extrabold uppercase flex items-center gap-1 border border-amber-200 dark:border-amber-800">
                        <Star className="w-3 h-3 fill-amber-500 text-amber-500" /> HQ
                      </span>
                    )}
                  </div>
                  <CheckCircle2 className="w-5 h-5 text-[#0d6b43]" />
                </div>

                <h3 className="font-bold text-lg text-slate-900 dark:text-white mb-2">{branch.name}</h3>

                <div className="space-y-2 text-xs text-slate-500 dark:text-slate-400">
                  <div className="flex items-center">
                    <MapPin className="w-3.5 h-3.5 mr-2 text-[#0d6b43] shrink-0" /> {branch.location}
                  </div>
                  <div className="flex items-center">
                    <User className="w-3.5 h-3.5 mr-2 text-[#0d6b43] shrink-0" /> {branch.managerName}
                  </div>
                  <div className="flex items-center">
                    <Phone className="w-3.5 h-3.5 mr-2 text-[#0d6b43] shrink-0" /> {branch.phone}
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center text-xs">
                <button
                  type="button"
                  onClick={() => handleToggleHeadquarters(branch)}
                  className={`px-2.5 py-1.5 rounded-xl font-bold transition cursor-pointer flex items-center gap-1 ${
                    isHq
                      ? 'bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-200'
                      : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300'
                  }`}
                  title={isHq ? 'Headquarters branch' : 'Set as Headquarters'}
                >
                  <Star className={`w-3.5 h-3.5 ${isHq ? 'fill-amber-500 text-amber-500' : ''}`} />
                  <span>{isHq ? 'Headquarters' : 'Set HQ'}</span>
                </button>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEditModal(branch)}
                    className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 transition cursor-pointer"
                    title={`Edit ${branch.name}`}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    disabled={branches.length <= 1}
                    onClick={() => setDeleteConfirmBranch(branch)}
                    className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 text-rose-600 dark:text-rose-400 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    title={branches.length <= 1 ? 'Cannot delete the only remaining branch' : `Delete ${branch.name}`}
                    aria-label={`Delete ${branch.name}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add / Edit Branch Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 max-w-md w-full p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl text-slate-900 dark:text-white space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-bold">{editingBranch ? 'Edit Branch' : 'Add New Branch'}</h3>
              <button type="button" onClick={() => setIsModalOpen(false)} className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {modalError && (
                <div role="alert" className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 text-rose-700 dark:text-rose-300 text-xs font-semibold">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Branch Name *</label>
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
                <label className="block text-xs font-semibold text-slate-500 mb-1">Location / Address *</label>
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
                  placeholder="+255 712 000 000"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                />
              </div>

              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  id="hq-checkbox"
                  checked={isHeadquarters}
                  onChange={(e) => setIsHeadquarters(e.target.checked)}
                  className="w-4 h-4 rounded text-[#0d6b43] focus:ring-[#0d6b43]"
                />
                <label htmlFor="hq-checkbox" className="text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
                  Set as Headquarters (HQ)
                </label>
              </div>

              <div className="flex justify-end space-x-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-5 py-3 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-white text-sm font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-3 rounded-xl bg-[#0d6b43] hover:bg-[#094e31] text-white text-sm font-bold shadow cursor-pointer"
                >
                  {editingBranch ? 'Save Changes' : 'Save Branch'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Branch Confirmation Modal */}
      {deleteConfirmBranch && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 max-w-md w-full p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl text-slate-900 dark:text-white space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold">Delete Branch</h3>
                <p className="text-xs text-slate-500">{deleteConfirmBranch.name}</p>
              </div>
            </div>

            {modalError && (
              <div role="alert" className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{modalError}</span>
              </div>
            )}

            <p className="text-sm text-slate-600 dark:text-slate-300">
              Are you sure you want to delete <span className="font-bold text-slate-900 dark:text-white">{deleteConfirmBranch.name}</span>? This action cannot be undone.
            </p>

            <div className="flex justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setDeleteConfirmBranch(null)}
                className="px-4 py-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-white text-sm font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold shadow cursor-pointer"
              >
                Delete Branch
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

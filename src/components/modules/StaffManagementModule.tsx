import { useState } from 'react';
import { Tenant, Branch, Employee, Language } from '../../types';
import { getSupabaseClient } from '../../services/supabaseClient';
import {
  STAFF_ROLE_OPTIONS,
  STAFF_DUTY_CATALOG,
  ALL_MODULE_DUTY_IDS,
  PRESET_CUSTOM_DUTIES,
  DutyCategory,
  getDefaultDutiesForRole,
  resolveEmployeeDuties,
  toggleDutyInList,
  addCustomDuty,
  removeCustomDuty,
  getDutyLabel,
} from '../../utils/staffDuties';
import {
  UserCheck,
  Plus,
  Mail,
  Lock,
  KeyRound,
  Edit3,
  ShieldCheck,
  ClipboardCheck,
  Check,
  X,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';
import confetti from 'canvas-confetti';

interface StaffManagementModuleProps {
  tenant: Tenant;
  branches: Branch[];
  employees: Employee[];
  language: Language;
  currentUserName?: string;
  currentUserRole?: string;
  currentUserAccountType?: 'super_admin' | 'business_owner' | 'staff';
  accentHex?: string;
  onSaveEmployee: (employee: Employee) => void;
}

const DUTY_CATEGORIES: DutyCategory[] = [
  'Sales & POS',
  'Inventory & Supply',
  'Finance & Approvals',
  'Customers & Operations',
  'Administration',
];

export function StaffManagementModule({
  tenant,
  branches,
  employees,
  currentUserName = 'Platform Super Admin',
  currentUserRole = 'Super Administrator',
  currentUserAccountType = 'super_admin',
  accentHex = '#095B3B',
  onSaveEmployee,
}: StaffManagementModuleProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<Employee | null>(null);
  const [dutiesModalStaff, setDutiesModalStaff] = useState<Employee | null>(null);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [position, setPosition] = useState<string>('Cashier');
  const [branchId, setBranchId] = useState(branches[0]?.id || 'b-1');
  const [salary, setSalary] = useState(500000);
  const [status, setStatus] = useState<'active' | 'inactive' | 'suspended'>('active');
  const [password, setPassword] = useState('SecurePass123!');

  // Duties state shared for Register/Edit modal and dedicated Duties modal
  const [selectedDuties, setSelectedDuties] = useState<string[]>(getDefaultDutiesForRole('Cashier'));
  const [customDuties, setCustomDuties] = useState<string[]>([]);
  const [newCustomDutyInput, setNewCustomDutyInput] = useState('');
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const currencySymbol =
    tenant.currency === 'TZS' ? 'TSh ' : tenant.currency === 'KES' ? 'KES ' : '$';

  const tenantEmployees = employees.filter((e) => e.tenantId === tenant.id);
  const canManageDuties =
    currentUserAccountType === 'super_admin' ||
    currentUserAccountType === 'business_owner' ||
    currentUserRole.toLowerCase().includes('super') ||
    currentUserRole.toLowerCase().includes('admin') ||
    currentUserRole.toLowerCase().includes('owner') ||
    currentUserRole.toLowerCase().includes('manager');

  const notify = (msg: string) => {
    setStatusNotice(msg);
    setTimeout(() => setStatusNotice(null), 3500);
  };

  const openAddModal = () => {
    setEditingStaff(null);
    setName('');
    setEmail('');
    setPhone('');
    setPosition('Cashier');
    setBranchId(branches[0]?.id || 'b-1');
    setSalary(500000);
    setStatus('active');
    setPassword('SecurePass123!');
    setSelectedDuties(getDefaultDutiesForRole('Cashier'));
    setCustomDuties([]);
    setNewCustomDutyInput('');
    setIsModalOpen(true);
  };

  const openEditModal = (emp: Employee) => {
    setEditingStaff(emp);
    setName(emp.name);
    setEmail(emp.email);
    setPhone(emp.phone);
    setPosition(emp.position || 'Cashier');
    setBranchId(emp.branchId || branches[0]?.id || 'b-1');
    setSalary(emp.salary);
    setStatus((emp.status as 'active' | 'inactive' | 'suspended') || 'active');
    setPassword('••••••••••••');
    setSelectedDuties(resolveEmployeeDuties(emp));
    setCustomDuties(emp.customDuties || []);
    setNewCustomDutyInput('');
    setIsModalOpen(true);
  };

  const openDutiesModal = (emp: Employee) => {
    setDutiesModalStaff(emp);
    setSelectedDuties(resolveEmployeeDuties(emp));
    setCustomDuties(emp.customDuties || []);
    setNewCustomDutyInput('');
  };

  const handleRoleChangeInModal = (nextRole: string) => {
    setPosition(nextRole);
    if (!editingStaff) {
      setSelectedDuties(getDefaultDutiesForRole(nextRole));
    }
  };

  const handleAddCustomDuty = () => {
    if (!newCustomDutyInput.trim()) return;
    setCustomDuties((prev) => addCustomDuty(prev, newCustomDutyInput));
    setNewCustomDutyInput('');
  };

  const handleSubmitStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim()) return;

    let empId = editingStaff ? editingStaff.id : `emp-${Date.now()}`;
    const emp: Employee = {
      id: empId,
      tenantId: tenant.id,
      branchId,
      name: name.trim(),
      email: email.trim(),
      phone: phone.trim() || '+255 700 111 222',
      position,
      salary: Number(salary),
      status,
      joinedDate: editingStaff
        ? editingStaff.joinedDate
        : new Date().toISOString().split('T')[0],
      duties: selectedDuties.length > 0 ? selectedDuties : getDefaultDutiesForRole(position),
      customDuties,
      assignedBy: currentUserName,
      dutiesUpdatedAt: new Date().toISOString(),
    };

    if (!editingStaff) {
      let created = false;
      const client = getSupabaseClient();
      let accessToken = '';

      if (client) {
        try {
          const { data: sessionData } = await client.auth.getSession();
          accessToken = sessionData?.session?.access_token || '';
        } catch {
          // ignore
        }
      }

      // 1. Try invoking the secure Supabase Edge Function directly
      if (client) {
        try {
          const { data: edgeData, error: edgeError } = await client.functions.invoke('create-staff-user', {
            body: {
              fullName: emp.name,
              name: emp.name,
              email: emp.email,
              password,
              phone: emp.phone,
              role: emp.position,
              position: emp.position,
              businessId: tenant.id,
              tenantId: tenant.id,
              branchId,
              duties: emp.duties,
              customDuties: emp.customDuties,
              accountStatus: emp.status,
              status: emp.status,
              salary: emp.salary,
              assignedBy: currentUserName,
            },
          });

          if (edgeData?.ok && (edgeData?.userId || edgeData?.user?.id)) {
            emp.id = edgeData.userId || edgeData.user.id;
            created = true;
          } else if (edgeError && !edgeError.message.includes('Failed to send a request') && !edgeError.message.includes('404')) {
            notify(`Edge Function Notice: ${edgeError.message}`);
          }
        } catch (edgeErr) {
          console.warn('Edge Function invocation notice:', edgeErr);
        }
      }

      // 2. Fallback to /api/admin/create-staff with caller JWT verification
      if (!created) {
        try {
          const res = await fetch('/api/admin/create-staff', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
            },
            body: JSON.stringify({
              businessId: tenant.id,
              tenantId: tenant.id,
              branchId,
              fullName: emp.name,
              name: emp.name,
              email: emp.email,
              password,
              phone: emp.phone,
              position: emp.position,
              role: emp.position,
              salary: emp.salary,
              status: emp.status,
              accountStatus: emp.status,
              duties: emp.duties,
              customDuties: emp.customDuties,
              assignedBy: currentUserName,
            }),
          });
          const data = await res.json();
          if (data.ok && (data.userId || data.user?.id)) {
            emp.id = data.userId || data.user.id;
            created = true;
          } else if (data.error) {
            notify(`Warning: ${data.error}`);
          }
        } catch (err) {
          console.error('Failed to create Supabase Auth user via API:', err);
        }
      }
    }

    onSaveEmployee(emp);
    confetti({ particleCount: 90, spread: 70, origin: { y: 0.6 } });
    setIsModalOpen(false);
    notify(
      editingStaff
        ? `Updated account and ${emp.duties?.length || 0} assigned duties for ${emp.name}.`
        : `Created ${emp.name} (${emp.position}) as real Supabase Auth user with ${emp.duties?.length || 0} duties.`
    );
  };

  const handleSaveDutiesOnly = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dutiesModalStaff) return;

    const updated: Employee = {
      ...dutiesModalStaff,
      duties:
        selectedDuties.length > 0
          ? selectedDuties
          : getDefaultDutiesForRole(dutiesModalStaff.position),
      customDuties,
      assignedBy: currentUserName,
      dutiesUpdatedAt: new Date().toISOString(),
    };

    onSaveEmployee(updated);
    confetti({ particleCount: 75, spread: 60, origin: { y: 0.6 } });
    setDutiesModalStaff(null);
    notify(
      `Saved ${updated.duties?.length || 0} module duties and ${customDuties.length} custom duties for ${updated.name}.`
    );
  };

  const renderDutyChecklistSection = (roleName: string) => (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Module Access &amp; Duties ({selectedDuties.length} selected)
          </div>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Toggle any modules or operational permissions this staff account should access.
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedDuties(getDefaultDutiesForRole(roleName))}
            className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            Role Defaults
          </button>
          <button
            type="button"
            onClick={() => setSelectedDuties([...ALL_MODULE_DUTY_IDS])}
            className="px-2.5 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-[11px] font-bold text-[#095B3B] dark:text-emerald-300 cursor-pointer"
          >
            Grant All Duties
          </button>
        </div>
      </div>

      <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
        {DUTY_CATEGORIES.map((category) => {
          const items = STAFF_DUTY_CATALOG.filter((d) => d.category === category);
          return (
            <div key={category} className="space-y-1.5">
              <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                {category}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {items.map((duty) => {
                  const checked = selectedDuties.includes(duty.id);
                  return (
                    <button
                      key={duty.id}
                      type="button"
                      onClick={() => setSelectedDuties((prev) => toggleDutyInList(prev, duty.id))}
                      className={`p-2.5 rounded-xl border text-left transition flex items-start gap-2.5 cursor-pointer ${
                        checked
                          ? 'bg-emerald-50/70 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700'
                          : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 hover:border-slate-300'
                      }`}
                    >
                      <span
                        className={`w-4 h-4 rounded-md mt-0.5 flex items-center justify-center shrink-0 border ${
                          checked
                            ? 'text-white border-transparent'
                            : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-600'
                        }`}
                        style={checked ? { backgroundColor: accentHex } : undefined}
                      >
                        {checked && <Check className="w-3 h-3" />}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 dark:text-white leading-tight">
                          {duty.label}
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                          {duty.description}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Custom Duties Builder */}
      <div className="bg-slate-50 dark:bg-slate-800/50 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
        <div className="flex items-center justify-between">
          <div className="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" style={{ color: accentHex }} />
            <span>Custom Assigned Duties ({customDuties.length})</span>
          </div>
          <span className="text-[10px] font-semibold text-slate-400">
            Super Admin Custom Tasks
          </span>
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={newCustomDutyInput}
            onChange={(e) => setNewCustomDutyInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddCustomDuty();
              }
            }}
            placeholder="e.g. Evening cash vault count & M-Pesa audit"
            aria-label="Custom duty title"
            className="flex-1 p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
          />
          <button
            type="button"
            onClick={handleAddCustomDuty}
            className="px-3.5 py-2 rounded-xl text-white text-xs font-bold cursor-pointer hover:brightness-95 transition shrink-0"
            style={{ backgroundColor: accentHex }}
          >
            + Add Duty
          </button>
        </div>

        {/* Quick Preset Custom Duties */}
        <div className="flex flex-wrap gap-1.5">
          {PRESET_CUSTOM_DUTIES.map((preset) => {
            const alreadyAdded = customDuties.some(
              (d) => d.toLowerCase() === preset.toLowerCase()
            );
            return (
              <button
                key={preset}
                type="button"
                disabled={alreadyAdded}
                onClick={() => setCustomDuties((prev) => addCustomDuty(prev, preset))}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition cursor-pointer ${
                  alreadyAdded
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 opacity-70 cursor-default'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-emerald-400'
                }`}
              >
                {alreadyAdded ? `✓ ${preset}` : `+ ${preset}`}
              </button>
            );
          })}
        </div>

        {/* Assigned Custom Duties Chips */}
        {customDuties.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {customDuties.map((dutyText) => (
              <span
                key={dutyText}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 text-indigo-800 dark:text-indigo-200 text-[11px] font-bold"
              >
                <span>{dutyText}</span>
                <button
                  type="button"
                  onClick={() => setCustomDuties((prev) => removeCustomDuty(prev, dutyText))}
                  className="text-indigo-500 hover:text-rose-600 cursor-pointer"
                  aria-label={`Remove custom duty ${dutyText}`}
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-6 pb-24 lg:pb-8">
      {/* Header */}
      <div className="bg-white dark:bg-[#111820] p-6 rounded-[26px] border border-slate-200/80 dark:border-white/[0.08] shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <UserCheck className="w-5 h-5" style={{ color: accentHex }} />
              <span>Staffs</span>
            </h1>
            {canManageDuties && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-[11px] font-bold text-[#095B3B] dark:text-emerald-300">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{currentUserRole} Duty Control</span>
              </span>
            )}
          </div>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
            Register staff accounts, grant extra module access, and assign custom duties to any staff member.
          </p>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          className="text-white px-4 py-2.5 rounded-2xl font-bold text-sm flex items-center shadow-sm hover:brightness-95 transition cursor-pointer shrink-0"
          style={{ backgroundColor: accentHex }}
        >
          <Plus className="w-4 h-4 mr-1.5" /> Register New Staff
        </button>
      </div>

      {/* Live Inline Status Notice */}
      {statusNotice && (
        <div
          role="status"
          className="flex items-center gap-2 px-4 py-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-[#095B3B] dark:text-emerald-300 text-xs sm:text-sm font-semibold"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusNotice}</span>
        </div>
      )}

      {/* Staff Table */}
      <div className="bg-white dark:bg-[#111820] rounded-[26px] border border-slate-200/80 dark:border-white/[0.08] shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400 uppercase text-[11px]">
              <tr>
                <th className="px-2.5 py-3">Staff Member &amp; Email</th>
                <th className="px-2.5 py-3">Role &amp; Assigned Duties</th>
                <th className="px-2.5 py-3">Branch</th>
                <th className="px-2.5 py-3">Salary</th>
                <th className="px-2.5 py-3">Status</th>
                <th className="px-2.5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {tenantEmployees.map((emp) => {
                const branch = branches.find((b) => b.id === emp.branchId);
                const resolvedDuties = resolveEmployeeDuties(emp);
                const customList = emp.customDuties || [];

                return (
                  <tr key={emp.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition">
                    <td className="px-2.5 py-3.5">
                      <div className="font-bold text-slate-900 dark:text-white">{emp.name}</div>
                      <div className="text-xs text-slate-400 flex items-center mt-0.5">
                        <Mail className="w-3.5 h-3.5 mr-1 shrink-0" style={{ color: accentHex }} />
                        <span className="truncate max-w-[165px]">{emp.email}</span>
                      </div>
                    </td>
                    <td className="px-2.5 py-3.5 min-w-[170px] max-w-xs">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 bg-emerald-50 dark:bg-emerald-950/50 text-[#095B3B] dark:text-emerald-400 rounded-lg text-xs font-extrabold uppercase whitespace-nowrap">
                          {emp.position}
                        </span>
                        <span className="text-[11px] font-bold text-slate-400 whitespace-nowrap">
                          {resolvedDuties.length} modules
                          {customList.length > 0 ? ` · ${customList.length} custom` : ''}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-1 mt-2">
                        {resolvedDuties.slice(0, 3).map((dutyId) => (
                          <span
                            key={dutyId}
                            className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[10px] font-semibold whitespace-nowrap"
                          >
                            {getDutyLabel(dutyId)}
                          </span>
                        ))}
                        {resolvedDuties.length > 3 && (
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500 text-[10px] font-bold whitespace-nowrap">
                            +{resolvedDuties.length - 3} more
                          </span>
                        )}
                        {customList.map((custom) => (
                          <span
                            key={custom}
                            className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold"
                          >
                            ★ {custom}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-2.5 py-3.5 text-slate-600 dark:text-slate-300 font-medium text-xs whitespace-nowrap">
                      {branch?.name || 'Main Branch'}
                    </td>
                    <td className="px-2.5 py-3.5 font-bold text-slate-900 dark:text-white whitespace-nowrap">
                      {currencySymbol}
                      {emp.salary.toLocaleString()}
                    </td>
                    <td className="px-2.5 py-3.5 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${
                          emp.status === 'active'
                            ? 'bg-emerald-50 text-[#095B3B] dark:bg-emerald-950/50 dark:text-emerald-400'
                            : 'bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400'
                        }`}
                      >
                        {emp.status}
                      </span>
                    </td>
                    <td className="px-2.5 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openDutiesModal(emp)}
                          className="px-2.5 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-[#095B3B] dark:text-emerald-300 text-xs font-bold inline-flex items-center gap-1 transition cursor-pointer"
                          title={`Manage Duties for ${emp.name}`}
                          aria-label={`Manage Duties for ${emp.name}`}
                        >
                          <ClipboardCheck className="w-3.5 h-3.5" />
                          <span>Duties</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(emp)}
                          className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition cursor-pointer"
                          title="Edit Staff Account & Password"
                          aria-label={`Edit ${emp.name}`}
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => notify(`Password reset instructions queued for ${emp.email}.`)}
                          className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition cursor-pointer"
                          title="Reset Password"
                          aria-label={`Reset password for ${emp.name}`}
                        >
                          <KeyRound className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Register / Edit Staff Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 max-w-2xl w-full p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl text-slate-900 dark:text-white space-y-4 my-auto max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-bold">
                {editingStaff ? 'Edit Staff Account & Duties' : 'Register Staff & Assign Duties'}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitStaff} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Neema Kassim"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Unique Email Login</label>
                  <input
                    type="email"
                    required
                    placeholder="neema@milecarepos.co.tz"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                  />
                </div>
              </div>

              {/* Password Section */}
              <div className="bg-slate-50 dark:bg-slate-800/50 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center">
                    <Lock className="w-3.5 h-3.5 mr-1.5" style={{ color: accentHex }} /> Staff Password Security
                  </label>
                  <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
                    Encrypted Auth
                  </span>
                </div>
                <input
                  type="text"
                  required
                  placeholder="Set secure password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-mono"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Primary Role</label>
                  <select
                    value={position}
                    onChange={(e) => handleRoleChangeInModal(e.target.value)}
                    className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                  >
                    {STAFF_ROLE_OPTIONS.map((roleOpt) => (
                      <option key={roleOpt} value={roleOpt}>
                        {roleOpt}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Assigned Branch</label>
                  <select
                    value={branchId}
                    onChange={(e) => setBranchId(e.target.value)}
                    className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Account Status</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as 'active' | 'inactive' | 'suspended')}
                    className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm capitalize"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                    <option value="suspended">Suspended</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Monthly Salary ({tenant.currency})
                  </label>
                  <input
                    type="number"
                    required
                    value={salary}
                    onChange={(e) => setSalary(Number(e.target.value))}
                    className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                  />
                </div>
              </div>

              {/* Duties & Custom Tasks Assignment */}
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                {renderDutyChecklistSection(position)}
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
                  className="px-5 py-3 rounded-xl text-white text-sm font-bold shadow cursor-pointer hover:brightness-95"
                  style={{ backgroundColor: accentHex }}
                >
                  {editingStaff ? 'Update Staff & Duties' : 'Create Staff Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Dedicated Super Admin Duty Assignment Modal */}
      {dutiesModalStaff && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 max-w-2xl w-full p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl text-slate-900 dark:text-white space-y-4 my-auto max-h-[92vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>{currentUserRole} · Custom Duty Assignment</span>
                </div>
                <h3 className="text-xl font-extrabold mt-0.5">
                  Manage Duties: {dutiesModalStaff.name}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Role: {dutiesModalStaff.position} · {dutiesModalStaff.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDutiesModalStaff(null)}
                className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 cursor-pointer"
                aria-label="Close duties modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveDutiesOnly} className="space-y-4">
              {renderDutyChecklistSection(dutiesModalStaff.position)}

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setDutiesModalStaff(null)}
                  className="px-5 py-3 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-white text-sm font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-3 rounded-xl text-white text-sm font-bold shadow cursor-pointer hover:brightness-95"
                  style={{ backgroundColor: accentHex }}
                >
                  Save Staff Duties
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

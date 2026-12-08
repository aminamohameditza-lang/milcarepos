import { useState } from 'react';
import { Tenant, Branch, Employee, Language } from '../../types';
import {
  authenticatedSupabaseApiFetch,
  authenticatedSupabaseEdgeFunctionFetch,
  getValidSupabaseAccessToken,
  signOutSupabaseAuth,
} from '../../services/auth';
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
  UserX,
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
  AlertCircle,
  Loader2,
  Sparkles,
  Trash2,
  Activity,
  LogOut,
} from 'lucide-react';
import confetti from 'canvas-confetti';

interface StaffManagementModuleProps {
  tenant: Tenant;
  branches: Branch[];
  employees: Employee[];
  language: Language;
  currentUserId?: string;
  currentUserName?: string;
  currentUserRole?: string;
  currentUserAccountType?: 'super_admin' | 'business_owner' | 'staff';
  accentHex?: string;
  onSaveEmployee: (employee: Employee) => void;
  onDeleteEmployee?: (employeeId: string) => void;
  onRequireReauth?: () => Promise<void> | void;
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
  currentUserId,
  currentUserName = 'Platform Super Admin',
  currentUserRole = 'Super Administrator',
  currentUserAccountType = 'super_admin',
  accentHex = '#095B3B',
  onSaveEmployee,
  onDeleteEmployee,
  onRequireReauth,
}: StaffManagementModuleProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<Employee | null>(null);
  const [dutiesModalStaff, setDutiesModalStaff] = useState<Employee | null>(null);
  const [resetPasswordStaff, setResetPasswordStaff] = useState<Employee | null>(null);
  const [deleteConfirmStaff, setDeleteConfirmStaff] = useState<Employee | null>(null);
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetConfirmPassword, setResetConfirmPassword] = useState('');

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
  const [errorNotice, setErrorNotice] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [modalNeedsReauth, setModalNeedsReauth] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [isDiagOpen, setIsDiagOpen] = useState(false);
  const [diagLoading, setDiagLoading] = useState(false);
  const [diagData, setDiagData] = useState<any>(null);
  const [diagError, setDiagError] = useState<string | null>(null);

  const handleReauthRedirect = async () => {
    setIsModalOpen(false);
    setDutiesModalStaff(null);
    setResetPasswordStaff(null);
    setDeleteConfirmStaff(null);
    if (onRequireReauth) {
      await onRequireReauth();
      return;
    }
    await signOutSupabaseAuth().catch(() => undefined);
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  const handleRunDiagnostics = async () => {
    setIsDiagOpen(true);
    setDiagLoading(true);
    setDiagError(null);
    try {
      const headers: Record<string, string> = {};
      try {
        const tokenRes = await getValidSupabaseAccessToken(false);
        if (tokenRes.ok && tokenRes.accessToken) {
          headers.Authorization = `Bearer ${tokenRes.accessToken}`;
        }
      } catch {
        // Proceed with server-only diagnostics even if client token is missing
      }
      const res = await fetch('/api/staff/debug', { headers });
      const text = await res.text();
      let json: any = null;
      try {
        json = JSON.parse(text);
      } catch {
        json = null;
      }
      if (!json) {
        setDiagError(`Diagnostic request returned HTTP ${res.status}: ${text.slice(0, 300)}`);
      } else {
        setDiagData(json);
      }
    } catch (err) {
      setDiagError(err instanceof Error ? err.message : 'Failed to reach /api/staff/debug');
    } finally {
      setDiagLoading(false);
    }
  };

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
    setErrorNotice(null);
    setStatusNotice(msg);
    setTimeout(() => setStatusNotice(null), 4500);
  };

  const notifyError = (msg: string) => {
    setStatusNotice(null);
    setErrorNotice(msg);
    setTimeout(() => setErrorNotice(null), 6000);
  };

  const readStaffApiResponse = async (
    res: Response
  ): Promise<{ data: Record<string, any>; rawText: string }> => {
    let rawText = '';
    let data: Record<string, any> = {};
    try {
      rawText = await res.text();
      const parsed = JSON.parse(rawText);
      if (parsed && typeof parsed === 'object') {
        data = parsed as Record<string, any>;
      }
    } catch {
      // Non-JSON response
    }
    return { data, rawText };
  };

  const isUuid = (val: string) =>
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);

  const openAddModal = () => {
    setEditingStaff(null);
    setModalError(null);
    setModalNeedsReauth(false);
    setName('');
    setEmail('');
    setPhone('');
    setPosition('Cashier');
    setBranchId(branches[0]?.id || 'b-1');
    setSalary(500000);
    setStatus('active');
    setPassword('');
    setSelectedDuties(getDefaultDutiesForRole('Cashier'));
    setCustomDuties([]);
    setNewCustomDutyInput('');
    setIsModalOpen(true);
  };

  const openEditModal = (emp: Employee) => {
    setEditingStaff(emp);
    setModalError(null);
    setModalNeedsReauth(false);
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
    setModalError(null);
    setModalNeedsReauth(false);
    setDutiesModalStaff(emp);
    setSelectedDuties(resolveEmployeeDuties(emp));
    setCustomDuties(emp.customDuties || []);
    setNewCustomDutyInput('');
  };

  const openResetPasswordModal = (emp: Employee) => {
    setModalError(null);
    setModalNeedsReauth(false);
    setResetPasswordStaff(emp);
    setResetNewPassword('');
    setResetConfirmPassword('');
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
    if (isSubmitting) return;
    setModalError(null);
    setModalNeedsReauth(false);

    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    if (cleanName.length < 2 || !cleanEmail) {
      setModalError('Staff full name and valid email address are required.');
      return;
    }

    const resolvedDuties =
      selectedDuties.length > 0 ? selectedDuties : getDefaultDutiesForRole(position);

    const emp: Employee = {
      id: editingStaff ? editingStaff.id : '',
      tenantId: tenant.id,
      branchId,
      name: cleanName,
      email: cleanEmail,
      phone: phone.trim() || '+255 700 111 222',
      position,
      salary: Number(salary),
      status,
      joinedDate: editingStaff
        ? editingStaff.joinedDate
        : new Date().toISOString().split('T')[0],
      duties: resolvedDuties,
      customDuties,
      assignedBy: currentUserName,
      dutiesUpdatedAt: new Date().toISOString(),
    };

    setIsSubmitting(true);
    try {
      if (!editingStaff) {
        if (!password || password.length < 6) {
          setModalError('Staff password must be at least 6 characters.');
          return;
        }

        const createPayload = {
          branchId,
          fullName: emp.name,
          email: emp.email,
          password,
          phone: emp.phone,
          role: emp.position,
          salary: emp.salary,
          accountStatus: emp.status,
          permissions: emp.duties,
          customDuties: emp.customDuties,
          assignedBy: currentUserName,
        };

        const primaryResult = await authenticatedSupabaseApiFetch('/api/staff/create', {
          method: 'POST',
          body: JSON.stringify(createPayload),
        });

        if (primaryResult.tokenError || !primaryResult.response) {
          if (primaryResult.requiresReauth) {
            setModalNeedsReauth(true);
          }
          setModalError(
            primaryResult.tokenError ||
              'Your Super Administrator session token could not be verified. Please sign in again before managing staff accounts.'
          );
          return;
        }

        let activeResponse = primaryResult.response;

        // If Vercel/local server route is unavailable or missing server secret (404/503),
        // seamlessly delegate to the deployed Supabase Edge Function with the refreshed admin JWT.
        if (activeResponse.status === 404 || activeResponse.status === 503) {
          try {
            const edgeResult = await authenticatedSupabaseEdgeFunctionFetch(
              'create-staff-user',
              createPayload
            );
            if (edgeResult.tokenError) {
              if (edgeResult.requiresReauth) {
                setModalNeedsReauth(true);
              }
              setModalError(edgeResult.tokenError);
              return;
            }
            if (
              edgeResult.response &&
              (edgeResult.response.ok ||
                (edgeResult.response.status !== 404 && edgeResult.response.status !== 503))
            ) {
              activeResponse = edgeResult.response;
            }
          } catch {
            // Retain primary server response error details below
          }
        }

        const { data, rawText } = await readStaffApiResponse(activeResponse);
        const createdUserId = data.userId || data.user?.id;
        if (!activeResponse.ok || !data.ok || !createdUserId) {
          if (
            activeResponse.status === 401 ||
            data.code === 'session_not_found' ||
            data.code === 'project_mismatch' ||
            data.code === 'token_expired' ||
            data.code === 'missing_token'
          ) {
            setModalNeedsReauth(true);
          }
          const rawServerMsg =
            data.error ||
            data.message ||
            data.msg ||
            data.error_description ||
            (rawText && !rawText.trim().startsWith('<') ? rawText.slice(0, 300).trim() : '');

          const formattedError = rawServerMsg
            ? `${rawServerMsg} (HTTP ${activeResponse.status})`
            : `Failed to create Supabase Auth account (HTTP ${activeResponse.status}). Server returned an unexpected error.`;

          setModalError(formattedError);
          return;
        }

        emp.id = createdUserId;
        if (data.role) {
          emp.position = data.role;
        }
      } else if (isUuid(editingStaff.id)) {
        const updateResult = await authenticatedSupabaseApiFetch('/api/staff/update', {
          method: 'POST',
          body: JSON.stringify({
            userId: editingStaff.id,
            fullName: emp.name,
            phone: emp.phone,
            role: emp.position,
            branchId,
            salary: emp.salary,
            accountStatus: emp.status,
            permissions: emp.duties,
            customDuties: emp.customDuties,
            assignedBy: currentUserName,
          }),
        });

        if (updateResult.tokenError || !updateResult.response) {
          if (updateResult.requiresReauth) {
            setModalNeedsReauth(true);
          }
          setModalError(
            updateResult.tokenError ||
              'Your Super Administrator session token could not be verified. Please sign in again.'
          );
          return;
        }

        const res = updateResult.response;
        const { data, rawText } = await readStaffApiResponse(res);
        if (!res.ok || !data.ok) {
          if (res.status === 401) {
            setModalNeedsReauth(true);
          }
          const rawMsg =
            data.error ||
            data.message ||
            data.msg ||
            (rawText && !rawText.trim().startsWith('<') ? rawText.slice(0, 300) : '');
          setModalError(rawMsg ? `${rawMsg} (HTTP ${res.status})` : `Failed to update staff account (HTTP ${res.status}).`);
          return;
        }
        if (data.role) {
          emp.position = data.role;
        }
      }

      onSaveEmployee(emp);
      confetti({ particleCount: 90, spread: 70, origin: { y: 0.6 } });
      setIsModalOpen(false);
      notify(
        editingStaff
          ? `Updated account and ${emp.duties?.length || 0} assigned duties for ${emp.name}.`
          : `Created ${emp.name} (${emp.position}) in Supabase Auth (UUID: ${emp.id.slice(0, 8)}...) with ${emp.duties?.length || 0} duties.`
      );
    } catch (err) {
      setModalError(
        err instanceof Error
          ? err.message
          : 'Network error communicating with staff management API.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveDutiesOnly = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dutiesModalStaff || isSubmitting) return;
    setModalError(null);

    const nextDuties =
      selectedDuties.length > 0
        ? selectedDuties
        : getDefaultDutiesForRole(dutiesModalStaff.position);

    const updated: Employee = {
      ...dutiesModalStaff,
      duties: nextDuties,
      customDuties,
      assignedBy: currentUserName,
      dutiesUpdatedAt: new Date().toISOString(),
    };

    setIsSubmitting(true);
    try {
      if (isUuid(dutiesModalStaff.id)) {
        const updateResult = await authenticatedSupabaseApiFetch('/api/staff/update', {
          method: 'POST',
          body: JSON.stringify({
            userId: dutiesModalStaff.id,
            permissions: nextDuties,
            customDuties,
            assignedBy: currentUserName,
          }),
        });
        if (updateResult.tokenError || !updateResult.response) {
          setModalError(updateResult.tokenError || 'Session token missing or expired. Please sign in again.');
          return;
        }
        const res = updateResult.response;
        const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
        if (!res.ok || !data.ok) {
          setModalError(data.error || `Failed to save permissions (HTTP ${res.status}).`);
          return;
        }
      }

      onSaveEmployee(updated);
      confetti({ particleCount: 75, spread: 60, origin: { y: 0.6 } });
      setDutiesModalStaff(null);
      notify(
        `Saved ${updated.duties?.length || 0} module duties and ${customDuties.length} custom duties for ${updated.name}.`
      );
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Failed to update staff duties.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleStaffStatus = async (emp: Employee) => {
    if (actionLoadingId) return;
    const nextStatus: 'active' | 'inactive' =
      emp.status === 'active' ? 'inactive' : 'active';

    setActionLoadingId(emp.id);
    try {
      if (isUuid(emp.id)) {
        const statusResult = await authenticatedSupabaseApiFetch('/api/staff/deactivate', {
          method: 'POST',
          body: JSON.stringify({
            userId: emp.id,
            accountStatus: nextStatus,
          }),
        });
        if (statusResult.tokenError || !statusResult.response) {
          notifyError(statusResult.tokenError || 'Session token missing or expired. Please sign in again.');
          return;
        }
        const res = statusResult.response;
        const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
        if (!res.ok || !data.ok) {
          notifyError(data.error || `Failed to update status for ${emp.name} (HTTP ${res.status}).`);
          return;
        }
      }

      onSaveEmployee({ ...emp, status: nextStatus });
      notify(
        nextStatus === 'active'
          ? `Reactivated ${emp.name} (${emp.email}).`
          : `Deactivated ${emp.name} (${emp.email}) in Supabase Auth and database.`
      );
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Failed to update staff status.');
    } finally {
      setActionLoadingId(null);
    }
  };

  const openDeleteConfirmModal = (emp: Employee) => {
    setModalError(null);
    setDeleteConfirmStaff(emp);
  };

  const handleConfirmDeleteStaff = async () => {
    if (!deleteConfirmStaff || isSubmitting) return;
    setModalError(null);

    if (currentUserId && deleteConfirmStaff.id === currentUserId) {
      setModalError('You cannot delete your own Super Administrator account.');
      return;
    }

    setIsSubmitting(true);
    try {
      if (isUuid(deleteConfirmStaff.id)) {
        const deleteResult = await authenticatedSupabaseApiFetch('/api/staff/delete', {
          method: 'POST',
          body: JSON.stringify({ userId: deleteConfirmStaff.id }),
        });
        if (deleteResult.tokenError || !deleteResult.response) {
          setModalError(
            deleteResult.tokenError || 'Session token missing or expired. Please sign in again before deleting staff.'
          );
          return;
        }

        const res = deleteResult.response;
        const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
        if (!res.ok || !data.ok) {
          setModalError(data.error || `Failed to delete staff account (HTTP ${res.status}).`);
          return;
        }
      }

      const deletedName = deleteConfirmStaff.name;
      const deletedEmail = deleteConfirmStaff.email;
      onDeleteEmployee?.(deleteConfirmStaff.id);
      setDeleteConfirmStaff(null);
      notify(`Deleted staff account ${deletedName} (${deletedEmail}).`);
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : 'Network error communicating with staff deletion API.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmitResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetPasswordStaff || isSubmitting) return;
    setModalError(null);

    if (resetNewPassword.length < 6) {
      setModalError('New password must be at least 6 characters.');
      return;
    }
    if (resetNewPassword !== resetConfirmPassword) {
      setModalError('Passwords do not match.');
      return;
    }

    if (!isUuid(resetPasswordStaff.id)) {
      setModalError(
        'This legacy demo staff record does not have a real Supabase Auth UUID. Create a new staff account to enable Supabase Auth password management.'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const resetResult = await authenticatedSupabaseApiFetch('/api/staff/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          userId: resetPasswordStaff.id,
          newPassword: resetNewPassword,
        }),
      });
      if (resetResult.tokenError || !resetResult.response) {
        setModalError(resetResult.tokenError || 'Session token missing or expired. Please sign in again.');
        return;
      }

      const res = resetResult.response;
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setModalError(data.error || `Failed to reset password (HTTP ${res.status}).`);
        return;
      }

      const targetName = resetPasswordStaff.name;
      setResetPasswordStaff(null);
      setResetNewPassword('');
      setResetConfirmPassword('');
      notify(`Updated Supabase Auth password for ${targetName}.`);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Failed to reset password.');
    } finally {
      setIsSubmitting(false);
    }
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

        <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={handleRunDiagnostics}
            className="px-3.5 py-2.5 rounded-2xl font-bold text-xs sm:text-sm flex items-center border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 shadow-sm hover:bg-slate-50 dark:hover:bg-slate-700/80 transition cursor-pointer"
            title="Perform a diagnostic ping to Supabase Admin API and inspect credentials"
          >
            <Activity className="w-4 h-4 mr-1.5 text-blue-500 shrink-0" />
            <span>Supabase Diagnostics</span>
          </button>

          <button
            type="button"
            onClick={openAddModal}
            className="text-white px-4 py-2.5 rounded-2xl font-bold text-sm flex items-center shadow-sm hover:brightness-95 transition cursor-pointer shrink-0"
            style={{ backgroundColor: accentHex }}
          >
            <Plus className="w-4 h-4 mr-1.5" /> Register New Staff
          </button>
        </div>
      </div>

      {/* Live Inline Status & Error Notices */}
      {statusNotice && (
        <div
          role="status"
          className="flex items-center gap-2 px-4 py-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-[#095B3B] dark:text-emerald-300 text-xs sm:text-sm font-semibold"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusNotice}</span>
        </div>
      )}

      {errorNotice && (
        <div
          role="alert"
          className="flex items-center gap-2 px-4 py-3 rounded-2xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs sm:text-sm font-semibold"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorNotice}</span>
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
                          onClick={() => openResetPasswordModal(emp)}
                          className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition cursor-pointer"
                          title="Reset Password in Supabase Auth"
                          aria-label={`Reset password for ${emp.name}`}
                        >
                          <KeyRound className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={actionLoadingId === emp.id}
                          onClick={() => handleToggleStaffStatus(emp)}
                          className={`p-1.5 rounded-lg transition cursor-pointer disabled:opacity-50 ${
                            emp.status === 'active'
                              ? 'bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 text-rose-600 dark:text-rose-400'
                              : 'bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 text-emerald-700 dark:text-emerald-300'
                          }`}
                          title={emp.status === 'active' ? 'Deactivate Staff Account' : 'Reactivate Staff Account'}
                          aria-label={
                            emp.status === 'active'
                              ? `Deactivate ${emp.name}`
                              : `Reactivate ${emp.name}`
                          }
                        >
                          {actionLoadingId === emp.id ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : emp.status === 'active' ? (
                            <UserX className="w-4 h-4" />
                          ) : (
                            <UserCheck className="w-4 h-4" />
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={actionLoadingId === emp.id || (Boolean(currentUserId) && emp.id === currentUserId)}
                          onClick={() => openDeleteConfirmModal(emp)}
                          className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-600 dark:text-rose-400 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                          title={
                            currentUserId && emp.id === currentUserId
                              ? 'Cannot delete your own active account'
                              : `Delete ${emp.name}`
                          }
                          aria-label={`Delete ${emp.name}`}
                        >
                          <Trash2 className="w-4 h-4" />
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
              {modalError && (
                <div
                  role="alert"
                  className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold space-y-2"
                >
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span className="flex-1">{modalError}</span>
                  </div>
                  <div className="pt-1 flex flex-wrap items-center gap-2">
                    {modalNeedsReauth && (
                      <button
                        type="button"
                        onClick={handleReauthRedirect}
                        className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-rose-600 hover:bg-rose-700 text-white transition cursor-pointer flex items-center gap-1.5"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Sign Out &amp; Sign In Again</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleRunDiagnostics}
                      className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-rose-100 hover:bg-rose-200 dark:bg-rose-900/60 dark:hover:bg-rose-800 text-rose-800 dark:text-rose-200 transition cursor-pointer flex items-center gap-1.5"
                    >
                      <Activity className="w-3.5 h-3.5" />
                      <span>Run Supabase Diagnostics (/api/staff/debug)</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    disabled={isSubmitting}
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
                    disabled={isSubmitting || Boolean(editingStaff)}
                    placeholder="neema@milecarepos.co.tz"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Phone Number</label>
                  <input
                    type="tel"
                    disabled={isSubmitting}
                    placeholder="+255 712 000 111"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                  />
                </div>
              </div>

              {/* Password Section (initial account creation only; edits use Reset Password) */}
              {!editingStaff && (
                <div className="bg-slate-50 dark:bg-slate-800/50 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center">
                      <Lock className="w-3.5 h-3.5 mr-1.5" style={{ color: accentHex }} /> Staff Login Password
                    </label>
                    <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
                      Supabase Auth Account
                    </span>
                  </div>
                  <input
                    type="text"
                    required
                    minLength={6}
                    disabled={isSubmitting}
                    placeholder="Minimum 6 characters"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-mono"
                  />
                </div>
              )}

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
                  disabled={isSubmitting}
                  onClick={() => setIsModalOpen(false)}
                  className="px-5 py-3 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-white text-sm font-medium cursor-pointer disabled:opacity-60"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-3 rounded-xl text-white text-sm font-bold shadow cursor-pointer hover:brightness-95 flex items-center gap-2 disabled:opacity-60"
                  style={{ backgroundColor: accentHex }}
                >
                  {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    {isSubmitting
                      ? editingStaff
                        ? 'Saving Updates...'
                        : 'Creating Auth User...'
                      : editingStaff
                      ? 'Update Staff & Duties'
                      : 'Create Staff Account'}
                  </span>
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
              {modalError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{modalError}</span>
                </div>
              )}

              {renderDutyChecklistSection(dutiesModalStaff.position)}

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setDutiesModalStaff(null)}
                  className="px-5 py-3 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-white text-sm font-medium cursor-pointer disabled:opacity-60"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-3 rounded-xl text-white text-sm font-bold shadow cursor-pointer hover:brightness-95 flex items-center gap-2 disabled:opacity-60"
                  style={{ backgroundColor: accentHex }}
                >
                  {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{isSubmitting ? 'Saving...' : 'Save Staff Duties'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reset Staff Password Modal */}
      {resetPasswordStaff && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 max-w-md w-full p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl text-slate-900 dark:text-white space-y-4 my-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-extrabold flex items-center gap-2">
                  <KeyRound className="w-4 h-4" style={{ color: accentHex }} />
                  <span>Reset Staff Password</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {resetPasswordStaff.name} · {resetPasswordStaff.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setResetPasswordStaff(null)}
                className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 cursor-pointer"
                aria-label="Close password reset modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitResetPassword} className="space-y-4">
              {modalError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{modalError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  New Password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  disabled={isSubmitting}
                  placeholder="Minimum 6 characters"
                  value={resetNewPassword}
                  onChange={(e) => setResetNewPassword(e.target.value)}
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  Confirm New Password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  disabled={isSubmitting}
                  placeholder="Re-enter new password"
                  value={resetConfirmPassword}
                  onChange={(e) => setResetConfirmPassword(e.target.value)}
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setResetPasswordStaff(null)}
                  className="px-4 py-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-white text-sm font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2.5 rounded-xl text-white text-sm font-bold shadow cursor-pointer hover:brightness-95 flex items-center gap-2 disabled:opacity-60"
                  style={{ backgroundColor: accentHex }}
                >
                  {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{isSubmitting ? 'Updating...' : 'Update Password'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Staff Confirmation Modal */}
      {deleteConfirmStaff && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label={`Delete staff ${deleteConfirmStaff.name}`}
        >
          <div className="bg-white dark:bg-slate-900 max-w-md w-full p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl text-slate-900 dark:text-white space-y-4 my-auto">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-extrabold">Delete Staff Account</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {deleteConfirmStaff.name} · {deleteConfirmStaff.position}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setDeleteConfirmStaff(null)}
                className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 cursor-pointer"
                aria-label="Close delete staff modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {modalError && (
              <div
                role="alert"
                className="flex items-start gap-2 px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{modalError}</span>
              </div>
            )}

            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Are you sure you want to permanently delete{' '}
              <span className="font-bold text-slate-900 dark:text-white">{deleteConfirmStaff.name}</span>{' '}
              (<span className="font-mono text-xs">{deleteConfirmStaff.email}</span>)? This removes their
              staff record and revokes their authentication login immediately.
            </p>

            <div className="flex justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setDeleteConfirmStaff(null)}
                className="px-4 py-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-white text-sm font-medium cursor-pointer disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleConfirmDeleteStaff}
                className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold shadow cursor-pointer flex items-center gap-2 disabled:opacity-60"
              >
                {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{isSubmitting ? 'Deleting...' : 'Delete Staff'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Supabase Admin API Diagnostics Modal */}
      {isDiagOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Supabase Admin API Diagnostics"
        >
          <div className="bg-white dark:bg-slate-900 max-w-2xl w-full p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl text-slate-900 dark:text-white space-y-5 my-auto max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                  <Activity className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-extrabold flex items-center gap-2">
                    <span>Supabase Admin API Diagnostics</span>
                    <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      /api/staff/debug
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Live server-side ping using SUPABASE_SERVICE_ROLE_KEY without leaking credentials.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsDiagOpen(false)}
                className="p-1 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-white transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {diagLoading && (
              <div className="p-8 text-center space-y-3">
                <Loader2 className="w-8 h-8 animate-spin mx-auto text-blue-600" />
                <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                  Performing diagnostic ping to Supabase Admin API and database...
                </p>
              </div>
            )}

            {!diagLoading && diagError && (
              <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 space-y-2 text-xs">
                <div className="font-bold text-sm flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>Diagnostic Request Failed</span>
                </div>
                <p className="font-mono">{diagError}</p>
                <button
                  type="button"
                  onClick={handleRunDiagnostics}
                  className="px-3 py-1.5 rounded-xl bg-rose-600 text-white font-bold text-xs mt-2 cursor-pointer hover:bg-rose-700"
                >
                  Retry Diagnostic Ping
                </button>
              </div>
            )}

            {!diagLoading && diagData && (
              <div className="space-y-4 text-xs">
                {/* Verdict Card */}
                <div
                  className={`p-4 rounded-2xl border ${
                    diagData.verdict?.status === 'READY'
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                      : diagData.verdict?.status === 'WARNING'
                      ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
                      : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="font-extrabold text-sm uppercase tracking-wider">
                      Verdict: {diagData.verdict?.status || 'UNKNOWN'}
                    </span>
                    <span className="text-[11px] opacity-75 font-mono">
                      {diagData.runtime || 'node'}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed font-medium">
                    {diagData.verdict?.summary}
                  </p>

                  {diagData.verdict?.actionableSteps && diagData.verdict.actionableSteps.length > 0 && (
                    <div className="mt-3 pt-3 border-t border-current/15 space-y-1.5">
                      <div className="font-bold text-[11px] uppercase tracking-wider">Actionable Steps to Fix:</div>
                      <ul className="list-disc list-inside space-y-1">
                        {diagData.verdict.actionableSteps.map((step: string, idx: number) => (
                          <li key={idx} className="leading-snug">{step}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {/* Configuration Details Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 space-y-1.5">
                    <div className="font-bold text-slate-700 dark:text-slate-200 flex items-center justify-between">
                      <span>Supabase Project URL</span>
                      {diagData.config?.supabaseUrlConfigured ? (
                        <span className="text-emerald-600 dark:text-emerald-400 font-bold">✓ Configured</span>
                      ) : (
                        <span className="text-rose-600 dark:text-rose-400 font-bold">✗ Missing</span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono break-all">
                      Host: {diagData.config?.supabaseUrlHost || 'Not Set'}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Source: {diagData.config?.urlSource || 'N/A'}
                    </div>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 space-y-1.5">
                    <div className="font-bold text-slate-700 dark:text-slate-200 flex items-center justify-between">
                      <span>Service Role Key</span>
                      {diagData.config?.serviceRoleKeyConfigured ? (
                        <span className="text-emerald-600 dark:text-emerald-400 font-bold">✓ Configured</span>
                      ) : (
                        <span className="text-rose-600 dark:text-rose-400 font-bold">✗ Missing</span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Type:{' '}
                      <span
                        className={`font-mono font-bold ${
                          diagData.config?.serviceRoleKeyFormat === 'jwt_anon' ||
                          diagData.config?.serviceRoleKeyFormat === 'sb_publishable'
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {diagData.config?.serviceRoleKeyFormat}
                        {diagData.config?.serviceRoleKeyFormat === 'jwt_anon' && ' (WRONG: Anon Key!)'}
                        {diagData.config?.serviceRoleKeyFormat === 'sb_publishable' && ' (WRONG: Publishable Key!)'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono">
                      Prefix: {diagData.config?.serviceRoleKeyPrefix || 'none'} (len: {diagData.config?.serviceRoleKeyLength || 0})
                    </div>
                  </div>
                </div>

                {/* Auth Admin Ping & Latency */}
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 space-y-1.5">
                  <div className="font-bold text-slate-700 dark:text-slate-200 flex items-center justify-between">
                    <span>Supabase Auth Admin API (listUsers sample)</span>
                    {diagData.supabaseAdminAuthPing?.ok ? (
                      <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                        ✓ Operational ({diagData.supabaseAdminAuthPing.latencyMs}ms)
                      </span>
                    ) : (
                      <span className="text-rose-600 dark:text-rose-400 font-bold">
                        ✗ Failed ({diagData.supabaseAdminAuthPing?.status || 500})
                      </span>
                    )}
                  </div>
                  {diagData.supabaseAdminAuthPing?.error && (
                    <div className="text-rose-600 dark:text-rose-400 font-mono text-[11px] bg-rose-50 dark:bg-rose-950/40 p-2 rounded-lg">
                      {diagData.supabaseAdminAuthPing.error}
                    </div>
                  )}
                  {diagData.supabaseAdminAuthPing?.callerTokenCheck && (
                    <div className="pt-2 mt-2 border-t border-slate-200/70 dark:border-slate-700/60 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="font-semibold text-slate-600 dark:text-slate-300">
                        Active Session Token Check
                      </span>
                      {!diagData.supabaseAdminAuthPing.callerTokenCheck.tokenProvided ? (
                        <span className="text-amber-600 dark:text-amber-400 font-semibold">
                          No active browser session token found
                        </span>
                      ) : diagData.supabaseAdminAuthPing.callerTokenCheck.verified ? (
                        <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                          ✓ Verified ({diagData.supabaseAdminAuthPing.callerTokenCheck.alg || 'JWT'},{' '}
                          {diagData.supabaseAdminAuthPing.callerTokenCheck.verificationMethod})
                        </span>
                      ) : (
                        <span className="text-rose-600 dark:text-rose-400 font-bold">
                          ✗ {diagData.supabaseAdminAuthPing.callerTokenCheck.errorCode || 'rejected'}:{' '}
                          {diagData.supabaseAdminAuthPing.callerTokenCheck.error}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Database Tables Ping */}
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 space-y-2">
                  <div className="font-bold text-slate-700 dark:text-slate-200">
                    Database Tables Connectivity ({diagData.databaseTablesPing?.latencyMs || 0}ms)
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {diagData.databaseTablesPing?.tables &&
                      Object.entries(diagData.databaseTablesPing.tables).map(
                        ([tableName, info]: [string, any]) => (
                          <div
                            key={tableName}
                            className={`p-2 rounded-xl border text-[11px] ${
                              info.exists
                                ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-300'
                                : 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/60 text-rose-800 dark:text-rose-300'
                            }`}
                          >
                            <div className="font-mono font-bold truncate">{tableName}</div>
                            <div className="text-[10px] opacity-80">
                              {info.exists ? `${info.count ?? 0} rows` : 'Missing'}
                            </div>
                          </div>
                        )
                      )}
                  </div>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={handleRunDiagnostics}
                disabled={diagLoading}
                className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-white text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-700/80 transition cursor-pointer flex items-center gap-1.5"
              >
                <Activity className="w-3.5 h-3.5 text-blue-500" />
                <span>Re-run Diagnostics</span>
              </button>
              <button
                type="button"
                onClick={() => setIsDiagOpen(false)}
                className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100 text-xs font-bold transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

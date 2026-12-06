import { useState } from 'react';
import { Tenant, Language } from '../../types';
import { translations } from '../../i18n/translations';
import { ShieldCheck, Search, Filter, AlertTriangle, CheckCircle, Clock } from 'lucide-react';

interface AuditLogsModuleProps {
  tenant: Tenant;
  language: Language;
}

interface AuditLogEntry {
  id: string;
  timestamp: string;
  user: string;
  role: string;
  action: string;
  module: string;
  status: 'success' | 'warning' | 'denied';
  ipAddress: string;
}

export function AuditLogsModule({ tenant, language }: AuditLogsModuleProps) {
  const t = translations[language];

  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('all');

  // Sample audit logs enforcing RLS and security events
  const [logs] = useState<AuditLogEntry[]>([
    {
      id: 'log-101',
      timestamp: new Date(Date.now() - 1000 * 60 * 12).toISOString(),
      user: 'Neema Kassim',
      role: 'Cashier',
      action: 'Completed Quick Sale (POS)',
      module: 'POS / Sales',
      status: 'success',
      ipAddress: '192.168.1.45'
    },
    {
      id: 'log-102',
      timestamp: new Date(Date.now() - 1000 * 60 * 45).toISOString(),
      user: 'Neema Kassim',
      role: 'Cashier',
      action: 'Attempted to access Financial P&L Statement',
      module: 'Finance',
      status: 'denied',
      ipAddress: '192.168.1.45'
    },
    {
      id: 'log-103',
      timestamp: new Date(Date.now() - 1000 * 60 * 120).toISOString(),
      user: 'Juma Ally',
      role: 'Store Keeper',
      action: 'Stock adjustment (Mchele wa Mbeya)',
      module: 'Inventory',
      status: 'success',
      ipAddress: '192.168.1.22'
    },
    {
      id: 'log-104',
      timestamp: new Date(Date.now() - 1000 * 60 * 300).toISOString(),
      user: 'AMINA MOHAMEDI',
      role: 'Super Administrator',
      action: 'Updated staff role permissions (Cashier restrictions)',
      module: 'Staff & RBAC',
      status: 'success',
      ipAddress: '192.168.1.10'
    }
  ]);

  const filteredLogs = logs.filter(l => {
    const matchSearch = l.user.toLowerCase().includes(searchQuery.toLowerCase()) || l.action.toLowerCase().includes(searchQuery.toLowerCase());
    const matchStatus = filterStatus === 'all' || l.status === filterStatus;
    return matchSearch && matchStatus;
  });

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center">
            <ShieldCheck className="w-5 h-5 mr-2 text-[#0d6b43]" /> Staff Activity Monitoring & Audit Logs
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5">
            Real-time security audit trails enforcing RLS, RBAC permission checks, and data privacy.
          </p>
        </div>
        <div className="flex items-center space-x-3 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search className="absolute left-3.5 top-3 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search audit logs..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none"
            />
          </div>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
          >
            <option value="all">All Events</option>
            <option value="success">Success</option>
            <option value="denied">Access Denied</option>
          </select>
        </div>
      </div>

      {/* Audit Logs Table */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400 uppercase text-[11px]">
              <tr>
                <th className="p-4">Timestamp</th>
                <th className="p-4">Staff Member & Role</th>
                <th className="p-4">Action Performed</th>
                <th className="p-4">Module</th>
                <th className="p-4">IP Address</th>
                <th className="p-4 text-right">Security Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredLogs.map(log => (
                <tr key={log.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition">
                  <td className="p-4 text-xs font-mono text-slate-500 flex items-center">
                    <Clock className="w-3.5 h-3.5 mr-1 text-[#0d6b43]" />
                    {new Date(log.timestamp).toLocaleTimeString()}
                  </td>
                  <td className="p-4">
                    <div className="font-bold text-slate-900 dark:text-white">{log.user}</div>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-50 text-[#0d6b43] font-bold uppercase">
                      {log.role}
                    </span>
                  </td>
                  <td className="p-4 text-slate-700 dark:text-slate-300 font-medium">
                    {log.action}
                  </td>
                  <td className="p-4">
                    <span className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs font-semibold">
                      {log.module}
                    </span>
                  </td>
                  <td className="p-4 text-xs font-mono text-slate-400">
                    {log.ipAddress}
                  </td>
                  <td className="p-4 text-right">
                    {log.status === 'success' ? (
                      <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-[#0d6b43] dark:bg-emerald-950/50 dark:text-emerald-400">
                        <CheckCircle className="w-3.5 h-3.5 mr-1" /> Authorized
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400">
                        <AlertTriangle className="w-3.5 h-3.5 mr-1" /> Denied (RBAC)
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

    </div>
  );
}

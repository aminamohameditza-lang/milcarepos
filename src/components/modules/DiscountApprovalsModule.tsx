import { useState } from 'react';
import {
  Tenant,
  Branch,
  Customer,
  Product,
  DiscountRequest,
  PromoCode,
  DiscountPolicy,
  Language,
} from '../../types';
import {
  computeDiscountPreview,
  evaluateDiscountPolicy,
  summarizeDiscountRequests,
} from '../../utils/discountApprovals';
import {
  Percent,
  Plus,
  CheckCircle2,
  XCircle,
  Clock,
  ShieldAlert,
  Tag,
  SlidersHorizontal,
  Search,
  Copy,
  Check,
  Edit3,
  Power,
  X,
} from 'lucide-react';
import confetti from 'canvas-confetti';

interface DiscountApprovalsModuleProps {
  tenant: Tenant;
  branches: Branch[];
  customers: Customer[];
  products: Product[];
  discountRequests: DiscountRequest[];
  promoCodes: PromoCode[];
  discountPolicy: DiscountPolicy;
  currentBranchId: string;
  reviewerName: string;
  accentHex?: string;
  language: Language;
  onSaveRequest: (request: DiscountRequest) => void;
  onSavePromoCode: (promo: PromoCode) => void;
  onSavePolicy: (policy: DiscountPolicy) => void;
}

export function DiscountApprovalsModule({
  tenant,
  branches,
  customers,
  products,
  discountRequests,
  promoCodes,
  discountPolicy,
  currentBranchId,
  reviewerName,
  accentHex = '#095B3B',
  onSaveRequest,
  onSavePromoCode,
  onSavePolicy,
}: DiscountApprovalsModuleProps) {
  const [subTab, setSubTab] = useState<'requests' | 'promos' | 'policy'>('requests');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);

  // Review counter-offer / rejection inline state
  const [reviewingRequest, setReviewingRequest] = useState<DiscountRequest | null>(null);
  const [reviewMode, setReviewMode] = useState<'adjust' | 'reject'>('adjust');
  const [adjustedPercent, setAdjustedPercent] = useState(5);
  const [reviewNote, setReviewNote] = useState('');

  // New discount request modal
  const [isRequestModalOpen, setIsRequestModalOpen] = useState(false);
  const [reqCustomer, setReqCustomer] = useState('Walk-in Customer');
  const [reqScope, setReqScope] = useState('');
  const [reqOriginalAmount, setReqOriginalAmount] = useState(100000);
  const [reqCostBasis, setReqCostBasis] = useState(75000);
  const [reqDiscountType, setReqDiscountType] = useState<'percentage' | 'fixed'>('percentage');
  const [reqDiscountValue, setReqDiscountValue] = useState(10);
  const [reqReason, setReqReason] = useState('');

  // New promo code modal
  const [isPromoModalOpen, setIsPromoModalOpen] = useState(false);
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [promoDesc, setPromoDesc] = useState('');
  const [promoType, setPromoType] = useState<'percentage' | 'fixed'>('percentage');
  const [promoValue, setPromoValue] = useState(10);
  const [promoMinSpend, setPromoMinSpend] = useState(25000);
  const [promoMaxUses, setPromoMaxUses] = useState(100);
  const [promoExpires, setPromoExpires] = useState('2026-12-31');

  // Policy draft
  const [policyDraft, setPolicyDraft] = useState<DiscountPolicy>(discountPolicy);

  const currencySymbol = tenant.currency === 'TZS' ? 'TSh ' : tenant.currency === 'KES' ? 'KES ' : '$';

  const notify = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  const branchFilteredRequests = discountRequests.filter((r) =>
    currentBranchId === 'all' ? true : r.branchId === currentBranchId
  );

  const visibleRequests = branchFilteredRequests.filter((r) => {
    const matchStatus = statusFilter === 'all' || r.status === statusFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchSearch =
      !q ||
      r.id.toLowerCase().includes(q) ||
      r.customerName.toLowerCase().includes(q) ||
      r.requestedBy.toLowerCase().includes(q) ||
      r.productOrScope.toLowerCase().includes(q) ||
      r.reason.toLowerCase().includes(q);
    return matchStatus && matchSearch;
  });

  const summary = summarizeDiscountRequests(branchFilteredRequests);

  const preview = computeDiscountPreview(
    reqOriginalAmount,
    reqDiscountType,
    reqDiscountValue,
    reqCostBasis
  );
  const policyEval = evaluateDiscountPolicy(
    preview.discountPercent,
    preview.projectedMarginPercent,
    discountPolicy
  );

  const handleApproveDirect = (req: DiscountRequest) => {
    const updated: DiscountRequest = {
      ...req,
      status: 'approved',
      reviewedBy: reviewerName,
      reviewNote: 'Approved as requested',
      reviewedAt: new Date().toISOString(),
    };
    onSaveRequest(updated);
    confetti({ particleCount: 70, spread: 60, origin: { y: 0.6 } });
    notify(`Approved discount ${req.id} (${req.discountPercent}%)`);
  };

  const handleOpenReview = (req: DiscountRequest, mode: 'adjust' | 'reject') => {
    setReviewingRequest(req);
    setReviewMode(mode);
    setAdjustedPercent(Math.min(req.discountPercent, discountPolicy.managerMaxPercent));
    setReviewNote('');
  };

  const handleConfirmReview = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewingRequest) return;

    if (reviewMode === 'adjust') {
      const recalc = computeDiscountPreview(
        reviewingRequest.originalAmount,
        'percentage',
        adjustedPercent,
        reviewingRequest.costBasis
      );
      onSaveRequest({
        ...reviewingRequest,
        discountType: 'percentage',
        discountValue: adjustedPercent,
        discountAmount: recalc.discountAmount,
        finalAmount: recalc.finalAmount,
        discountPercent: recalc.discountPercent,
        status: 'approved',
        reviewedBy: reviewerName,
        reviewNote: reviewNote.trim() || `Adjusted to ${adjustedPercent}% and approved`,
        reviewedAt: new Date().toISOString(),
      });
      notify(`Adjusted & approved ${reviewingRequest.id} at ${adjustedPercent}%`);
    } else {
      onSaveRequest({
        ...reviewingRequest,
        status: 'rejected',
        reviewedBy: reviewerName,
        reviewNote: reviewNote.trim() || 'Exceeds discount policy allowance',
        reviewedAt: new Date().toISOString(),
      });
      notify(`Rejected discount request ${reviewingRequest.id}`);
    }
    setReviewingRequest(null);
  };

  const handleCreateRequest = (e: React.FormEvent) => {
    e.preventDefault();
    if (reqOriginalAmount <= 0 || preview.discountAmount <= 0) return;

    const newReq: DiscountRequest = {
      id: `DA-${Math.floor(300 + Math.random() * 699)}`,
      tenantId: tenant.id,
      branchId: currentBranchId === 'all' ? branches[0]?.id || 'b-1' : currentBranchId,
      customerName: reqCustomer,
      requestedBy: reviewerName,
      productOrScope: reqScope.trim() || 'POS Cart Order',
      originalAmount: Number(reqOriginalAmount),
      costBasis: reqCostBasis > 0 ? Number(reqCostBasis) : undefined,
      discountType: reqDiscountType,
      discountValue: Number(reqDiscountValue),
      discountAmount: preview.discountAmount,
      finalAmount: preview.finalAmount,
      discountPercent: preview.discountPercent,
      reason: reqReason.trim() || 'Customer discount request',
      status: policyEval.tier === 'auto_approved' ? 'approved' : 'pending',
      reviewedBy: policyEval.tier === 'auto_approved' ? 'Policy Auto-Approve' : undefined,
      reviewNote: policyEval.tier === 'auto_approved' ? policyEval.summary : undefined,
      reviewedAt: policyEval.tier === 'auto_approved' ? new Date().toISOString() : undefined,
      createdAt: new Date().toISOString(),
    };

    onSaveRequest(newReq);
    setIsRequestModalOpen(false);
    setReqScope('');
    setReqReason('');
    notify(
      newReq.status === 'approved'
        ? `${newReq.id} auto-approved under cashier limit`
        : `${newReq.id} queued for approval`
    );
  };

  const handleCreatePromo = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = promoCodeInput.trim().toUpperCase().replace(/\s+/g, '');
    if (!cleanCode || promoValue <= 0) return;

    const promo: PromoCode = {
      id: `PR-${Math.floor(200 + Math.random() * 799)}`,
      tenantId: tenant.id,
      code: cleanCode,
      description: promoDesc.trim() || `${promoValue}${promoType === 'percentage' ? '%' : ` ${tenant.currency}`} discount`,
      discountType: promoType,
      discountValue: Number(promoValue),
      minSpend: Math.max(0, Number(promoMinSpend)),
      usageCount: 0,
      maxUses: Math.max(1, Number(promoMaxUses)),
      expiresAt: promoExpires,
      isActive: true,
    };

    onSavePromoCode(promo);
    setIsPromoModalOpen(false);
    setPromoCodeInput('');
    setPromoDesc('');
    notify(`Promo code ${promo.code} created and activated`);
  };

  const handleCopyCode = (promo: PromoCode) => {
    navigator.clipboard?.writeText(promo.code);
    setCopiedCodeId(promo.id);
    setTimeout(() => setCopiedCodeId(null), 1600);
  };

  const handleSavePolicySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSavePolicy(policyDraft);
    notify('Discount policy guardrails saved');
  };

  return (
    <div className="space-y-5 max-w-6xl mx-auto pb-24 lg:pb-8">
      {/* Header Card */}
      <div className="bg-white dark:bg-[#111820] p-5 sm:p-6 rounded-[26px] border border-slate-200/80 dark:border-white/[0.08] shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2.5">
            <span
              className="w-9 h-9 rounded-2xl text-white flex items-center justify-center shrink-0"
              style={{ backgroundColor: accentHex }}
            >
              <Percent className="w-4 h-4" />
            </span>
            <span>Discount Approvals &amp; Promos</span>
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-xs sm:text-sm mt-1">
            Review cashier discount requests, enforce margin floors, and manage active POS promo codes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          {subTab === 'promos' ? (
            <button
              type="button"
              onClick={() => setIsPromoModalOpen(true)}
              className="px-4 py-2.5 rounded-2xl text-white font-bold text-xs sm:text-sm flex items-center gap-1.5 shadow-sm hover:brightness-95 transition cursor-pointer"
              style={{ backgroundColor: accentHex }}
            >
              <Plus className="w-4 h-4" />
              <span>Create Promo Code</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setIsRequestModalOpen(true)}
              className="px-4 py-2.5 rounded-2xl text-white font-bold text-xs sm:text-sm flex items-center gap-1.5 shadow-sm hover:brightness-95 transition cursor-pointer"
              style={{ backgroundColor: accentHex }}
            >
              <Plus className="w-4 h-4" />
              <span>New Discount Request</span>
            </button>
          )}
        </div>
      </div>

      {/* Live Toast Notice */}
      {toastMsg && (
        <div
          role="status"
          className="flex items-center gap-2 px-4 py-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-[#095B3B] dark:text-emerald-300 text-xs sm:text-sm font-semibold"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Dot-Matrix KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="dot-matrix-card rounded-[24px] p-5 border border-slate-200/80 dark:border-white/[0.08] shadow-sm flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="w-10 h-10 rounded-2xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 flex items-center justify-center">
              <Clock className="w-5 h-5" />
            </span>
            <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300">
              {summary.pendingCount} Waiting
            </span>
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Pending Value</div>
            <div className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
              {currencySymbol}
              {summary.pendingSavingsTotal.toLocaleString()}
            </div>
          </div>
        </div>

        <div className="dot-matrix-card rounded-[24px] p-5 border border-slate-200/80 dark:border-white/[0.08] shadow-sm flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="w-10 h-10 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-5 h-5" />
            </span>
            <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 tabular-nums">
              Avg {summary.avgApprovedPercent}%
            </span>
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Approved Discounts ({summary.approvedCount})
            </div>
            <div className="text-2xl font-extrabold text-[#095B3B] dark:text-emerald-400 tabular-nums mt-0.5">
              {currencySymbol}
              {summary.approvedSavingsTotal.toLocaleString()}
            </div>
          </div>
        </div>

        <div className="dot-matrix-card rounded-[24px] p-5 border border-slate-200/80 dark:border-white/[0.08] shadow-sm flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="w-10 h-10 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center">
              <Tag className="w-5 h-5" />
            </span>
            <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              {promoCodes.filter((p) => p.isActive).length} Live
            </span>
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Active Promo Codes</div>
            <div className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
              {promoCodes.length} Campaigns
            </div>
          </div>
        </div>

        <div className="dot-matrix-card rounded-[24px] p-5 border border-slate-200/80 dark:border-white/[0.08] shadow-sm flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="w-10 h-10 rounded-2xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 flex items-center justify-center">
              <ShieldAlert className="w-5 h-5" />
            </span>
            <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 tabular-nums">
              Floor {discountPolicy.minMarginPercent}%
            </span>
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Auto Limit / Manager Cap
            </div>
            <div className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
              {discountPolicy.cashierAutoMaxPercent}% / {discountPolicy.managerMaxPercent}%
            </div>
          </div>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 'requests', label: `Approval Queue (${branchFilteredRequests.length})`, icon: Percent },
          { id: 'promos', label: `Promo Codes (${promoCodes.length})`, icon: Tag },
          { id: 'policy', label: 'Approval Policy & Guardrails', icon: SlidersHorizontal },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id as 'requests' | 'promos' | 'policy')}
              className={`px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-bold flex items-center gap-2 transition cursor-pointer ${
                active
                  ? 'text-white shadow-sm'
                  : 'bg-white dark:bg-[#111820] text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-white/[0.08]'
              }`}
              style={active ? { backgroundColor: accentHex } : undefined}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* SUBTAB 1: APPROVAL QUEUE */}
      {subTab === 'requests' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-[#111820] p-4 rounded-[22px] border border-slate-200/80 dark:border-white/[0.08] flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by customer, staff, reason, or ID..."
                className="w-full pl-10 pr-4 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto">
              {(['all', 'pending', 'approved', 'rejected'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold capitalize transition cursor-pointer ${
                    statusFilter === status
                      ? 'text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                  style={statusFilter === status ? { backgroundColor: accentHex } : undefined}
                >
                  {status}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            {visibleRequests.length === 0 ? (
              <div className="bg-white dark:bg-[#111820] p-10 rounded-[26px] border border-slate-200/80 dark:border-white/[0.08] text-center text-sm text-slate-400">
                No discount requests match the selected filter.
              </div>
            ) : (
              visibleRequests.map((req) => {
                const marginPct =
                  req.costBasis && req.finalAmount > 0
                    ? Number((((req.finalAmount - req.costBasis) / req.finalAmount) * 100).toFixed(1))
                    : null;
                const evalRes = evaluateDiscountPolicy(req.discountPercent, marginPct, discountPolicy);

                return (
                  <div
                    key={req.id}
                    className="bg-white dark:bg-[#111820] p-5 rounded-[24px] border border-slate-200/80 dark:border-white/[0.08] shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-slate-400">{req.id}</span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                            req.status === 'approved'
                              ? 'bg-emerald-50 text-[#095B3B] dark:bg-emerald-950/60 dark:text-emerald-300'
                              : req.status === 'rejected'
                              ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300'
                              : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                          }`}
                        >
                          {req.status}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                            evalRes.belowMinMargin
                              ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {evalRes.summary}
                        </span>
                      </div>

                      <div className="text-base font-extrabold text-slate-900 dark:text-white">
                        {req.customerName} · <span className="font-semibold text-slate-600 dark:text-slate-300">{req.productOrScope}</span>
                      </div>

                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Requested by <span className="font-semibold text-slate-700 dark:text-slate-200">{req.requestedBy}</span> · Reason: &ldquo;{req.reason}&rdquo;
                      </div>

                      {req.reviewNote && req.status !== 'pending' && (
                        <div className="text-[11px] text-slate-400">
                          Reviewed by <span className="font-semibold">{req.reviewedBy}</span> — {req.reviewNote}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between lg:justify-end gap-4 shrink-0 pt-3 lg:pt-0 border-t lg:border-t-0 border-slate-100 dark:border-slate-800">
                      <div className="text-left lg:text-right tabular-nums">
                        <div className="text-xs text-slate-400 line-through">
                          {currencySymbol}
                          {req.originalAmount.toLocaleString()}
                        </div>
                        <div className="text-lg font-extrabold text-slate-900 dark:text-white">
                          {currencySymbol}
                          {req.finalAmount.toLocaleString()}
                        </div>
                        <div className="text-xs font-bold text-amber-600 dark:text-amber-400">
                          -{req.discountPercent}% ({currencySymbol}
                          {req.discountAmount.toLocaleString()} off)
                          {marginPct !== null ? ` · Margin ${marginPct}%` : ''}
                        </div>
                      </div>

                      {req.status === 'pending' && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleApproveDirect(req)}
                            className="px-3.5 py-2 rounded-xl text-white text-xs font-bold flex items-center gap-1.5 shadow-sm hover:brightness-95 transition cursor-pointer"
                            style={{ backgroundColor: accentHex }}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Approve</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenReview(req, 'adjust')}
                            className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1 transition cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Adjust</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenReview(req, 'reject')}
                            className="px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 text-rose-600 dark:text-rose-300 text-xs font-bold flex items-center gap-1 transition cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Reject</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* SUBTAB 2: PROMO CODES */}
      {subTab === 'promos' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {promoCodes.map((promo) => {
            const pctUsed = promo.maxUses > 0 ? Math.min(100, Math.round((promo.usageCount / promo.maxUses) * 100)) : 0;
            return (
              <div
                key={promo.id}
                className="dot-matrix-card rounded-[24px] p-5 border border-slate-200/80 dark:border-white/[0.08] shadow-sm flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-sm font-extrabold px-3 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white tracking-wider">
                      {promo.code}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyCode(promo)}
                      className="text-xs font-bold text-slate-500 hover:text-slate-900 dark:hover:text-white flex items-center gap-1 cursor-pointer"
                    >
                      {copiedCodeId === promo.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span className="text-emerald-600">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div>
                    <div className="text-xl font-extrabold text-slate-900 dark:text-white tabular-nums">
                      {promo.discountType === 'percentage'
                        ? `${promo.discountValue}% OFF`
                        : `${currencySymbol}${promo.discountValue.toLocaleString()} OFF`}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{promo.description}</p>
                  </div>

                  <div className="text-xs text-slate-500 dark:text-slate-400 space-y-1 tabular-nums">
                    <div className="flex justify-between">
                      <span>Min Spend:</span>
                      <span className="font-bold text-slate-800 dark:text-slate-200">
                        {currencySymbol}
                        {promo.minSpend.toLocaleString()}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Expires:</span>
                      <span className="font-semibold">{promo.expiresAt}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Redemptions:</span>
                      <span className="font-semibold">
                        {promo.usageCount} / {promo.maxUses} ({pctUsed}%)
                      </span>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between">
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                      promo.isActive
                        ? 'bg-emerald-50 text-[#095B3B] dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                    }`}
                  >
                    {promo.isActive ? 'Active in POS' : 'Paused'}
                  </span>

                  <button
                    type="button"
                    onClick={() => {
                      onSavePromoCode({ ...promo, isActive: !promo.isActive });
                      notify(`${promo.code} ${!promo.isActive ? 'activated' : 'paused'}`);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer"
                  >
                    <Power className="w-3.5 h-3.5" />
                    <span>{promo.isActive ? 'Pause' : 'Activate'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* SUBTAB 3: POLICY GUARDRAILS */}
      {subTab === 'policy' && (
        <form
          onSubmit={handleSavePolicySubmit}
          className="bg-white dark:bg-[#111820] p-6 rounded-[26px] border border-slate-200/80 dark:border-white/[0.08] shadow-sm max-w-2xl space-y-5"
        >
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
              Discount Authority &amp; Margin Protection
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Define automatic discount ceilings per role and block margin-eroding markdowns.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">
                Cashier Auto-Approve Ceiling (%)
              </label>
              <input
                type="number"
                min={0}
                max={50}
                value={policyDraft.cashierAutoMaxPercent}
                onChange={(e) =>
                  setPolicyDraft({ ...policyDraft, cashierAutoMaxPercent: Number(e.target.value) })
                }
                className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">
                Manager Approval Ceiling (%)
              </label>
              <input
                type="number"
                min={0}
                max={80}
                value={policyDraft.managerMaxPercent}
                onChange={(e) =>
                  setPolicyDraft({ ...policyDraft, managerMaxPercent: Number(e.target.value) })
                }
                className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">
                Minimum Profit Margin Guard (%)
              </label>
              <input
                type="number"
                min={0}
                max={60}
                value={policyDraft.minMarginPercent}
                onChange={(e) =>
                  setPolicyDraft({ ...policyDraft, minMarginPercent: Number(e.target.value) })
                }
                className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">
                Mandatory Reason Threshold (%)
              </label>
              <input
                type="number"
                min={0}
                max={50}
                value={policyDraft.requireReasonAbovePercent}
                onChange={(e) =>
                  setPolicyDraft({ ...policyDraft, requireReasonAbovePercent: Number(e.target.value) })
                }
                className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold"
              />
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              className="px-5 py-3 rounded-2xl text-white text-sm font-bold shadow-sm hover:brightness-95 transition cursor-pointer"
              style={{ backgroundColor: accentHex }}
            >
              Save Policy Guardrails
            </button>
          </div>
        </form>
      )}

      {/* NEW DISCOUNT REQUEST MODAL */}
      {isRequestModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 max-w-lg w-full p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4 my-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                Submit Discount Approval Request
              </h3>
              <button
                type="button"
                onClick={() => setIsRequestModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateRequest} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Customer</label>
                  <select
                    value={reqCustomer}
                    onChange={(e) => setReqCustomer(e.target.value)}
                    className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                  >
                    <option value="Walk-in Customer">Walk-in Customer</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Product / Cart Scope</label>
                  <input
                    type="text"
                    required
                    list="discount-product-list"
                    placeholder="e.g. Mchele wa Mbeya (10kg)"
                    value={reqScope}
                    onChange={(e) => setReqScope(e.target.value)}
                    className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                  />
                  <datalist id="discount-product-list">
                    {products.map((p) => (
                      <option key={p.id} value={p.name} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Original Amount ({tenant.currency})
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={reqOriginalAmount}
                    onChange={(e) => setReqOriginalAmount(Number(e.target.value))}
                    className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Cost Basis (Optional)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={reqCostBasis}
                    onChange={(e) => setReqCostBasis(Number(e.target.value))}
                    className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Discount Type</label>
                  <select
                    value={reqDiscountType}
                    onChange={(e) => setReqDiscountType(e.target.value as 'percentage' | 'fixed')}
                    className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                  >
                    <option value="percentage">Percentage (%)</option>
                    <option value="fixed">Fixed Amount ({tenant.currency})</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Value ({reqDiscountType === 'percentage' ? '%' : tenant.currency})
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={reqDiscountValue}
                    onChange={(e) => setReqDiscountValue(Number(e.target.value))}
                    className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Justification / Reason</label>
                <input
                  type="text"
                  required={policyEval.requiresReason}
                  placeholder="e.g. Bulk corporate purchase, loyalty price match"
                  value={reqReason}
                  onChange={(e) => setReqReason(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                />
              </div>

              {/* Live Policy Preview */}
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1 text-xs tabular-nums">
                <div className="flex justify-between font-bold text-slate-900 dark:text-white">
                  <span>Final Price ({preview.discountPercent}% off):</span>
                  <span>
                    {currencySymbol}
                    {preview.finalAmount.toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between text-slate-500 dark:text-slate-400">
                  <span>Policy Evaluation:</span>
                  <span
                    className={
                      policyEval.belowMinMargin
                        ? 'font-bold text-rose-600 dark:text-rose-400'
                        : 'font-semibold text-[#095B3B] dark:text-emerald-400'
                    }
                  >
                    {policyEval.summary}
                  </span>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsRequestModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-white text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl text-white text-xs font-bold shadow cursor-pointer"
                  style={{ backgroundColor: accentHex }}
                >
                  Submit Request
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CREATE PROMO CODE MODAL */}
      {isPromoModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 max-w-md w-full p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">Create POS Promo Code</h3>
              <button
                type="button"
                onClick={() => setIsPromoModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreatePromo} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Promo Code</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. HOLIDAY20"
                  value={promoCodeInput}
                  onChange={(e) => setPromoCodeInput(e.target.value.toUpperCase())}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono font-bold uppercase"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Campaign Description</label>
                <input
                  type="text"
                  placeholder="e.g. Holiday 20% Weekend Flash Sale"
                  value={promoDesc}
                  onChange={(e) => setPromoDesc(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Type</label>
                  <select
                    value={promoType}
                    onChange={(e) => setPromoType(e.target.value as 'percentage' | 'fixed')}
                    className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                  >
                    <option value="percentage">Percentage (%)</option>
                    <option value="fixed">Fixed ({tenant.currency})</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Value</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={promoValue}
                    onChange={(e) => setPromoValue(Number(e.target.value))}
                    className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Min Spend</label>
                  <input
                    type="number"
                    min={0}
                    value={promoMinSpend}
                    onChange={(e) => setPromoMinSpend(Number(e.target.value))}
                    className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Max Uses</label>
                  <input
                    type="number"
                    min={1}
                    value={promoMaxUses}
                    onChange={(e) => setPromoMaxUses(Number(e.target.value))}
                    className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Expires</label>
                  <input
                    type="date"
                    required
                    value={promoExpires}
                    onChange={(e) => setPromoExpires(e.target.value)}
                    className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsPromoModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-white text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl text-white text-xs font-bold shadow cursor-pointer"
                  style={{ backgroundColor: accentHex }}
                >
                  Activate Promo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADJUST / REJECT REVIEW MODAL */}
      {reviewingRequest && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 max-w-md w-full p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
            <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
              {reviewMode === 'adjust'
                ? `Adjust & Approve ${reviewingRequest.id}`
                : `Reject Request ${reviewingRequest.id}`}
            </h3>

            <form onSubmit={handleConfirmReview} className="space-y-4">
              {reviewMode === 'adjust' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Counter-Offer Discount Percentage (%)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    step={0.5}
                    required
                    value={adjustedPercent}
                    onChange={(e) => setAdjustedPercent(Number(e.target.value))}
                    className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Reviewer Note</label>
                <input
                  type="text"
                  placeholder={reviewMode === 'adjust' ? 'Approved at revised margin' : 'Reason for rejection'}
                  value={reviewNote}
                  onChange={(e) => setReviewNote(e.target.value)}
                  className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReviewingRequest(null)}
                  className="px-4 py-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-white text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={`px-5 py-2.5 rounded-xl text-white text-xs font-bold shadow cursor-pointer ${
                    reviewMode === 'reject' ? 'bg-rose-600 hover:bg-rose-700' : ''
                  }`}
                  style={reviewMode === 'adjust' ? { backgroundColor: accentHex } : undefined}
                >
                  {reviewMode === 'adjust' ? 'Save & Approve' : 'Confirm Reject'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

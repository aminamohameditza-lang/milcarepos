import type { DiscountPolicy, DiscountRequest, PromoCode } from '../types';

export interface DiscountComputation {
  discountAmount: number;
  finalAmount: number;
  discountPercent: number;
  projectedMarginPercent: number | null;
}

export interface PolicyEvaluation {
  tier: 'auto_approved' | 'manager_approval' | 'owner_approval';
  belowMinMargin: boolean;
  requiresReason: boolean;
  summary: string;
}

export interface DiscountSummaryMetrics {
  pendingCount: number;
  pendingSavingsTotal: number;
  approvedCount: number;
  approvedSavingsTotal: number;
  rejectedCount: number;
  avgApprovedPercent: number;
}

export function computeDiscountPreview(
  originalAmount: number,
  discountType: 'percentage' | 'fixed',
  discountValue: number,
  costBasis?: number
): DiscountComputation {
  const safeOriginal = Math.max(0, Number.isFinite(originalAmount) ? originalAmount : 0);
  const safeValue = Math.max(0, Number.isFinite(discountValue) ? discountValue : 0);

  let discountAmount = 0;
  if (discountType === 'percentage') {
    const pct = Math.min(100, safeValue);
    discountAmount = Math.round((safeOriginal * pct) / 100);
  } else {
    discountAmount = Math.min(safeOriginal, Math.round(safeValue));
  }

  const finalAmount = Math.max(0, safeOriginal - discountAmount);
  const discountPercent = safeOriginal > 0 ? Number(((discountAmount / safeOriginal) * 100).toFixed(1)) : 0;

  let projectedMarginPercent: number | null = null;
  if (typeof costBasis === 'number' && costBasis >= 0 && finalAmount > 0) {
    projectedMarginPercent = Number((((finalAmount - costBasis) / finalAmount) * 100).toFixed(1));
  } else if (typeof costBasis === 'number' && costBasis > 0 && finalAmount === 0) {
    projectedMarginPercent = -100;
  }

  return {
    discountAmount,
    finalAmount,
    discountPercent,
    projectedMarginPercent,
  };
}

export function evaluateDiscountPolicy(
  discountPercent: number,
  projectedMarginPercent: number | null,
  policy: DiscountPolicy
): PolicyEvaluation {
  const belowMinMargin =
    projectedMarginPercent !== null && projectedMarginPercent < policy.minMarginPercent;
  const requiresReason = discountPercent >= policy.requireReasonAbovePercent;

  if (discountPercent <= policy.cashierAutoMaxPercent && !belowMinMargin) {
    return {
      tier: 'auto_approved',
      belowMinMargin,
      requiresReason,
      summary: `Within cashier auto-limit (≤ ${policy.cashierAutoMaxPercent}%)`,
    };
  }

  if (discountPercent <= policy.managerMaxPercent && !belowMinMargin) {
    return {
      tier: 'manager_approval',
      belowMinMargin,
      requiresReason,
      summary: `Manager sign-off required (${policy.cashierAutoMaxPercent}%–${policy.managerMaxPercent}%)`,
    };
  }

  return {
    tier: 'owner_approval',
    belowMinMargin,
    requiresReason,
    summary: belowMinMargin
      ? `Margin guard alert (< ${policy.minMarginPercent}% min margin) — Owner required`
      : `Executive / Owner approval required (> ${policy.managerMaxPercent}%)`,
  };
}

export function summarizeDiscountRequests(requests: DiscountRequest[]): DiscountSummaryMetrics {
  let pendingCount = 0;
  let pendingSavingsTotal = 0;
  let approvedCount = 0;
  let approvedSavingsTotal = 0;
  let approvedPctSum = 0;
  let rejectedCount = 0;

  for (const req of requests) {
    if (req.status === 'pending') {
      pendingCount += 1;
      pendingSavingsTotal += req.discountAmount;
    } else if (req.status === 'approved') {
      approvedCount += 1;
      approvedSavingsTotal += req.discountAmount;
      approvedPctSum += req.discountPercent;
    } else if (req.status === 'rejected') {
      rejectedCount += 1;
    }
  }

  return {
    pendingCount,
    pendingSavingsTotal,
    approvedCount,
    approvedSavingsTotal,
    rejectedCount,
    avgApprovedPercent: approvedCount > 0 ? Number((approvedPctSum / approvedCount).toFixed(1)) : 0,
  };
}

export function validatePromoCodeForSubtotal(
  codeInput: string,
  subtotal: number,
  promoCodes: PromoCode[],
  now = new Date()
): { valid: boolean; discountAmount: number; promo?: PromoCode; error?: string } {
  const normalized = codeInput.trim().toUpperCase();
  if (!normalized) {
    return { valid: false, discountAmount: 0, error: 'Enter a promo code.' };
  }

  const promo = promoCodes.find((p) => p.code.toUpperCase() === normalized);
  if (!promo) {
    return { valid: false, discountAmount: 0, error: 'Promo code not found.' };
  }

  if (!promo.isActive) {
    return { valid: false, discountAmount: 0, error: 'Promo code is currently paused.' };
  }

  if (promo.maxUses > 0 && promo.usageCount >= promo.maxUses) {
    return { valid: false, discountAmount: 0, error: 'Promo code usage limit reached.' };
  }

  if (promo.expiresAt) {
    const expiry = new Date(`${promo.expiresAt}T23:59:59`);
    if (!Number.isNaN(expiry.getTime()) && now > expiry) {
      return { valid: false, discountAmount: 0, error: 'Promo code has expired.' };
    }
  }

  if (subtotal < promo.minSpend) {
    return {
      valid: false,
      discountAmount: 0,
      error: `Minimum spend of ${promo.minSpend.toLocaleString()} required.`,
    };
  }

  const preview = computeDiscountPreview(subtotal, promo.discountType, promo.discountValue);
  return {
    valid: true,
    discountAmount: preview.discountAmount,
    promo,
  };
}

import type { Branch, Product } from '../types';

export function resolveProductBranchId(params: {
  selectedBranchId?: string | null;
  currentBranchFilter?: string | null;
  branches: Branch[];
  fallbackBranchId?: string | null;
}): string {
  const { selectedBranchId, currentBranchFilter, branches, fallbackBranchId } = params;
  const validBranchIds = new Set(branches.map((b) => b.id));

  const tryPick = (candidate?: string | null): string | null => {
    const clean = (candidate || '').trim();
    if (!clean || clean === 'all') return null;
    if (validBranchIds.size === 0 || validBranchIds.has(clean)) {
      return clean;
    }
    return null;
  };

  return (
    tryPick(selectedBranchId) ||
    tryPick(currentBranchFilter) ||
    branches[0]?.id ||
    tryPick(fallbackBranchId) ||
    'b-1'
  );
}

export function getBranchDisplayName(branchId: string | undefined | null, branches: Branch[]): string {
  const clean = (branchId || '').trim();
  if (!clean) return 'Unassigned Branch';
  const matched = branches.find((b) => b.id === clean);
  return matched ? matched.name : clean;
}

export function assignProductToBranch(
  product: Product,
  targetBranchId: string,
  branches: Branch[]
): { ok: true; product: Product; branchName: string } | { ok: false; error: string } {
  const cleanTarget = targetBranchId.trim();
  if (!cleanTarget || cleanTarget === 'all') {
    return { ok: false, error: 'Please select a specific branch.' };
  }

  if (branches.length > 0 && !branches.some((b) => b.id === cleanTarget)) {
    return { ok: false, error: 'Selected branch was not found in this business.' };
  }

  return {
    ok: true,
    branchName: getBranchDisplayName(cleanTarget, branches),
    product: {
      ...product,
      branchId: cleanTarget,
      updatedAt: new Date().toISOString(),
    },
  };
}

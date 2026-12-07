import { Branch } from '../types';

export function validateBranchInput(params: {
  name: string;
  location: string;
  managerName?: string;
  phone?: string;
}): { valid: boolean; error?: string; normalizedName: string; normalizedLocation: string } {
  const normalizedName = (params.name || '').trim();
  const normalizedLocation = (params.location || '').trim();

  if (!normalizedName) {
    return { valid: false, normalizedName, normalizedLocation, error: 'Branch name is required.' };
  }
  if (!normalizedLocation) {
    return { valid: false, normalizedName, normalizedLocation, error: 'Branch location/address is required.' };
  }
  return { valid: true, normalizedName, normalizedLocation };
}

export function handleHeadquartersToggle(
  branches: Branch[],
  targetBranchId: string,
  isHeadquarters: boolean
): Branch[] {
  if (!isHeadquarters) {
    return branches;
  }
  return branches.map((b) => ({
    ...b,
    isHeadquarters: b.id === targetBranchId,
  }));
}

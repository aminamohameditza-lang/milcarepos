import type { VercelRequest, VercelResponse } from '@vercel/node';
import createStaffHandler from '../staff/create.ts';

// Backward-compatible alias delegating strictly to POST /api/staff/create
export default async function handler(req: VercelRequest, res: VercelResponse) {
  return createStaffHandler(req, res);
}

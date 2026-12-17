import { z } from 'zod';

export const tanggal = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal harus YYYY-MM-DD');
export const idOpsional = z.coerce.number().int().positive().optional();
export const idParam = z.object({ id: z.coerce.number().int().positive() });
export const paging = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
};
export const escapeLike = (s) => s.replace(/[\[\]%_]/g, '[$&]');
import { z } from 'zod';

export const cleanDatasetSchema = z.object({
  action: z.enum([
    'drop_duplicates',
    'trim_strings',
    'drop_null_rows',
    'fill_nulls_mean',
    'fill_nulls_median',
    'fill_nulls_mode',
    'fill_nulls_value',
  ]),
  column: z.string().trim().min(1).optional(),
  value: z.union([z.string(), z.number(), z.boolean()]).optional(),
});

export const rowsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(25),
  search: z.string().trim().max(120).optional().default(''),
  sortBy: z.string().trim().max(120).optional().default(''),
  sortDir: z.enum(['asc', 'desc']).optional().default('asc'),
});

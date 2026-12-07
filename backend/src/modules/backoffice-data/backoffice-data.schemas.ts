import { z } from 'zod';

export const customerSearchSchema = z.object({
  q: z.string().trim().min(1).max(100),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const usageQuerySchema = z.object({
  simulated: z.enum(['true', 'false']).default('false'),
});

export type CustomerSearchInput = z.infer<typeof customerSearchSchema>;
export type UsageQuery = z.infer<typeof usageQuerySchema>;

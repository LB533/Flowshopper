import { z } from 'zod';

/** Validates the reporting period and the maximum number of ranked products. */
export const salesQuerySchema = z
  .object({
    from: z.iso.datetime({ offset: true }),
    to: z.iso.datetime({ offset: true }),
    limit: z.coerce.number().int().min(1).max(50).default(10),
  })
  .refine((period) => new Date(period.from) < new Date(period.to), {
    message: '"from" must be earlier than "to"',
    path: ['to'],
  });

export type SalesQuery = z.infer<typeof salesQuerySchema>;

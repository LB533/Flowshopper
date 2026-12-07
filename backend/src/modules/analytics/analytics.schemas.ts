import { z } from 'zod';

export const analyticsEventSchema = z
  .object({
    id: z.uuid(),
    name: z.string().trim().min(1).max(100),
    feature: z.string().trim().min(1).max(100),
    props: z.record(z.string(), z.json()).optional(),
  })
  .strict();

export const analyticsBatchSchema = z
  .object({
    events: z.array(analyticsEventSchema).min(1).max(100),
  })
  .strict();

export type AnalyticsBatch = z.infer<typeof analyticsBatchSchema>;

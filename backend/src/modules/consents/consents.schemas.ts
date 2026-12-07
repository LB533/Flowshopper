import { z } from 'zod';

export const consentPurposeSchema = z.enum(['PERSONALIZATION', 'ANALYTICS']);

export const recordConsentSchema = z
  .object({
    purpose: consentPurposeSchema,
    granted: z.boolean(),
    textVersion: z.string().trim().min(1).max(50),
  })
  .strict();

export type RecordConsentInput = z.infer<typeof recordConsentSchema>;

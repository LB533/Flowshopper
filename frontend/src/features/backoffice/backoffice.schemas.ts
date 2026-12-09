import { z } from 'zod';

// What the back-office routes of the site server answer (backend modules/backoffice and
// backoffice-data). Only the fields the screens use are read; zod drops the others.

export const STAFF_ROLES = ['ADMIN', 'STORE_MANAGER', 'DATA_STEWARD', 'PRODUCT_ANALYST'] as const;

export type StaffRole = (typeof STAFF_ROLES)[number];

export const staffSchema = z.object({ email: z.string(), role: z.enum(STAFF_ROLES) });

export type Staff = z.infer<typeof staffSchema>;

const rankedProductSchema = z.object({
  productId: z.string(),
  name: z.string(),
  brand: z.string().nullable(),
  unitsSold: z.number().int(),
  revenueCents: z.number().int(),
});

export type RankedProduct = z.infer<typeof rankedProductSchema>;

// The chart and the table of a list always come from the same result: the screens read the table.
const rankingSchema = z.object({ table: z.array(rankedProductSchema) });

export const salesSchema = z.object({
  totalUnitsSold: z.number().int(),
  totalRevenueCents: z.number().int(),
  bestSellers: rankingSchema,
  worstSellers: rankingSchema,
});

export type Sales = z.infer<typeof salesSchema>;

export const ALERT_TYPES = ['MISSING_STOCK', 'OUT_OF_STOCK', 'LOW_STOCK'] as const;

const stockRowSchema = z.object({
  productId: z.string(),
  name: z.string(),
  brand: z.string().nullable(),
  quantity: z.number().int(),
  alertThreshold: z.number().int().nullable(),
  alertType: z.enum(ALERT_TYPES).nullable(),
});

export type StockRow = z.infer<typeof stockRowSchema>;

export const stockSchema = z.object({
  stockLevels: z.object({ table: z.array(stockRowSchema) }),
  alerts: z.object({ table: z.array(stockRowSchema) }),
});

export type Stock = z.infer<typeof stockSchema>;

export const customerListSchema = z.array(
  z.object({ pseudonym: z.string(), createdAt: z.string() }),
);

export type CustomerList = z.infer<typeof customerListSchema>;

export const customerDetailsSchema = z.object({
  customer: z.object({ pseudonym: z.string(), origin: z.string(), createdAt: z.string() }),
  purchases: z.array(
    z.object({
      id: z.string(),
      totalCents: z.number().int(),
      createdAt: z.string(),
      items: z.array(z.object({ productId: z.string(), quantity: z.number().int() })),
    }),
  ),
  preferences: z.object({
    diets: z.array(z.string()),
    allergens: z.array(z.string()),
    favoriteCategoryIds: z.array(z.string()),
  }),
  consents: z.array(
    z.object({
      purpose: z.string(),
      granted: z.boolean(),
      textVersion: z.string(),
      createdAt: z.string(),
    }),
  ),
});

export type CustomerDetails = z.infer<typeof customerDetailsSchema>;

export const usageSchema = z.object({
  simulated: z.boolean(),
  used: z.array(z.object({ feature: z.string(), eventCount: z.number().int() })),
});

export type Usage = z.infer<typeof usageSchema>;

export const OUTBOX_STATUSES = ['PENDING', 'SENT', 'REJECTED', 'FAILED'] as const;

export const dataFlowSchema = z.object({
  byStatus: z.array(z.object({ status: z.enum(OUTBOX_STATUSES), count: z.number().int() })),
  byType: z.array(
    z.object({ type: z.string(), status: z.enum(OUTBOX_STATUSES), count: z.number().int() }),
  ),
  recentProblems: z.array(
    z.object({
      id: z.string(),
      type: z.string(),
      status: z.enum(OUTBOX_STATUSES),
      attempts: z.number().int(),
      lastError: z.string().nullable(),
      rejectReason: z.string().nullable(),
      createdAt: z.string(),
    }),
  ),
  oldestWaitingAt: z.string().nullable(),
  erasures: z.array(z.object({ status: z.string(), count: z.number().int() })),
});

export type DataFlow = z.infer<typeof dataFlowSchema>;

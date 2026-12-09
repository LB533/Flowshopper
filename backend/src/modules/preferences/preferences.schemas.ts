import { z } from 'zod';

const dietSchema = z.enum(['vegetarian', 'vegan', 'gluten_free']);

const allergenSchema = z.enum([
  'milk',
  'gluten',
  'eggs',
  'nuts',
  'soy',
  'fish',
  'celery',
  'mustard',
  'sulphites',
  'peanuts',
  'sesame',
  'crustaceans',
  'molluscs',
]);

export const updatePreferencesSchema = z
  .object({
    diets: z.array(dietSchema).optional(),
    allergens: z.array(allergenSchema).optional(),
    favoriteCategoryIds: z.array(z.string().min(1)).optional(),

    largeText: z.boolean().optional(),
    highContrast: z.boolean().optional(),
    largeTargets: z.boolean().optional(),
    stepByStep: z.boolean().optional(),

    suggestionLimit: z.number().int().min(1).max(50).optional(),

    onboardingDone: z.boolean().optional(),
  })
  .strict();

export type UpdatePreferencesInput = z.infer<typeof updatePreferencesSchema>;

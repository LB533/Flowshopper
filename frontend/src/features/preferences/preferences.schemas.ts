import { z } from 'zod';

// The villager's preferences (backend modules/preferences): what they declared, never what the
// store could guess (#32). Every answer of the site server is checked against these schemas.

/** The diets the store asks about (backend `dietSchema`). */
export const DIETS = ['vegetarian', 'vegan', 'gluten_free'] as const;

/** The allergens of the catalog (backend `allergenSchema`), the most common first. */
export const ALLERGENS = [
  'milk',
  'gluten',
  'eggs',
  'nuts',
  'peanuts',
  'soy',
  'fish',
  'crustaceans',
  'molluscs',
  'celery',
  'mustard',
  'sesame',
  'sulphites',
] as const;

/** Products per suggestion list when the villager asks for fewer (backend default: 6). */
export const FEWER_SUGGESTIONS = 3;
export const DEFAULT_SUGGESTIONS = 6;

/** `GET /me/preferences`, and the answer of every `PUT`. */
export const preferencesSchema = z.object({
  diets: z.array(z.enum(DIETS)),
  allergens: z.array(z.enum(ALLERGENS)),
  favoriteCategoryIds: z.array(z.string()),
  largeText: z.boolean(),
  highContrast: z.boolean(),
  largeTargets: z.boolean(),
  stepByStep: z.boolean(),
  suggestionLimit: z.number().int(),
  onboardingDoneAt: z.string().nullable(),
});

export type Preferences = z.infer<typeof preferencesSchema>;
export type Diet = (typeof DIETS)[number];
export type Allergen = (typeof ALLERGENS)[number];

/** The body of `PUT /me/preferences`: only the fields that change. */
export type PreferencesChange = Partial<Omit<Preferences, 'onboardingDoneAt'>> & {
  onboardingDone?: boolean;
};

/** A new villager's preferences, before anything is declared (backend `NOTHING_DECLARED`). */
export const NOTHING_DECLARED: Preferences = {
  diets: [],
  allergens: [],
  favoriteCategoryIds: [],
  largeText: false,
  highContrast: false,
  largeTargets: false,
  stepByStep: false,
  suggestionLimit: DEFAULT_SUGGESTIONS,
  onboardingDoneAt: null,
};

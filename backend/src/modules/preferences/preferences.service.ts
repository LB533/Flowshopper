import type { Prisma } from '../../generated/prisma/client.js';
import { prisma } from '../../lib/db.js';
import { HttpError } from '../../lib/http-error.js';
import { recordVillagerEvents } from '../outbox/outbox.service.js';
import type { UpdatePreferencesInput } from './preferences.schemas.js';

const PREFERENCE_FIELDS = {
  diets: true,
  allergens: true,
  favoriteCategoryIds: true,
  largeText: true,
  highContrast: true,
  largeTargets: true,
  stepByStep: true,
  suggestionLimit: true,
  onboardingDoneAt: true,
} satisfies Prisma.VillagerPreferenceSelect;

/** The preferences the AI receives (CONTRACT.md § 2): never the display needs. */
const DECLARED_FIELDS = { diets: true, allergens: true, favoriteCategoryIds: true } as const;

export type Preferences = Prisma.VillagerPreferenceGetPayload<{
  select: typeof PREFERENCE_FIELDS;
}>;

/** Number of suggestions per list when the villager chose none (and for visitors). */
export const DEFAULT_SUGGESTION_LIMIT = 6;

const NOTHING_DECLARED: Preferences = {
  diets: [],
  allergens: [],
  favoriteCategoryIds: [],
  largeText: false,
  highContrast: false,
  largeTargets: false,
  stepByStep: false,
  suggestionLimit: DEFAULT_SUGGESTION_LIMIT,
  onboardingDoneAt: null,
};

/** Returns what the villager declared, or empty preferences if they declared nothing. */
export async function getPreferences(villagerId: string): Promise<Preferences> {
  const preferences = await prisma.villagerPreference.findUnique({
    where: { villagerId },
    select: PREFERENCE_FIELDS,
  });

  return preferences ?? NOTHING_DECLARED;
}

/** Refuses the list if one of its categories is not in the database. */
async function assertCategoriesExist(ids: string[]): Promise<void> {
  const count = await prisma.category.count({
    where: { id: { in: ids } },
  });

  if (count !== ids.length) {
    throw new HttpError(400, 'Unknown category');
  }
}

/** Saves the fields that were sent and returns the resulting preferences. */
export async function savePreferences(
  villagerId: string,
  input: UpdatePreferencesInput,
): Promise<Preferences> {
  const { onboardingDone, ...changes } = input;

  if (changes.favoriteCategoryIds) {
    await assertCategoriesExist(changes.favoriteCategoryIds);
  }

  await prisma.$transaction(async (tx) => {
    const declared = await tx.villagerPreference.upsert({
      where: { villagerId },
      create: {
        villagerId,
        diets: [],
        allergens: [],
        favoriteCategoryIds: [],
        ...changes,
      },
      update: changes,
      select: DECLARED_FIELDS,
    });
    // Only when a declared preference was sent: a display need is never sent to the AI.
    if (Object.keys(DECLARED_FIELDS).some((field) => field in changes)) {
      await recordVillagerEvents(tx, villagerId, [
        { type: 'preferences_updated', payload: { preferences: declared } },
      ]);
    }
  });

  if (onboardingDone) {
    // Only the first time: the date says when the onboarding ended.
    await prisma.villagerPreference.updateMany({
      where: { villagerId, onboardingDoneAt: null },
      data: { onboardingDoneAt: new Date() },
    });
  }

  return getPreferences(villagerId);
}

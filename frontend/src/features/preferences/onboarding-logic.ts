import type { CategoryNode } from '@/features/catalog/catalog.schemas';
import { changeForNeeds, declaredNeeds, type Need } from './preferences-logic';
import type { Allergen, Diet, Preferences, PreferencesChange } from './preferences.schemas';

// The onboarding after the sign-up (#32): three questions at most, one per screen, each can be
// skipped. Each step saves its own answers, so leaving halfway loses nothing.

export const ONBOARDING_STEPS = ['food', 'aisles', 'needs'] as const;

export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

/** The question of each step, the title of its screen. */
export const STEP_TITLES: Record<OnboardingStep, string> = {
  food: 'Any allergies or a diet?',
  aisles: 'Which aisles do you like?',
  needs: 'What would help you?',
};

/** What the villager is ticking, before it is saved. */
export type Draft = {
  diets: Diet[];
  allergens: Allergen[];
  favoriteCategoryIds: string[];
  needs: Need[];
};

/** The draft from the saved preferences (a villager who comes back sees their answers). */
export function draftOf(preferences: Preferences): Draft {
  return {
    diets: preferences.diets,
    allergens: preferences.allergens,
    favoriteCategoryIds: preferences.favoriteCategoryIds,
    needs: declaredNeeds(preferences),
  };
}

const STEP_FIELDS: Record<OnboardingStep, (draft: Draft) => PreferencesChange> = {
  food: ({ diets, allergens }) => ({ diets, allergens }),
  aisles: ({ favoriteCategoryIds }) => ({ favoriteCategoryIds }),
  needs: ({ needs }) => changeForNeeds(needs),
};

type StepEnd = { isSkipped: boolean; isLast: boolean };

/**
 * The body of `PUT /me/preferences` at the end of a step: its own fields, nothing when skipped;
 * the last step ends the onboarding. Null: nothing to send.
 */
export function stepChange(
  step: OnboardingStep,
  draft: Draft,
  { isSkipped, isLast }: StepEnd,
): PreferencesChange | null {
  const fields = isSkipped ? {} : STEP_FIELDS[step](draft);
  const change = isLast ? { ...fields, onboardingDone: true } : fields;
  return Object.keys(change).length > 0 ? change : null;
}

/** The aisles to choose from: the categories with no subcategory, with their parent's name. */
export function aisleChoices(tree: CategoryNode[], parent?: string) {
  return tree.flatMap((node): { value: string; label: string; hint?: string }[] =>
    node.children.length > 0
      ? aisleChoices(node.children, node.name)
      : [{ value: node.id, label: node.name, hint: parent }],
  );
}

/** Every answer at once, for the profile page: what is unticked is turned off. */
export function allAnswers(draft: Draft): PreferencesChange {
  const { diets, allergens, favoriteCategoryIds, needs } = draft;
  return { diets, allergens, favoriteCategoryIds, ...changeForNeeds(needs) };
}

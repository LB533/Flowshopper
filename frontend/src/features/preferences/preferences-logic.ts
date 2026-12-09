import {
  DEFAULT_SUGGESTIONS,
  FEWER_SUGGESTIONS,
  type Allergen,
  type Diet,
  type Preferences,
  type PreferencesChange,
} from './preferences.schemas';

// Simple words for what the villager declares (#32); the values sent stay the site server's.

export const DIET_LABELS: Record<Diet, string> = {
  vegetarian: 'Vegetarian',
  vegan: 'Vegan',
  gluten_free: 'Gluten-free',
};

export const ALLERGEN_LABELS: Record<Allergen, string> = {
  milk: 'Milk',
  gluten: 'Gluten',
  eggs: 'Eggs',
  nuts: 'Tree nuts',
  peanuts: 'Peanuts',
  soy: 'Soy',
  fish: 'Fish',
  crustaceans: 'Crustaceans (prawns, crab…)',
  molluscs: 'Molluscs (mussels, squid…)',
  celery: 'Celery',
  mustard: 'Mustard',
  sesame: 'Sesame',
  sulphites: 'Sulphites',
};

/**
 * The needs the store asks about (#48): said in the villager's words, each one turns on display
 * preferences. The store asks; it never deduces a need from a behaviour.
 */
export const NEEDS = {
  seeing: { label: "I can't see well", hint: 'Larger text and stronger contrast.' },
  pressing: { label: 'I have trouble pressing the buttons', hint: 'Larger buttons.' },
  fewer: {
    label: 'Fewer products at a time',
    hint: `${FEWER_SUGGESTIONS} suggestions instead of ${DEFAULT_SUGGESTIONS}.`,
  },
  oneQuestion: { label: 'One question per screen', hint: 'Forms ask one thing at a time.' },
} as const;

export type Need = keyof typeof NEEDS;

/** The needs the preferences show as declared (all of a need's fields turned on). */
export function declaredNeeds(preferences: Preferences): Need[] {
  const needs: Record<Need, boolean> = {
    seeing: preferences.largeText && preferences.highContrast,
    pressing: preferences.largeTargets,
    fewer: preferences.suggestionLimit <= FEWER_SUGGESTIONS,
    oneQuestion: preferences.stepByStep,
  };
  return (Object.keys(needs) as Need[]).filter((need) => needs[need]);
}

/** The display fields for these needs: all of them are sent, so an unticked need is turned off. */
export function changeForNeeds(needs: Need[]): PreferencesChange {
  const has = (need: Need) => needs.includes(need);
  return {
    largeText: has('seeing'),
    highContrast: has('seeing'),
    largeTargets: has('pressing'),
    suggestionLimit: has('fewer') ? FEWER_SUGGESTIONS : DEFAULT_SUGGESTIONS,
    stepByStep: has('oneQuestion'),
  };
}

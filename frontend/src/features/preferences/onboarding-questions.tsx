import type { CategoryNode } from '@/features/catalog/catalog.schemas';
import { ChoiceGroup } from './choice-group';
import { aisleChoices, type Draft, type OnboardingStep } from './onboarding-logic';
import { ALLERGEN_LABELS, DIET_LABELS, NEEDS, type Need } from './preferences-logic';
import { ALLERGENS, DIETS } from './preferences.schemas';

type OnboardingQuestionsProps = {
  step: OnboardingStep;
  draft: Draft;
  categories: CategoryNode[];
  onChange: (draft: Draft) => void;
};

const allergenChoices = ALLERGENS.map((value) => ({ value, label: ALLERGEN_LABELS[value] }));
const dietChoices = DIETS.map((value) => ({ value, label: DIET_LABELS[value] }));
const needChoices = (Object.keys(NEEDS) as Need[]).map((value) => ({ value, ...NEEDS[value] }));

/** The boxes of one step of the onboarding; also used by the profile page. */
export function OnboardingQuestions({
  step,
  draft,
  categories,
  onChange,
}: OnboardingQuestionsProps) {
  if (step === 'food') {
    return (
      <>
        <ChoiceGroup
          legend="Allergies"
          hint="Products with these allergens are left out of the suggestions."
          choices={allergenChoices}
          selected={draft.allergens}
          onChange={(allergens) => onChange({ ...draft, allergens })}
        />
        <ChoiceGroup
          legend="Diet"
          choices={dietChoices}
          selected={draft.diets}
          onChange={(diets) => onChange({ ...draft, diets })}
        />
      </>
    );
  }
  if (step === 'aisles') {
    if (categories.length === 0) {
      return <p>The aisles could not be loaded. You can choose them later in your profile.</p>;
    }
    return (
      <ChoiceGroup
        legend="Aisles"
        hint="We use them to choose your suggestions."
        choices={aisleChoices(categories)}
        selected={draft.favoriteCategoryIds}
        onChange={(favoriteCategoryIds) => onChange({ ...draft, favoriteCategoryIds })}
      />
    );
  }
  return (
    <ChoiceGroup
      legend="Display"
      hint="The store changes at once. You can change this at any time in your profile."
      choices={needChoices}
      selected={draft.needs}
      onChange={(needs) => onChange({ ...draft, needs })}
    />
  );
}

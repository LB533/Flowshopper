import { describe, expect, it } from 'vitest';
import { aisleChoices, allAnswers, stepChange, type Draft } from './onboarding-logic';

const DRAFT: Draft = {
  diets: ['vegan'],
  allergens: ['milk'],
  favoriteCategoryIds: ['food-bakery'],
  needs: ['pressing'],
};

describe('stepChange', () => {
  it('sends only the fields of its own step', () => {
    expect(stepChange('food', DRAFT, { isSkipped: false, isLast: false })).toEqual({
      diets: ['vegan'],
      allergens: ['milk'],
    });
  });

  it('sends nothing for a skipped step', () => {
    expect(stepChange('aisles', DRAFT, { isSkipped: true, isLast: false })).toBeNull();
  });

  it('ends the onboarding at the last step, even skipped', () => {
    expect(stepChange('needs', DRAFT, { isSkipped: true, isLast: true })).toEqual({
      onboardingDone: true,
    });
  });
});

describe('allAnswers', () => {
  it('sends every answer of the profile at once', () => {
    expect(allAnswers(DRAFT)).toMatchObject({
      diets: ['vegan'],
      allergens: ['milk'],
      favoriteCategoryIds: ['food-bakery'],
      largeTargets: true,
      largeText: false,
    });
  });
});

describe('aisleChoices', () => {
  it('offers the subcategories with their parent, and a category without any as it is', () => {
    const tree = [
      { id: 'baby', name: 'Baby', children: [] },
      { id: 'food', name: 'Food', children: [{ id: 'food-bakery', name: 'Bakery', children: [] }] },
    ];

    expect(aisleChoices(tree)).toEqual([
      { value: 'baby', label: 'Baby', hint: undefined },
      { value: 'food-bakery', label: 'Bakery', hint: 'Food' },
    ]);
  });
});

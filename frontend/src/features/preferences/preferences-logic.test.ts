import { describe, expect, it } from 'vitest';
import { changeForNeeds, declaredNeeds } from './preferences-logic';
import { NOTHING_DECLARED } from './preferences.schemas';

describe('changeForNeeds', () => {
  it('turns "I can\'t see well" into larger text and stronger contrast', () => {
    expect(changeForNeeds(['seeing'])).toEqual({
      largeText: true,
      highContrast: true,
      largeTargets: false,
      suggestionLimit: 6,
      stepByStep: false,
    });
  });

  it('sends every display field, so an unticked need is turned off', () => {
    expect(changeForNeeds([])).toEqual({
      largeText: false,
      highContrast: false,
      largeTargets: false,
      suggestionLimit: 6,
      stepByStep: false,
    });
  });

  it('asks for 3 suggestions instead of 6 for "Fewer products"', () => {
    expect(changeForNeeds(['fewer']).suggestionLimit).toBe(3);
  });
});

describe('declaredNeeds', () => {
  it("finds no need in a new villager's preferences", () => {
    expect(declaredNeeds(NOTHING_DECLARED)).toEqual([]);
  });

  it('gives back the needs that changeForNeeds saved', () => {
    const saved = { ...NOTHING_DECLARED, ...changeForNeeds(['seeing', 'fewer', 'oneQuestion']) };

    expect(declaredNeeds(saved)).toEqual(['seeing', 'fewer', 'oneQuestion']);
  });

  it('shows "I can\'t see well" only when both of its fields are on', () => {
    expect(declaredNeeds({ ...NOTHING_DECLARED, largeText: true })).toEqual([]);
  });
});

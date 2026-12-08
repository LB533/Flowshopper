import { describe, expect, it } from 'vitest';
import { ALLERGENS, seededRandom, simVillager } from './villagers.js';

const CATEGORIES = ['food-bakery', 'food-pantry', 'beverages'];
const DIETS = ['vegetarian', 'vegan', 'gluten_free'];
const TOKENS: readonly string[] = ALLERGENS;

describe('simVillager', () => {
  it('draws the same constraints for the same villager, run after run', () => {
    expect(simVillager(7, CATEGORIES)).toEqual(simVillager(7, CATEGORIES));
    expect(seededRandom(7)()).toBe(seededRandom(7)());
  });

  it('declares only the tokens of the contract, without duplicates', () => {
    for (let n = 1; n <= 200; n += 1) {
      const { email, preferences } = simVillager(n, CATEGORIES);
      expect(email).toMatch(/^sim-\d{4}@simulator\.test$/);
      expect(preferences.allergens.every((a) => TOKENS.includes(a))).toBe(true);
      expect(preferences.diets.every((d) => DIETS.includes(d))).toBe(true);
      expect(preferences.favoriteCategoryIds.every((c) => CATEGORIES.includes(c))).toBe(true);
      expect(new Set(preferences.allergens).size).toBe(preferences.allergens.length);
    }
  });

  it('gives constraints to most villagers, and leaves some without consent', () => {
    const villagers = Array.from({ length: 200 }, (_, i) => simVillager(i + 1, CATEGORIES));
    const withAllergens = villagers.filter((v) => v.preferences.allergens.length > 0).length;
    const refusing = villagers.filter((v) => !v.consents).length;
    expect(withAllergens).toBeGreaterThan(60); // ~50 % expected
    expect(refusing).toBeGreaterThan(20); // ~20 % expected
    expect(refusing).toBeLessThan(70);
  });
});

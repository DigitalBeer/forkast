import { describe, it, expect } from 'vitest';
import { DIETARY_TYPES } from '@/lib/data/dietary-options';
import {
  STARTER_MEALS,
  STARTER_MEAL_BY_ID,
  filterStarterMeals,
  pickRecommendedStarterIds,
} from '@/lib/data/starter-meals';

describe('STARTER_MEALS catalog', () => {
  it('contains 24 meals split across 6 Breakfast, 6 Lunch, and 12 Dinner', () => {
    expect(STARTER_MEALS).toHaveLength(24);
    expect(STARTER_MEALS.filter((m) => m.meal_type === 'Breakfast')).toHaveLength(6);
    expect(STARTER_MEALS.filter((m) => m.meal_type === 'Lunch')).toHaveLength(6);
    expect(STARTER_MEALS.filter((m) => m.meal_type === 'Dinner')).toHaveLength(12);
  });

  it('has unique IDs, unique names, canonical tags, structured ingredients, and instructions', () => {
    const ids = new Set(STARTER_MEALS.map((m) => m.id));
    const names = new Set(STARTER_MEALS.map((m) => m.name.toLowerCase()));
    expect(ids.size).toBe(STARTER_MEALS.length);
    expect(names.size).toBe(STARTER_MEALS.length);
    expect(STARTER_MEAL_BY_ID.size).toBe(STARTER_MEALS.length);

    const allowedTags = new Set<string>(DIETARY_TYPES);
    for (const meal of STARTER_MEALS) {
      expect(meal.description.trim().length).toBeGreaterThan(0);
      expect(meal.instructions.trim().length).toBeGreaterThan(0);
      expect(meal.ingredients.length).toBeGreaterThanOrEqual(3);
      for (const ing of meal.ingredients) {
        expect(ing.name.trim().length).toBeGreaterThan(0);
        expect(typeof ing.unit).toBe('string');
        if (ing.quantity !== undefined) {
          expect(ing.quantity).toBeGreaterThan(0);
        }
      }
      for (const tag of meal.tags) {
        expect(allowedTags.has(tag)).toBe(true);
      }
    }
  });
});

describe('filterStarterMeals', () => {
  it('returns all 24 starter meals when no preferences or dislikes are given', () => {
    expect(filterStarterMeals([], [])).toHaveLength(24);
  });

  it('filters by normalized dietary preferences (intersection of all selected)', () => {
    const veganGf = filterStarterMeals(['Vegan', 'Gluten Free'], []);
    expect(veganGf.length).toBeGreaterThan(0);
    for (const meal of veganGf) {
      expect(meal.tags).toContain('vegan');
      expect(meal.tags).toContain('gluten-free');
    }
  });

  it('ignores unknown dietary preference strings', () => {
    expect(filterStarterMeals(['not-a-real-diet'], [])).toHaveLength(24);
  });

  it('excludes meals containing disliked ingredients with singular/plural matching', () => {
    const noMushroomSingular = filterStarterMeals([], ['mushroom']);
    const noMushroomPlural = filterStarterMeals([], ['mushrooms']);

    expect(noMushroomSingular.map((m) => m.id)).toEqual(noMushroomPlural.map((m) => m.id));
    expect(noMushroomSingular.some((m) => m.id === 'starter-creamy-mushroom-risotto')).toBe(false);
    expect(noMushroomSingular.some((m) => m.id === 'starter-herb-mushroom-scramble')).toBe(false);

    const noPeanuts = filterStarterMeals([], ['peanuts']);
    expect(noPeanuts.some((m) => m.id === 'starter-peanut-sesame-noodles')).toBe(false);
  });

  it('uses word-boundary matching so partial substrings are not falsely excluded', () => {
    // "nut" should NOT exclude meals with "Coconut milk"
    const noNut = filterStarterMeals([], ['nut']);
    expect(noNut.some((m) => m.id === 'starter-coconut-chickpea-curry')).toBe(true);

    // "peas" should NOT exclude "Peanut butter" or "Chickpeas", but SHOULD exclude "Snap peas"
    const noPeas = filterStarterMeals([], ['peas']);
    expect(noPeas.some((m) => m.id === 'starter-crispy-tofu-broccoli-stir-fry')).toBe(false);
    expect(noPeas.some((m) => m.id === 'starter-mediterranean-chickpea-salad')).toBe(true);
    expect(noPeas.some((m) => m.id === 'starter-peanut-sesame-noodles')).toBe(true);
  });
});

describe('pickRecommendedStarterIds', () => {
  it('picks up to 8 meals balanced across Dinner, Breakfast, and Lunch', () => {
    const picked = pickRecommendedStarterIds(STARTER_MEALS, 8);
    expect(picked).toHaveLength(8);
    const pickedMeals = picked.map((id) => STARTER_MEAL_BY_ID.get(id)!);
    expect(pickedMeals.some((m) => m.meal_type === 'Breakfast')).toBe(true);
    expect(pickedMeals.some((m) => m.meal_type === 'Lunch')).toBe(true);
    expect(pickedMeals.some((m) => m.meal_type === 'Dinner')).toBe(true);
  });

  it('returns all available meals when fewer than limit match, and empty for empty input', () => {
    expect(pickRecommendedStarterIds([], 8)).toEqual([]);
    const subset = STARTER_MEALS.slice(0, 3);
    expect(pickRecommendedStarterIds(subset, 8)).toHaveLength(3);
  });
});

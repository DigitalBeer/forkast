import { describe, it, expect } from 'vitest';
import {
  buildSuggestions,
  filterMeals,
  preferenceScores,
  rankMeals,
  type SuggestionMeal,
} from '../../../../supabase/functions/_shared/suggestions';

function meal(overrides: Partial<SuggestionMeal> & { id: string }): SuggestionMeal {
  return {
    name: overrides.id,
    image_url: '',
    tags: [],
    meal_type: 'Dinner',
    last_prepared: null,
    ...overrides,
  };
}

describe('get-meal-suggestions ranking', () => {
  it('filters by meal type and dietary tag, case-insensitively', () => {
    const meals = [
      meal({ id: 'a', meal_type: 'Breakfast', tags: ['Vegetarian'] }),
      meal({ id: 'b', meal_type: 'Dinner', tags: ['vegetarian'] }),
      meal({ id: 'c', meal_type: 'Dinner', tags: [] }),
    ];
    expect(filterMeals(meals, { mealTypes: ['dinner'] }).map(m => m.id)).toEqual(['b', 'c']);
    expect(filterMeals(meals, { dietaryTypes: ['VEGETARIAN'] }).map(m => m.id)).toEqual(['a', 'b']);
    expect(filterMeals(meals, {}).map(m => m.id)).toEqual(['a', 'b', 'c']);
  });

  it('weights history: cooked +2, planned +1, skipped -1, viewed 0', () => {
    expect(
      preferenceScores([
        { meal_id: 'a', action_type: 'cooked' },
        { meal_id: 'a', action_type: 'planned' },
        { meal_id: 'b', action_type: 'skipped' },
        { meal_id: 'c', action_type: 'viewed' },
      ]),
    ).toEqual({ a: 3, b: -1, c: 0 });
  });

  it('puts never-prepared and least-recently-prepared meals first, then preference', () => {
    const meals = [
      meal({ id: 'recent', last_prepared: '2026-10-01T00:00:00Z' }),
      meal({ id: 'old', last_prepared: '2026-01-01T00:00:00Z' }),
      meal({ id: 'never-low' }),
      meal({ id: 'never-high' }),
    ];
    expect(rankMeals(meals, { 'never-high': 5 }).map(m => m.id)).toEqual([
      'never-high',
      'never-low',
      'old',
      'recent',
    ]);
  });

  it('builds the response shape the planner expects', () => {
    const [suggestion] = buildSuggestions(
      [meal({ id: 'uuid-1', name: 'Pasta', tags: ['vegan'] })],
      { dietaryTypes: ['vegan'] },
      [],
    );
    expect(suggestion).toEqual({
      mealType: 'Dinner',
      meal: {
        id: 'uuid-1',
        name: 'Pasta',
        image_url: '',
        tags: ['vegan'],
        meal_type: 'Dinner',
        last_prepared: undefined,
      },
      reason: 'Matches your vegan preferences',
    });
  });
});

describe('get-meal-suggestions profile preferences', () => {
  it('leaves out meals containing a disliked ingredient', () => {
    const meals = [
      meal({ id: 'risotto', ingredient_names: ['Arborio rice', 'Mushrooms'] }),
      meal({ id: 'pasta', ingredient_names: ['Spaghetti', 'Tomatoes'] }),
    ];
    expect(
      buildSuggestions(meals, { excludeIngredients: ['mushroom'] }, []).map(s => s.meal.id),
    ).toEqual(['pasta']);
  });

  it('ranks favourite styles higher among equally-recent meals', () => {
    const meals = [
      meal({ id: 'tacos', name: 'Beef Tacos', tags: ['mexican'] }),
      meal({ id: 'lasagne', name: 'Lasagne', tags: ['italian'] }),
    ];
    expect(
      buildSuggestions(meals, { preferredStyles: ['italian'] }, []).map(s => s.meal.id),
    ).toEqual(['lasagne', 'tacos']);
  });
});

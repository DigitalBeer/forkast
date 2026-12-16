import { describe, it, expect } from 'vitest';
import {
  parseIngredientLine,
  parseDurationMinutes,
  parseServingsCount,
} from '../parse-ingredient-line';

describe('parseIngredientLine', () => {
  it('parses integer quantity, plural unit, and ingredient name', () => {
    expect(parseIngredientLine('2 cups flour')).toEqual({
      name: 'flour',
      quantity: 2,
      unit: 'cup',
    });
  });

  it('parses mixed ASCII fractions', () => {
    expect(parseIngredientLine('1 1/2 tbsp olive oil')).toEqual({
      name: 'olive oil',
      quantity: 1.5,
      unit: 'tbsp',
    });
    expect(parseIngredientLine('1-1/2 tsp baking powder')).toEqual({
      name: 'baking powder',
      quantity: 1.5,
      unit: 'tsp',
    });
  });

  it('parses unicode fractions and mixed unicode fractions', () => {
    expect(parseIngredientLine('½ tsp salt')).toEqual({
      name: 'salt',
      quantity: 0.5,
      unit: 'tsp',
    });
    expect(parseIngredientLine('1½ cups milk')).toEqual({
      name: 'milk',
      quantity: 1.5,
      unit: 'cup',
    });
    expect(parseIngredientLine('¾ lb ground beef')).toEqual({
      name: 'ground beef',
      quantity: 0.75,
      unit: 'lb',
    });
  });

  it('parses compact quantity + unit without whitespace', () => {
    expect(parseIngredientLine('300g chicken breast')).toEqual({
      name: 'chicken breast',
      quantity: 300,
      unit: 'g',
    });
    expect(parseIngredientLine('250ml vegetable stock')).toEqual({
      name: 'vegetable stock',
      quantity: 250,
      unit: 'ml',
    });
    expect(parseIngredientLine('1.5kg potatoes')).toEqual({
      name: 'potatoes',
      quantity: 1.5,
      unit: 'kg',
    });
  });

  it('parses count-based ingredients with no unit', () => {
    expect(parseIngredientLine('3 eggs')).toEqual({
      name: 'eggs',
      quantity: 3,
      unit: '',
    });
    expect(parseIngredientLine('2 large onions')).toEqual({
      name: 'large onions',
      quantity: 2,
      unit: '',
    });
  });

  it('preserves unquantified ingredient lines as name with empty unit', () => {
    expect(parseIngredientLine('salt and pepper to taste')).toEqual({
      name: 'salt and pepper to taste',
      unit: '',
    });
  });

  it('maps unit aliases and strips leading "of"', () => {
    expect(parseIngredientLine('2 cloves of garlic')).toEqual({
      name: 'garlic',
      quantity: 2,
      unit: 'clove',
    });
    expect(parseIngredientLine('1 can of black beans')).toEqual({
      name: 'black beans',
      quantity: 1,
      unit: 'tin',
    });
    expect(parseIngredientLine('1 bunch of fresh cilantro')).toEqual({
      name: 'fresh cilantro',
      quantity: 1,
      unit: 'bunch',
    });
    expect(parseIngredientLine('2 packages cream cheese')).toEqual({
      name: 'cream cheese',
      quantity: 2,
      unit: 'pack',
    });
    expect(parseIngredientLine('8 ounces cheddar')).toEqual({
      name: 'cheddar',
      quantity: 8,
      unit: 'oz',
    });
    expect(parseIngredientLine('1.5 L water')).toEqual({
      name: 'water',
      quantity: 1.5,
      unit: 'l',
    });
    expect(parseIngredientLine('2 pinches cayenne')).toEqual({
      name: 'cayenne',
      quantity: 2,
      unit: 'pinch',
    });
  });

  it('handles ranges, bullets, and uppercase T abbreviation', () => {
    expect(parseIngredientLine('2-3 cloves garlic')).toEqual({
      name: 'garlic',
      quantity: 2,
      unit: 'clove',
    });
    expect(parseIngredientLine('- 1 T butter')).toEqual({
      name: 'butter',
      quantity: 1,
      unit: 'tbsp',
    });
  });

  it('does not mismatch words starting with unit letters', () => {
    expect(parseIngredientLine('10 green onions')).toEqual({
      name: 'green onions',
      quantity: 10,
      unit: '',
    });
  });

  it('handles empty strings and unit-only edge cases safely', () => {
    expect(parseIngredientLine('   ')).toEqual({ name: '', unit: '' });
    expect(parseIngredientLine('2 cups')).toEqual({ name: '2 cups', unit: '' });
  });
});

describe('parseDurationMinutes', () => {
  it('parses human-readable durations', () => {
    expect(parseDurationMinutes('1 hr 30 min')).toBe(90);
    expect(parseDurationMinutes('30 min')).toBe(30);
    expect(parseDurationMinutes('1.5 hours')).toBe(90);
    expect(parseDurationMinutes('2h15m')).toBe(135);
    expect(parseDurationMinutes('45')).toBe(45);
  });

  it('parses ISO 8601 durations', () => {
    expect(parseDurationMinutes('PT45M')).toBe(45);
    expect(parseDurationMinutes('PT1H30M')).toBe(90);
    expect(parseDurationMinutes('PT2H')).toBe(120);
    expect(parseDurationMinutes('PT0M')).toBe(0);
  });

  it('returns undefined for empty or non-duration values', () => {
    expect(parseDurationMinutes(undefined)).toBeUndefined();
    expect(parseDurationMinutes('')).toBeUndefined();
    expect(parseDurationMinutes('quick and easy')).toBeUndefined();
  });
});

describe('parseServingsCount', () => {
  it('parses common serving strings', () => {
    expect(parseServingsCount('4 servings')).toBe(4);
    expect(parseServingsCount('4-6')).toBe(4);
    expect(parseServingsCount('6')).toBe(6);
    expect(parseServingsCount('Serves 8')).toBe(8);
    expect(parseServingsCount('Makes 12 cookies')).toBe(12);
  });

  it('returns undefined for invalid or non-positive values', () => {
    expect(parseServingsCount(undefined)).toBeUndefined();
    expect(parseServingsCount('')).toBeUndefined();
    expect(parseServingsCount('0 servings')).toBeUndefined();
    expect(parseServingsCount('-4')).toBeUndefined();
  });
});

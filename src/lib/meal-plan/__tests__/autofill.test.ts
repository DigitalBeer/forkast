import { describe, expect, it } from 'vitest';
import type { Meal, MealType } from '@/types/meal';
import { autoFillWeekSlots } from '../autofill';
import type { PlannerMeals } from '../plan-edits';

const WEEK_DAYS = [
  '2026-10-05',
  '2026-10-06',
  '2026-10-07',
  '2026-10-08',
  '2026-10-09',
  '2026-10-10',
  '2026-10-11',
];

const makeMeal = (
  id: string,
  mealType?: MealType,
  name = id,
): Meal => ({
  id,
  name,
  meal_type: mealType,
  tags: [],
});

describe('autoFillWeekSlots', () => {
  it('fills all three slots per day when mealTypes is ["All"] or empty', () => {
    const pool: Meal[] = [
      makeMeal('b1', 'Breakfast'),
      makeMeal('b2', 'Breakfast'),
      makeMeal('l1', 'Lunch'),
      makeMeal('l2', 'Lunch'),
      makeMeal('d1', 'Dinner'),
      makeMeal('d2', 'Dinner'),
    ];

    const fromAll = autoFillWeekSlots({
      weekDays: WEEK_DAYS,
      existingMeals: {},
      pool,
      mealTypes: ['All'],
    });

    expect(fromAll.addedCount).toBe(21);
    for (const day of WEEK_DAYS) {
      expect(fromAll.nextMeals[day]?.Breakfast?.meal_type).toBe('Breakfast');
      expect(fromAll.nextMeals[day]?.Lunch?.meal_type).toBe('Lunch');
      expect(fromAll.nextMeals[day]?.Dinner?.meal_type).toBe('Dinner');
    }

    const fromEmpty = autoFillWeekSlots({
      weekDays: WEEK_DAYS,
      existingMeals: {},
      pool,
      mealTypes: [],
    });
    expect(fromEmpty.addedCount).toBe(21);
    expect(fromEmpty.nextMeals).toEqual(fromAll.nextMeals);
  });

  it('fills only empty slots matching the selected mealTypes', () => {
    const pool: Meal[] = [
      makeMeal('b1', 'Breakfast'),
      makeMeal('l1', 'Lunch'),
      makeMeal('d1', 'Dinner'),
      makeMeal('d2', 'Dinner'),
    ];

    const result = autoFillWeekSlots({
      weekDays: WEEK_DAYS,
      existingMeals: {},
      pool,
      mealTypes: ['Breakfast', 'Dinner'],
    });

    expect(result.addedCount).toBe(14);
    for (const day of WEEK_DAYS) {
      expect(result.nextMeals[day]?.Breakfast?.id).toBe('b1');
      expect(result.nextMeals[day]?.Lunch).toBeUndefined();
      expect(['d1', 'd2']).toContain(result.nextMeals[day]?.Dinner?.id);
    }
  });

  it('never overwrites occupied slots and does not mutate existingMeals', () => {
    const pinnedBreakfast = makeMeal('pinned-b', 'Breakfast', 'Pinned Oatmeal');
    const pinnedDinner = makeMeal('pinned-d', 'Dinner', 'Pinned Pasta');
    const existingMeals: PlannerMeals = {
      '2026-10-05': { Breakfast: pinnedBreakfast },
      '2026-10-07': { Dinner: pinnedDinner },
    };
    const snapshot = structuredClone(existingMeals);

    const pool: Meal[] = [
      makeMeal('b1', 'Breakfast'),
      makeMeal('d1', 'Dinner'),
      makeMeal('d2', 'Dinner'),
    ];

    const result = autoFillWeekSlots({
      weekDays: WEEK_DAYS,
      existingMeals,
      pool,
      mealTypes: ['Breakfast', 'Dinner'],
    });

    expect(existingMeals).toEqual(snapshot);
    expect(result.addedCount).toBe(12);
    expect(result.nextMeals['2026-10-05']?.Breakfast).toEqual(pinnedBreakfast);
    expect(result.nextMeals['2026-10-07']?.Dinner).toEqual(pinnedDinner);
  });

  it('preserves ranking order from pool (least-recently-prepared first)', () => {
    const pool: Meal[] = [
      makeMeal('rank-1', 'Dinner'),
      makeMeal('rank-2', 'Dinner'),
      makeMeal('rank-3', 'Dinner'),
      makeMeal('rank-4', 'Dinner'),
      makeMeal('rank-5', 'Dinner'),
      makeMeal('rank-6', 'Dinner'),
      makeMeal('rank-7', 'Dinner'),
    ];

    const result = autoFillWeekSlots({
      weekDays: WEEK_DAYS,
      existingMeals: {},
      pool,
      mealTypes: ['Dinner'],
    });

    expect(WEEK_DAYS.map(d => result.nextMeals[d]?.Dinner?.id)).toEqual([
      'rank-1',
      'rank-2',
      'rank-3',
      'rank-4',
      'rank-5',
      'rank-6',
      'rank-7',
    ]);
  });

  it('avoids repeating the same meal on adjacent days when pool size >= 2', () => {
    const pool: Meal[] = [
      makeMeal('d1', 'Dinner'),
      makeMeal('d2', 'Dinner'),
    ];

    const result = autoFillWeekSlots({
      weekDays: WEEK_DAYS,
      existingMeals: {},
      pool,
      mealTypes: ['Dinner'],
    });

    const ids = WEEK_DAYS.map(d => result.nextMeals[d]?.Dinner?.id);
    for (let i = 1; i < ids.length; i += 1) {
      expect(ids[i]).not.toBe(ids[i - 1]);
    }
  });

  it('avoids adjacent-day repeats against pre-occupied slots too', () => {
    const d1 = makeMeal('d1', 'Dinner');
    const d2 = makeMeal('d2', 'Dinner');
    const existingMeals: PlannerMeals = {
      '2026-10-06': { Dinner: d1 }, // Tuesday is already d1
    };

    const result = autoFillWeekSlots({
      weekDays: ['2026-10-05', '2026-10-06', '2026-10-07'],
      existingMeals,
      pool: [d1, d2],
      mealTypes: ['Dinner'],
    });

    expect(result.nextMeals['2026-10-05']?.Dinner?.id).toBe('d2');
    expect(result.nextMeals['2026-10-06']?.Dinner?.id).toBe('d1');
    expect(result.nextMeals['2026-10-07']?.Dinner?.id).toBe('d2');
  });

  it('falls back gracefully to untyped meals when no meal matches the slot type', () => {
    const pool: Meal[] = [
      makeMeal('b1', 'Breakfast'),
      makeMeal('u1', undefined),
      makeMeal('u2', undefined),
      makeMeal('s1', 'Snack'), // Snacks are never placed in plannable slots
    ];

    const result = autoFillWeekSlots({
      weekDays: ['2026-10-05', '2026-10-06'],
      existingMeals: {},
      pool,
      mealTypes: ['All'],
    });

    expect(result.addedCount).toBe(6);
    expect(result.nextMeals['2026-10-05']?.Breakfast?.id).toBe('b1');
    expect(result.nextMeals['2026-10-06']?.Breakfast?.id).toBe('b1');
    // Lunch & Dinner had no explicit matches so they fell back to untyped meals (u1, u2), never Snack s1.
    expect(['u1', 'u2']).toContain(result.nextMeals['2026-10-05']?.Lunch?.id);
    expect(['u1', 'u2']).toContain(result.nextMeals['2026-10-05']?.Dinner?.id);
    const placedIds = Object.values(result.nextMeals).flatMap(day =>
      Object.values(day).map(m => m?.id),
    );
    expect(placedIds).not.toContain('s1');
  });

  it('leaves slots empty when pool has no matching meals and no untyped meals', () => {
    const pool: Meal[] = [makeMeal('b1', 'Breakfast')];
    const result = autoFillWeekSlots({
      weekDays: ['2026-10-05'],
      existingMeals: {},
      pool,
      mealTypes: ['Dinner'],
    });

    expect(result.addedCount).toBe(0);
    expect(result.nextMeals).toEqual({});
  });

  it('deduplicates pool by meal id and returns addedCount 0 for empty pool or full board', () => {
    const b1 = makeMeal('b1', 'Breakfast');
    const emptyPoolResult = autoFillWeekSlots({
      weekDays: WEEK_DAYS,
      existingMeals: {},
      pool: [],
      mealTypes: ['All'],
    });
    expect(emptyPoolResult.addedCount).toBe(0);

    const dupPoolResult = autoFillWeekSlots({
      weekDays: ['2026-10-05', '2026-10-06'],
      existingMeals: {},
      pool: [b1, { ...b1 }],
      mealTypes: ['Breakfast'],
    });
    expect(dupPoolResult.addedCount).toBe(2);

    const fullBoard: PlannerMeals = {
      '2026-10-05': { Breakfast: b1 },
    };
    const fullResult = autoFillWeekSlots({
      weekDays: ['2026-10-05'],
      existingMeals: fullBoard,
      pool: [makeMeal('b2', 'Breakfast')],
      mealTypes: ['Breakfast'],
    });
    expect(fullResult.addedCount).toBe(0);
    expect(fullResult.nextMeals['2026-10-05']?.Breakfast?.id).toBe('b1');
  });
});

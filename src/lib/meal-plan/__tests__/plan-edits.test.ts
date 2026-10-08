import { describe, it, expect, vi, afterEach } from 'vitest';
import type { Meal } from '@/types/meal';
import {
  firstEmptySlot,
  parseWeekStart,
  removeMeal,
  replaceMeal,
  swapMeals,
  weekDates,
  type PlannerMeals,
} from '../plan-edits';

const meal = (id: string): Meal => ({ id, name: id, tags: [] });

describe('plan-edits', () => {
  afterEach(() => vi.useRealTimers());

  it('weekDates returns seven local dates without a timezone shift', () => {
    expect(weekDates('2026-10-05')).toEqual([
      '2026-10-05', '2026-10-06', '2026-10-07', '2026-10-08',
      '2026-10-09', '2026-10-10', '2026-10-11',
    ]);
  });

  it('parseWeekStart rejects garbage and falls back to the current Monday', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 9, 8, 0, 30)); // Thu 8 Oct 2026, 00:30 local
    expect(parseWeekStart('2026-10-12')).toBe('2026-10-12');
    expect(parseWeekStart('not-a-date')).toBe('2026-10-05');
    expect(parseWeekStart('2026-13-45')).toBe('2026-10-05');
    expect(parseWeekStart(null)).toBe('2026-10-05');
  });

  it('removeMeal drops empty days entirely', () => {
    const plan: PlannerMeals = { d1: { Lunch: meal('a') } };
    expect(removeMeal(plan, 'd1', 'Lunch')).toEqual({});
  });

  it('swapMeals swaps within the same day without losing either meal', () => {
    const plan: PlannerMeals = { d1: { Lunch: meal('a'), Dinner: meal('b') } };
    const swapped = swapMeals(plan, { date: 'd1', slot: 'Lunch' }, { date: 'd1', slot: 'Dinner' });
    expect(swapped.d1.Lunch?.id).toBe('b');
    expect(swapped.d1.Dinner?.id).toBe('a');
  });

  it('replaceMeal moves into the target and clears the source', () => {
    const plan: PlannerMeals = { d1: { Lunch: meal('a') }, d2: { Lunch: meal('b') } };
    const updated = replaceMeal(
      plan,
      { date: 'd1', slot: 'Lunch' },
      { date: 'd2', slot: 'Lunch' },
      meal('a'),
    );
    expect(updated).toEqual({ d2: { Lunch: meal('a') } });
  });

  it('firstEmptySlot walks day by day', () => {
    const plan: PlannerMeals = { d1: { Breakfast: meal('a'), Lunch: meal('b'), Dinner: meal('c') } };
    expect(firstEmptySlot(plan, ['d1', 'd2'])).toEqual({ date: 'd2', slot: 'Breakfast' });
    expect(firstEmptySlot(plan, ['d1'], ['Dinner'])).toBeNull();
  });
});

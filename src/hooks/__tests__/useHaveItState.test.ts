import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useHaveItState } from '../useHaveItState';
import type { ShoppingListItem } from '@/lib/shopping/aggregate';

vi.mock('@/store/auth', () => ({
  useAuthStore: () => ({ user: null }),
}));

const ITEMS: ShoppingListItem[] = [
  { name: 'tomatoes', quantity: 4, unit: '', category: 'produce' },
  { name: 'olive oil', quantity: 2, unit: 'tbsp', category: 'pantry' },
];

describe('useHaveItState', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('toggles a non-staple between Need to Buy and Already Have', async () => {
    const { result } = renderHook(() =>
      useHaveItState({ mealPlanId: '10', items: ITEMS }),
    );

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.needToBuyItems.map(i => i.name)).toEqual(['tomatoes']);
    expect(result.current.alreadyHaveItems.map(i => i.name)).toEqual(['olive oil']);

    act(() => {
      result.current.toggleHaveIt('tomatoes|');
    });

    expect(result.current.needToBuyItems).toHaveLength(0);
    expect(result.current.alreadyHaveItems.map(i => i.name)).toEqual(['tomatoes', 'olive oil']);

    // Undo "Have it"
    act(() => {
      result.current.toggleHaveIt('tomatoes|');
    });

    expect(result.current.needToBuyItems.map(i => i.name)).toEqual(['tomatoes']);
  });

  it('allows overriding a pantry staple to Need to Buy and back', async () => {
    const { result } = renderHook(() =>
      useHaveItState({ mealPlanId: '11', items: ITEMS }),
    );

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.alreadyHaveItems.map(i => i.name)).toContain('olive oil');

    act(() => {
      result.current.toggleHaveIt('olive oil|tbsp');
    });

    expect(result.current.needToBuyItems.map(i => i.name)).toContain('olive oil');
    expect(result.current.alreadyHaveItems.map(i => i.name)).not.toContain('olive oil');

    act(() => {
      result.current.toggleHaveIt('olive oil|tbsp');
    });

    expect(result.current.alreadyHaveItems.map(i => i.name)).toContain('olive oil');
  });

  it('migrates legacy string[] localStorage entries', async () => {
    localStorage.setItem('shopping_have_it_12', JSON.stringify(['tomatoes|']));

    const { result } = renderHook(() =>
      useHaveItState({ mealPlanId: '12', items: ITEMS }),
    );

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.alreadyHaveItems.map(i => i.name)).toEqual(['tomatoes', 'olive oil']);
  });
});

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useHaveItState } from '../useHaveItState';
import type { ShoppingListItem } from '@/lib/shopping/aggregate';

const mockUseAuthStore = vi.fn<() => { user: { id: string } | null }>(() => ({
  user: null,
}));

vi.mock('@/store/auth', () => ({
  useAuthStore: () => mockUseAuthStore(),
}));

const ITEMS: ShoppingListItem[] = [
  { name: 'tomatoes', quantity: 4, unit: '', category: 'produce' },
  { name: 'olive oil', quantity: 2, unit: 'tbsp', category: 'pantry' },
];

describe('useHaveItState', () => {
  beforeEach(() => {
    localStorage.clear();
    mockUseAuthStore.mockReturnValue({ user: null });
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('toggles a non-staple between Need to Buy and Already Have', async () => {
    const { result } = renderHook(() =>
      useHaveItState({ mealPlanId: '10', items: ITEMS }),
    );

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.needToBuyItems.map((i) => i.name)).toEqual(['tomatoes']);
    expect(result.current.alreadyHaveItems.map((i) => i.name)).toEqual(['olive oil']);

    act(() => {
      result.current.toggleHaveIt('tomatoes|');
    });

    expect(result.current.needToBuyItems).toHaveLength(0);
    expect(result.current.alreadyHaveItems.map((i) => i.name)).toEqual([
      'tomatoes',
      'olive oil',
    ]);

    // Undo "Have it"
    act(() => {
      result.current.toggleHaveIt('tomatoes|');
    });

    expect(result.current.needToBuyItems.map((i) => i.name)).toEqual(['tomatoes']);
  });

  it('allows overriding a pantry staple to Need to Buy and back', async () => {
    const { result } = renderHook(() =>
      useHaveItState({ mealPlanId: '11', items: ITEMS }),
    );

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.alreadyHaveItems.map((i) => i.name)).toContain('olive oil');

    act(() => {
      result.current.toggleHaveIt('olive oil|tbsp');
    });

    expect(result.current.needToBuyItems.map((i) => i.name)).toContain('olive oil');
    expect(result.current.alreadyHaveItems.map((i) => i.name)).not.toContain('olive oil');

    act(() => {
      result.current.toggleHaveIt('olive oil|tbsp');
    });

    expect(result.current.alreadyHaveItems.map((i) => i.name)).toContain('olive oil');
  });

  it('migrates legacy string[] localStorage entries', async () => {
    localStorage.setItem('shopping_have_it_12', JSON.stringify(['tomatoes|']));

    const { result } = renderHook(() =>
      useHaveItState({ mealPlanId: '12', items: ITEMS }),
    );

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.alreadyHaveItems.map((i) => i.name)).toEqual([
      'tomatoes',
      'olive oil',
    ]);
  });

  it('supports adding, toggling, and deleting custom items offline via localStorage', async () => {
    const { result } = renderHook(() =>
      useHaveItState({ mealPlanId: '13', items: ITEMS }),
    );

    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.addCustomItem({
        name: 'paper towels',
        quantity: 2,
        unit: 'rolls',
      });
    });

    expect(result.current.customItems).toHaveLength(1);
    expect(result.current.customItems[0]).toMatchObject({
      name: 'paper towels',
      quantity: 2,
      unit: 'rolls',
      category: 'other',
      isChecked: false,
    });
    expect(result.current.needToBuyCount).toBe(2);

    const customId = result.current.customItems[0].id;
    await act(async () => {
      await result.current.toggleCustomItem(customId);
    });
    expect(result.current.customItems[0].isChecked).toBe(true);

    await act(async () => {
      await result.current.deleteCustomItem(customId);
    });
    expect(result.current.customItems).toHaveLength(0);
    expect(result.current.needToBuyCount).toBe(1);
  });

  it('syncs state and custom items with /api/shopping-list/state when authenticated', async () => {
    mockUseAuthStore.mockReturnValue({ user: { id: 'user-1' } });

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === '/api/staples') {
        return new Response(JSON.stringify({ staples: [] }), { status: 200 });
      }
      if (url === '/api/shopping-list/state?mealPlanId=14' && (!init?.method || init.method === 'GET')) {
        return new Response(
          JSON.stringify({
            states: {
              'tomatoes|': { isChecked: true, haveItOverride: null },
              'olive oil|tbsp': { isChecked: false, haveItOverride: false },
            },
            customItems: [
              {
                id: 99,
                mealPlanId: 14,
                name: 'foil',
                quantity: 1,
                unit: 'box',
                category: 'other',
                isChecked: false,
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (url === '/api/shopping-list/state' && init?.method === 'PUT') {
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
      if (url === '/api/shopping-list/state' && init?.method === 'POST') {
        return new Response(
          JSON.stringify({
            item: {
              id: 100,
              mealPlanId: 14,
              name: 'bananas',
              quantity: 3,
              unit: '',
              category: 'produce',
              isChecked: false,
            },
          }),
          { status: 201 },
        );
      }
      if (url === '/api/shopping-list/state' && init?.method === 'PATCH') {
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
      if (url === '/api/shopping-list/state?id=99&mealPlanId=14' && init?.method === 'DELETE') {
        return new Response(JSON.stringify({ success: true }), { status: 200 });
      }
      return new Response('{}', { status: 404 });
    });

    vi.stubGlobal('fetch', fetchMock);

    const { result } = renderHook(() =>
      useHaveItState({ mealPlanId: '14', items: ITEMS }),
    );

    await waitFor(() => expect(result.current.customItems).toHaveLength(1));

    // Hydrated from API: tomatoes is checked, olive oil is overridden to Need to Buy
    expect(result.current.needToBuyItems.find((i) => i.name === 'tomatoes')?.isChecked).toBe(true);
    expect(result.current.needToBuyItems.map((i) => i.name)).toContain('olive oil');

    act(() => {
      result.current.toggleChecked('olive oil|tbsp');
    });

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/shopping-list/state',
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({
          mealPlanId: 14,
          itemKey: 'olive oil|tbsp',
          isChecked: true,
        }),
      }),
    );

    await act(async () => {
      await result.current.addCustomItem({ name: 'bananas', quantity: 3 });
    });

    expect(result.current.customItems.some((c) => c.id === 100 && c.name === 'bananas')).toBe(true);

    await act(async () => {
      await result.current.toggleCustomItem(99);
    });
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/shopping-list/state',
      expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({ id: 99, mealPlanId: 14, isChecked: true }),
      }),
    );

    await act(async () => {
      await result.current.deleteCustomItem(99);
    });
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/shopping-list/state?id=99&mealPlanId=14',
      expect.objectContaining({ method: 'DELETE' }),
    );
  });

  it('falls back to localStorage when storageUnavailable is true', async () => {
    mockUseAuthStore.mockReturnValue({ user: { id: 'user-1' } });
    localStorage.setItem('shopping_have_it_15', JSON.stringify({ 'tomatoes|': true }));

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === '/api/staples') {
        return new Response(JSON.stringify({ staples: [] }), { status: 200 });
      }
      if (url === '/api/shopping-list/state?mealPlanId=15') {
        return new Response(
          JSON.stringify({ states: {}, customItems: [], storageUnavailable: true }),
          { status: 200 },
        );
      }
      return new Response('{}', { status: 404 });
    });

    vi.stubGlobal('fetch', fetchMock);

    const { result } = renderHook(() =>
      useHaveItState({ mealPlanId: '15', items: ITEMS }),
    );

    await waitFor(() => expect(result.current.storageUnavailable).toBe(true));
    expect(result.current.alreadyHaveItems.map((i) => i.name)).toContain('tomatoes');
  });
});

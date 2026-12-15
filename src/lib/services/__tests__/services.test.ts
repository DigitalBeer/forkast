import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getFilteredMealSuggestions } from '../suggestionService';
import type { MealSuggestionRequest } from '../../../types/meal';

vi.mock('@/lib/supabase/client', () => ({
  createClient: vi.fn(() => ({
    functions: {
      invoke: vi.fn(),
    },
  })),
}));

import { createClient } from '@/lib/supabase/client';

function mockSupabaseClient(invoke: ReturnType<typeof vi.fn>) {
  vi.mocked(createClient).mockReturnValue({
    functions: { invoke },
  } as unknown as SupabaseClient);
}

describe('suggestionService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('getFilteredMealSuggestions', () => {
    it('sends filter request body', async () => {
      const mockData = [{ id: '1', name: 'Filtered Meal' }];
      const mockInvoke = vi.fn().mockResolvedValue({ data: mockData, error: null });
      mockSupabaseClient(mockInvoke);

      const request: MealSuggestionRequest = { filters: { mealTypes: ['dinner'] } };
      const result = await getFilteredMealSuggestions(request);
      expect(result).toEqual(mockData);
      expect(mockInvoke).toHaveBeenCalledWith('get-meal-suggestions', {
        method: 'POST',
        body: request,
      });
    });

    it('throws on error', async () => {
      const mockInvoke = vi.fn().mockResolvedValue({ data: null, error: { message: 'fail' } });
      mockSupabaseClient(mockInvoke);

      await expect(
        getFilteredMealSuggestions({} as unknown as MealSuggestionRequest)
      ).rejects.toThrow('Failed to fetch filtered meal suggestions');
    });

    it('returns empty array when data is null', async () => {
      const mockInvoke = vi.fn().mockResolvedValue({ data: null, error: null });
      mockSupabaseClient(mockInvoke);

      const result = await getFilteredMealSuggestions({} as unknown as MealSuggestionRequest);
      expect(result).toEqual([]);
    });
  });
});
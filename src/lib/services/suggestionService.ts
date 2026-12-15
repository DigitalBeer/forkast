import { createClient } from '@/lib/supabase/client';
import type { MealSuggestionRequest, MealSuggestionResponse } from '@/types/meal';

/**
 * Fetches the signed-in user's meals ranked for planning (least recently
 * prepared first) from the get-meal-suggestions edge function.
 */
export async function getFilteredMealSuggestions(
  request: MealSuggestionRequest,
): Promise<MealSuggestionResponse[]> {
  const supabase = createClient();
  const { data, error } = await supabase.functions.invoke('get-meal-suggestions', {
    method: 'POST',
    body: request,
  });

  if (error) {
    console.error('Error fetching filtered meal suggestions:', error);
    throw new Error('Failed to fetch filtered meal suggestions.');
  }

  return data || [];
}

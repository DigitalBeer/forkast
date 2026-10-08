import { createClient } from '../supabase/client';

export type MealHistoryAction = 'viewed' | 'planned' | 'cooked' | 'skipped';

const ACTIONS: MealHistoryAction[] = ['viewed', 'planned', 'cooked', 'skipped'];

export class MealHistoryError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly originalError?: unknown,
  ) {
    super(message);
    this.name = 'MealHistoryError';
  }
}

/**
 * Records what a user does with their meals (viewed / planned / cooked /
 * skipped). The get-meal-suggestions edge function uses this history to rank
 * suggestions. Callers treat it as fire-and-forget.
 */
export const MealHistoryService = {
  async recordMealAction(
    mealId: string,
    actionType: MealHistoryAction,
    additionalData: Record<string, unknown> = {},
  ): Promise<void> {
    if (!mealId || typeof mealId !== 'string') {
      throw new MealHistoryError('Invalid meal ID provided', 'INVALID_MEAL_ID');
    }
    if (!ACTIONS.includes(actionType)) {
      throw new MealHistoryError(`Invalid action type: ${actionType}`, 'INVALID_ACTION_TYPE');
    }

    const { error } = await createClient().rpc('record_meal_history', {
      p_meal_id: mealId,
      p_action_type: actionType,
      p_additional_data: additionalData,
    });

    if (error) {
      // P0002: raised by record_meal_history when the meal isn't the caller's.
      if (error.code === '23503' || error.code === 'P0002') {
        throw new MealHistoryError(`Meal with ID ${mealId} does not exist`, 'MEAL_NOT_FOUND', error);
      }
      throw new MealHistoryError(
        `Failed to record meal history: ${error.message}`,
        'RECORD_HISTORY_FAILED',
        error,
      );
    }
  },
};

export default MealHistoryService;

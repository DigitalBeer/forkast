import { describe, it, expect, beforeEach, vi } from 'vitest';
import { MealHistoryService, type MealHistoryAction } from '../meal-history.service';
import { createClient } from '../../supabase/client';

vi.mock('../../supabase/client', () => ({
  createClient: vi.fn(),
}));

describe('MealHistoryService.recordMealAction', () => {
  let mockRpc: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();
    mockRpc = vi.fn();
    vi.mocked(createClient).mockReturnValue({ rpc: mockRpc } as unknown as ReturnType<typeof createClient>);
  });

  it('records an action via the record_meal_history RPC', async () => {
    mockRpc.mockResolvedValueOnce({ error: null });

    await expect(MealHistoryService.recordMealAction('meal-1', 'viewed')).resolves.toBeUndefined();

    expect(mockRpc).toHaveBeenCalledWith('record_meal_history', {
      p_meal_id: 'meal-1',
      p_action_type: 'viewed',
      p_additional_data: {},
    });
  });

  it('rejects an empty meal id without calling the database', async () => {
    await expect(MealHistoryService.recordMealAction('', 'viewed')).rejects.toThrow(
      'Invalid meal ID provided',
    );
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it('rejects an unknown action type without calling the database', async () => {
    await expect(
      MealHistoryService.recordMealAction('meal-1', 'invalid' as MealHistoryAction),
    ).rejects.toThrow('Invalid action type: invalid');
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it.each(['23503', 'P0002'])('reports a missing/foreign meal (%s) as MEAL_NOT_FOUND', async code => {
    mockRpc.mockResolvedValueOnce({ error: { code, message: 'nope' } });
    await expect(MealHistoryService.recordMealAction('meal-9', 'cooked')).rejects.toMatchObject({
      code: 'MEAL_NOT_FOUND',
    });
  });

  it('does not retry on a database error', async () => {
    mockRpc.mockResolvedValueOnce({ error: { code: 'XX000', message: 'db down' } });
    await expect(MealHistoryService.recordMealAction('meal-1', 'cooked')).rejects.toThrow(
      'Failed to record meal history: db down',
    );
    expect(mockRpc).toHaveBeenCalledTimes(1);
  });
});

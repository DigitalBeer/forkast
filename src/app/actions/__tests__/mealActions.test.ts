import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockRequireUser, mockRevalidatePath, mockHasReachedMealLimit } = vi.hoisted(() => ({
  mockRequireUser: vi.fn(),
  mockRevalidatePath: vi.fn(),
  mockHasReachedMealLimit: vi.fn(),
}));

vi.mock('next/cache', () => ({
  revalidatePath: mockRevalidatePath,
}));

vi.mock('@/lib/supabase/require-user', () => ({
  requireUser: mockRequireUser,
}));

vi.mock('@/lib/subscription', () => ({
  hasReachedMealLimit: mockHasReachedMealLimit,
  MEAL_LIMIT_MESSAGE: 'Free plan is limited to 42 meals. Upgrade to premium to add more.',
}));

import { deleteMealAction, duplicateMealAction } from '../mealActions';

const MEAL_UUID = '11111111-2222-4333-8444-555555555555';

describe('mealActions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('deleteMealAction', () => {
    it('rejects invalid meal IDs before authenticating', async () => {
      const res = await deleteMealAction('not-a-uuid');
      expect(res.success).toBe(false);
      expect(mockRequireUser).not.toHaveBeenCalled();
    });

    it('returns Unauthorized when no user session exists', async () => {
      mockRequireUser.mockResolvedValue({ supabase: {}, user: null });

      const res = await deleteMealAction(MEAL_UUID);
      expect(res).toEqual({ success: false, error: 'Unauthorized', mealId: MEAL_UUID });
    });

    it('deletes the meal, removes its storage object when unshared, and revalidates /meals', async () => {
      const removeMock = vi.fn().mockResolvedValue({ error: null });
      let call = 0;
      mockRequireUser.mockResolvedValue({
        user: { id: 'user-1' },
        supabase: {
          from: vi.fn().mockImplementation(() => {
            call++;
            if (call === 1) {
              return {
                delete: vi.fn().mockReturnValue({
                  eq: vi.fn().mockReturnValue({
                    eq: vi.fn().mockReturnValue({
                      select: vi.fn().mockResolvedValue({
                        data: [
                          {
                            id: MEAL_UUID,
                            image_url:
                              'https://proj.supabase.co/storage/v1/object/public/meal-images/user-1/photo.webp?t=123',
                          },
                        ],
                        error: null,
                      }),
                    }),
                  }),
                }),
              };
            }
            return {
              select: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  eq: vi.fn().mockResolvedValue({ count: 0, error: null }),
                }),
              }),
            };
          }),
          storage: { from: vi.fn().mockReturnValue({ remove: removeMock }) },
        },
      });

      const res = await deleteMealAction(MEAL_UUID);
      expect(res).toEqual({ success: true, mealId: MEAL_UUID });
      expect(removeMock).toHaveBeenCalledWith(['user-1/photo.webp']);
      expect(mockRevalidatePath).toHaveBeenCalledWith('/meals');
    });

    it('skips storage removal when another duplicated meal still references the same image', async () => {
      const removeMock = vi.fn().mockResolvedValue({ error: null });
      let call = 0;
      mockRequireUser.mockResolvedValue({
        user: { id: 'user-1' },
        supabase: {
          from: vi.fn().mockImplementation(() => {
            call++;
            if (call === 1) {
              return {
                delete: vi.fn().mockReturnValue({
                  eq: vi.fn().mockReturnValue({
                    eq: vi.fn().mockReturnValue({
                      select: vi.fn().mockResolvedValue({
                        data: [
                          {
                            id: MEAL_UUID,
                            image_url:
                              'https://proj.supabase.co/storage/v1/object/public/meal-images/user-1/photo.webp',
                          },
                        ],
                        error: null,
                      }),
                    }),
                  }),
                }),
              };
            }
            return {
              select: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  eq: vi.fn().mockResolvedValue({ count: 1, error: null }),
                }),
              }),
            };
          }),
          storage: { from: vi.fn().mockReturnValue({ remove: removeMock }) },
        },
      });

      const res = await deleteMealAction(MEAL_UUID);
      expect(res).toEqual({ success: true, mealId: MEAL_UUID });
      expect(removeMock).not.toHaveBeenCalled();
    });

    it('succeeds even when image_url has malformed percent-encoding', async () => {
      const removeMock = vi.fn();
      mockRequireUser.mockResolvedValue({
        user: { id: 'user-1' },
        supabase: {
          from: vi.fn().mockReturnValue({
            delete: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  select: vi.fn().mockResolvedValue({
                    data: [
                      {
                        id: MEAL_UUID,
                        image_url:
                          'https://proj.supabase.co/storage/v1/object/public/meal-images/user-1/%ZZbad.webp',
                      },
                    ],
                    error: null,
                  }),
                }),
              }),
            }),
          }),
          storage: { from: vi.fn().mockReturnValue({ remove: removeMock }) },
        },
      });

      const res = await deleteMealAction(MEAL_UUID);
      expect(res).toEqual({ success: true, mealId: MEAL_UUID });
      expect(removeMock).not.toHaveBeenCalled();
      expect(mockRevalidatePath).toHaveBeenCalledWith('/meals');
    });
  });

  describe('duplicateMealAction', () => {
    it('blocks duplication when user has reached free-tier meal limit', async () => {
      mockHasReachedMealLimit.mockResolvedValue(true);
      mockRequireUser.mockResolvedValue({
        user: { id: 'user-1' },
        supabase: {
          from: vi.fn().mockReturnValue({
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  maybeSingle: vi.fn().mockResolvedValue({
                    data: {
                      name: 'Tacos',
                      meal_type: 'Dinner',
                      description: null,
                      ingredients: [],
                      instructions: null,
                      tags: [],
                      source_url: null,
                    },
                    error: null,
                  }),
                }),
              }),
            }),
          }),
        },
      });

      const res = await duplicateMealAction(MEAL_UUID);
      expect(res.success).toBe(false);
      expect(res.error).toContain('limited to 42 meals');
      expect(mockRevalidatePath).not.toHaveBeenCalled();
    });

    it('duplicates an owned meal and revalidates /meals', async () => {
      mockHasReachedMealLimit.mockResolvedValue(false);
      const copiedRow = {
        id: '22222222-3333-4444-8555-666666666666',
        user_id: 'user-1',
        name: 'Tacos (Copy)',
        meal_type: 'Dinner',
        description: null,
        ingredients: [{ name: 'beef', quantity: 500, unit: 'g' }],
        instructions: null,
        tags: ['mexican'],
        source_url: 'https://example.com/tacos',
        image_url: 'https://proj.supabase.co/storage/v1/object/public/meal-images/user-1/tacos.webp',
      };
      let call = 0;
      mockRequireUser.mockResolvedValue({
        user: { id: 'user-1' },
        supabase: {
          from: vi.fn().mockImplementation(() => {
            call++;
            if (call === 1) {
              return {
                select: vi.fn().mockReturnValue({
                  eq: vi.fn().mockReturnValue({
                    eq: vi.fn().mockReturnValue({
                      maybeSingle: vi.fn().mockResolvedValue({
                        data: {
                          name: 'Tacos',
                          meal_type: 'Dinner',
                          description: null,
                          ingredients: [{ name: 'beef', quantity: 500, unit: 'g' }],
                          instructions: null,
                          tags: ['mexican'],
                          source_url: 'https://example.com/tacos',
                          image_url: 'https://proj.supabase.co/storage/v1/object/public/meal-images/user-1/tacos.webp',
                        },
                        error: null,
                      }),
                    }),
                  }),
                }),
              };
            }
            return {
              insert: vi.fn().mockReturnValue({
                select: vi.fn().mockReturnValue({
                  single: vi.fn().mockResolvedValue({ data: copiedRow, error: null }),
                }),
              }),
            };
          }),
        },
      });

      const res = await duplicateMealAction(MEAL_UUID);
      expect(res.success).toBe(true);
      expect(res.meal?.name).toBe('Tacos (Copy)');
      expect(res.meal?.sourceUrl).toBe('https://example.com/tacos');
      expect(res.meal?.image_url).toBe('https://proj.supabase.co/storage/v1/object/public/meal-images/user-1/tacos.webp');
      expect(mockRevalidatePath).toHaveBeenCalledWith('/meals');
    });

    it('preserves prep_time_minutes, cook_time_minutes, and servings when duplicating', async () => {
      mockHasReachedMealLimit.mockResolvedValue(false);
      const insertMock = vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({
            data: {
              id: '22222222-3333-4444-8555-666666666666',
              user_id: 'user-1',
              name: 'Soup (Copy)',
              meal_type: 'Dinner',
              description: null,
              ingredients: [],
              instructions: null,
              tags: [],
              source_url: null,
              image_url: null,
              prep_time_minutes: 20,
              cook_time_minutes: 40,
              servings: 6,
            },
            error: null,
          }),
        }),
      });
      let call = 0;
      mockRequireUser.mockResolvedValue({
        user: { id: 'user-1' },
        supabase: {
          from: vi.fn().mockImplementation(() => {
            call++;
            if (call === 1) {
              return {
                select: vi.fn().mockReturnValue({
                  eq: vi.fn().mockReturnValue({
                    eq: vi.fn().mockReturnValue({
                      maybeSingle: vi.fn().mockResolvedValue({
                        data: {
                          name: 'Soup',
                          meal_type: 'Dinner',
                          description: null,
                          ingredients: [],
                          instructions: null,
                          tags: [],
                          source_url: null,
                          image_url: null,
                          prep_time_minutes: 20,
                          cook_time_minutes: 40,
                          servings: 6,
                        },
                        error: null,
                      }),
                    }),
                  }),
                }),
              };
            }
            return { insert: insertMock };
          }),
        },
      });

      const res = await duplicateMealAction(MEAL_UUID);
      expect(res.success).toBe(true);
      expect(insertMock).toHaveBeenCalledWith(
        expect.objectContaining({
          prep_time_minutes: 20,
          cook_time_minutes: 40,
          servings: 6,
        }),
      );
      expect(res.meal?.prep_time_minutes).toBe(20);
      expect(res.meal?.cook_time_minutes).toBe(40);
      expect(res.meal?.servings).toBe(6);
    });
  });
});

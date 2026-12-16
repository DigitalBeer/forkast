'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { format, parseISO, startOfWeek } from 'date-fns';
import { Share2 } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmationModal } from '@/components/common/ConfirmationModal';
import { queryKeys } from '@/lib/query-keys';

interface MealPlanActionsProps {
  mealPlanId: string;
  startDate: string;
  canPrint: boolean;
  onShare: () => void;
  onPrint: () => void;
  historyLabel?: string;
}

/**
 * Shared action bar for viewing a meal plan (/plan and /meal-plans/[id]).
 */
export function MealPlanActions({
  mealPlanId,
  startDate,
  canPrint,
  onShare,
  onPrint,
  historyLabel = 'Saved Plans',
}: MealPlanActionsProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [isDuplicating, setIsDuplicating] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  async function invalidatePlanQueries() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.mealPlans.historyRoot }),
      queryClient.invalidateQueries({ queryKey: queryKeys.mealPlans.latest }),
      queryClient.invalidateQueries({ queryKey: queryKeys.mealPlans.upcoming }),
    ]);
  }

  async function handleDelete() {
    if (isDeleting) return;
    setIsDeleting(true);

    try {
      const response = await fetch(`/api/meal-plans/${mealPlanId}`, {
        method: 'DELETE',
      });
      if (!response.ok) {
        if (response.status === 401) {
          throw new Error('Please log in to delete this meal plan');
        }
        if (response.status === 404) {
          throw new Error('Meal plan not found');
        }
        throw new Error('Failed to delete meal plan');
      }

      toast.success('Meal plan deleted');
      await invalidatePlanQueries();
      router.push('/meal-plans/history');
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : 'Failed to delete meal plan',
      );
    } finally {
      setIsDeleting(false);
      setDeleteModalOpen(false);
    }
  }

  async function handleDuplicate() {
    if (isDuplicating) return;

    setIsDuplicating(true);
    try {
      const fromWeekStart = format(
        startOfWeek(new Date(), { weekStartsOn: 1 }),
        'yyyy-MM-dd',
      );
      const response = await fetch(`/api/meal-plans/${mealPlanId}/duplicate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fromWeekStart }),
      });
      if (!response.ok) {
        if (response.status === 401) {
          throw new Error('Please log in to duplicate this meal plan');
        }
        throw new Error('Failed to duplicate meal plan');
      }

      const payload = (await response.json()) as {
        mealPlanId: string;
        weekStart: string;
      };
      await invalidatePlanQueries();
      toast.success(
        `Meal plan copied to the week of ${format(parseISO(payload.weekStart), 'd MMM')}`,
      );
      router.push(`/meal-plans/${payload.mealPlanId}`);
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : 'Failed to duplicate meal plan',
      );
    } finally {
      setIsDuplicating(false);
    }
  }

  return (
    <>
      <Link
        href={`/meal-plans/${mealPlanId}/shopping-list`}
        className="px-4 py-2 font-serif text-forkast-paper rounded wobble transition-opacity hover:opacity-90"
        style={{ background: 'var(--forkast-ink)' }}
        data-testid="shopping-list-button"
      >
        Shopping List
      </Link>
      <Link
        href={`/planner?start=${startDate}`}
        className="px-4 py-2 font-serif text-forkast-ink rounded wobble transition-colors hover:bg-muted"
        style={{ border: '1.3px solid var(--forkast-ink)' }}
        data-testid="edit-in-planner-button"
      >
        Edit in Planner
      </Link>
      <button
        type="button"
        onClick={onShare}
        className="flex items-center gap-1 px-4 py-2 font-serif text-forkast-ink rounded wobble transition-colors hover:bg-muted"
        style={{ border: '1.3px solid var(--forkast-ink)' }}
      >
        <Share2 className="w-4 h-4" />
        Share
      </button>
      <button
        type="button"
        onClick={onPrint}
        disabled={!canPrint}
        className="px-4 py-2 font-serif text-forkast-ink rounded wobble transition-colors hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed"
        style={{ border: '1.3px solid var(--forkast-ink)' }}
        data-testid="print-meal-plan"
      >
        Print
      </button>
      <button
        type="button"
        onClick={handleDuplicate}
        disabled={isDuplicating}
        className="px-4 py-2 font-serif text-cookbook-cream bg-cookbook-terracotta rounded wobble hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed transition-opacity"
        data-testid="duplicate-meal-plan"
      >
        {isDuplicating ? 'Duplicating...' : 'Duplicate'}
      </button>
      <button
        type="button"
        onClick={() => setDeleteModalOpen(true)}
        disabled={isDeleting}
        className="px-4 py-2 font-serif text-red-700 rounded wobble border border-red-300 hover:bg-red-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        data-testid="delete-meal-plan"
      >
        {isDeleting ? 'Deleting...' : 'Delete'}
      </button>
      <Link
        href="/meal-plans/history"
        className="px-4 py-2 font-serif text-forkast-ink rounded wobble transition-colors hover:bg-muted"
        style={{ border: '1.3px solid var(--forkast-ink)' }}
      >
        {historyLabel}
      </Link>

      <ConfirmationModal
        isOpen={deleteModalOpen}
        onClose={() => {
          if (!isDeleting) setDeleteModalOpen(false);
        }}
        onConfirm={handleDelete}
        title="Delete meal plan"
        description="This will permanently delete this saved meal plan. This cannot be undone."
        confirmText={isDeleting ? 'Deleting...' : 'Delete'}
        cancelText="Cancel"
      />
    </>
  );
}

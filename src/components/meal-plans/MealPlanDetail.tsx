'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { MealPlanView } from '@/components/meal-plans/MealPlanView';
import { MealPlanActions } from '@/components/meal-plans/MealPlanActions';
import { PaperPage } from '@/components/layout/PaperPage';
import { queryKeys } from '@/lib/query-keys';
import type { MealPlanData } from '@/types/meal';

export function MealPlanDetail({ mealPlanId }: { mealPlanId: string }) {
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);

  const {
    data: mealPlan,
    isLoading,
    error,
    refetch,
  } = useQuery<MealPlanData>({
    queryKey: queryKeys.mealPlans.detail(mealPlanId),
    queryFn: async () => {
      const response = await fetch(`/api/meal-plans/${mealPlanId}`);
      if (!response.ok) {
        if (response.status === 404) {
          throw new Error('Meal plan not found');
        }
        if (response.status === 401) {
          throw new Error('Please log in to view this meal plan');
        }
        throw new Error('Failed to load meal plan');
      }
      return (await response.json()) as MealPlanData;
    },
    staleTime: 60 * 1000,
  });

  if (isLoading) {
    return (
      <PaperPage>
        <div className="flex items-center justify-center py-32">
          <LoadingSpinner />
        </div>
      </PaperPage>
    );
  }

  if (error) {
    return (
      <PaperPage>
        <div className="flex items-center justify-center py-32">
          <ErrorMessage
            message={
              error instanceof Error ? error.message : 'Failed to load meal plan'
            }
            onRetry={() => refetch()}
          />
        </div>
      </PaperPage>
    );
  }

  if (!mealPlan) {
    return (
      <PaperPage>
        <div className="flex items-center justify-center py-32">
          <ErrorMessage message="Meal plan not found" />
        </div>
      </PaperPage>
    );
  }

  const canPrint = Object.keys(mealPlan.meals).length > 0;

  function handlePrint() {
    if (!canPrint) return;
    window.print();
  }

  return (
    <MealPlanView
      mealPlan={mealPlan}
      title="Meal Plan"
      isShareModalOpen={isShareModalOpen}
      onCloseShareModal={() => setIsShareModalOpen(false)}
      actions={
        <MealPlanActions
          mealPlanId={mealPlanId}
          startDate={mealPlan.startDate}
          canPrint={canPrint}
          onShare={() => setIsShareModalOpen(true)}
          onPrint={handlePrint}
          historyLabel="Back to History"
        />
      }
    />
  );
}

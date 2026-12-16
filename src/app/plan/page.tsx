'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { MealPlanView } from '@/components/meal-plans/MealPlanView';
import { MealPlanActions } from '@/components/meal-plans/MealPlanActions';
import { PaperPage } from '@/components/layout/PaperPage';
import { queryKeys } from '@/lib/query-keys';
import type { MealPlanData } from '@/types/meal';

export default function PlanViewPage() {
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const {
    data: mealPlan,
    isLoading,
    error,
    refetch,
  } = useQuery<MealPlanData | null>({
    queryKey: queryKeys.mealPlans.latest,
    queryFn: async () => {
      const response = await fetch('/api/meal-plans');
      if (!response.ok) {
        if (response.status === 401) {
          throw new Error('Please log in to view your meal plan');
        }
        throw new Error('Failed to load meal plan');
      }
      return response.json();
    },
    staleTime: 2 * 60 * 1000, // 2 minutes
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
          <div className="text-center">
            <p className="text-xl font-serif text-muted-foreground mb-6">
              You don&apos;t have an active meal plan yet.
            </p>
            <Link
              href="/planner"
              className="px-4 py-2 bg-primary text-primary-foreground font-serif font-medium rounded-md hover:bg-primary/90 transition-colors"
            >
              Create a Meal Plan
            </Link>
          </div>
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
      title="Your Meal Plan"
      isShareModalOpen={isShareModalOpen}
      onCloseShareModal={() => setIsShareModalOpen(false)}
      actions={
        <MealPlanActions
          mealPlanId={mealPlan.id}
          startDate={mealPlan.startDate}
          canPrint={canPrint}
          onShare={() => setIsShareModalOpen(true)}
          onPrint={handlePrint}
        />
      }
      footer={
        <div className="mt-8 text-center">
          <Link
            href="/"
            className="text-cookbook-terracotta hover:text-cookbook-terracotta/80 font-medium"
          >
            &larr; Back to Dashboard
          </Link>
        </div>
      }
    />
  );
}

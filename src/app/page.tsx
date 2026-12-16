'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { format, parseISO, startOfWeek, addWeeks } from 'date-fns';
import Link from 'next/link';
import { Utensils } from 'lucide-react';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { ShareModal } from '@/components/plan/ShareModal';
import { RecommendedMealsCard } from '@/components/recommendations/RecommendedMealsCard';
import { LandingPage } from '@/components/landing/LandingPage';
import { CurrentPlanCard } from '@/components/dashboard/CurrentPlanCard';
import { TimeSavedCard } from '@/components/dashboard/TimeSavedCard';
import { UpcomingWeeksCard } from '@/components/dashboard/UpcomingWeeksCard';
import { MealPhotosCarousel } from '@/components/dashboard/MealPhotosCarousel';
import { useAuthStore } from '@/store/auth';
import { PaperPage } from '@/components/layout/PaperPage';
import { queryKeys } from '@/lib/query-keys';
import { createClient } from '@/lib/supabase/client';
import type { MealPlanData, MealPlanMeal } from '@/types/meal';

interface MealPlanSummary {
  id: number;
  startDate: string;
  endDate: string;
  mealCount: number;
}

export default function DashboardPage() {
  const { user, loading: authLoading } = useAuthStore();

  // Show landing page for unauthenticated users
  if (!authLoading && !user) {
    return <LandingPage />;
  }

  // Show loading while auth state is initializing
  if (authLoading) {
    return (
      <PaperPage>
        <div className="flex items-center justify-center py-32">
          <LoadingSpinner />
        </div>
      </PaperPage>
    );
  }

  // Authenticated dashboard - extracted to keep hook count stable
  return <AuthenticatedDashboard />;
}

function AuthenticatedDashboard() {
  const user = useAuthStore(s => s.user);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);

  const { data: fullName } = useQuery<string | null>({
    queryKey: ['profile', 'fullName', user?.id],
    queryFn: async () => {
      if (!user) return null;
      const supabase = createClient();
      const { data } = await supabase
        .from('profiles')
        .select('full_name')
        .eq('id', user.id)
        .maybeSingle();
      const name = typeof data?.full_name === 'string' ? data.full_name.trim() : '';
      return name || null;
    },
    enabled: !!user,
    staleTime: 5 * 60 * 1000,
  });

  const {
    data: mealPlan,
    isLoading: planLoading,
    error: planError,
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
    staleTime: 2 * 60 * 1000,
  });

  const { data: upcomingPlans } = useQuery<MealPlanSummary[]>({
    queryKey: queryKeys.mealPlans.upcoming,
    queryFn: async () => {
      const response = await fetch('/api/meal-plans/history?limit=10');
      if (!response.ok) return [];
      const payload = (await response.json()) as {
        data?: Array<{
          id: string | number;
          startDate: string;
          endDate: string;
          summary?: { mealCount?: number };
        }>;
      };
      return (payload.data ?? []).map(plan => ({
        id: Number(plan.id),
        startDate: plan.startDate,
        endDate: plan.endDate,
        mealCount: plan.summary?.mealCount ?? 0,
      }));
    },
    staleTime: 5 * 60 * 1000,
  });

  // GET /api/meals returns a plain array of the user's meals.
  const { data: allMeals } = useQuery<MealPlanMeal[]>({
    queryKey: queryKeys.meals.all,
    queryFn: async () => {
      const response = await fetch('/api/meals');
      if (!response.ok) return [];
      const data = await response.json();
      return Array.isArray(data) ? data : [];
    },
    staleTime: 5 * 60 * 1000,
  });
  const userMeals = (allMeals ?? []).filter(m => m.image_url || m.thumbnail);
  const hasNoMeals = allMeals !== undefined && allMeals.length === 0;

  if (planLoading) {
    return (
      <PaperPage>
        <div className="flex items-center justify-center py-32">
          <LoadingSpinner />
        </div>
      </PaperPage>
    );
  }

  if (planError) {
    return (
      <PaperPage>
        <div className="flex items-center justify-center py-32">
          <ErrorMessage
            message={
              planError instanceof Error
                ? planError.message
                : 'Failed to load dashboard'
            }
            onRetry={() => refetch()}
          />
        </div>
      </PaperPage>
    );
  }

  // Calculate stats
  const totalMealsPlanned =
    upcomingPlans?.reduce((sum, p) => sum + (p.mealCount || 0), 0) || 0;

  // Get next 4 weeks
  const today = new Date();
  const next4Weeks = Array.from({ length: 4 }, (_, i) => {
    const weekStart = startOfWeek(addWeeks(today, i), { weekStartsOn: 1 });
    const weekEnd = addWeeks(weekStart, 1);
    weekEnd.setDate(weekEnd.getDate() - 1);
    const startStr = format(weekStart, 'yyyy-MM-dd');
    const matching = upcomingPlans?.find(p => p.startDate === startStr);
    return {
      start: startStr,
      end: format(weekEnd, 'yyyy-MM-dd'),
      label: format(weekStart, 'MMM d') + ' - ' + format(weekEnd, 'MMM d'),
      hasPlans: Boolean(matching),
      planId: matching ? String(matching.id) : undefined,
    };
  });

  // Empty state
  if (!mealPlan) {
    return (
      <PaperPage>
        <div className="max-w-6xl mx-auto">
          <div className="mb-8">
            <h1 className="text-4xl font-hand font-bold text-forkast-ink">
              Dashboard
            </h1>
            {fullName && (
              <p className="text-sm font-serif text-muted-foreground mt-1">
                Welcome back, {fullName}
              </p>
            )}
          </div>

          {hasNoMeals ? (
            <div className="mb-6 rounded-xl border-2 border-dashed border-primary/40 bg-primary/5 p-6">
              <h2 className="text-lg font-serif font-semibold text-foreground">
                Start by adding the meals your family eats
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Plans and shopping lists are built from your own meals. Add a few
                favourites first, then plan the week.
              </p>
              <Link
                href="/meals/new"
                className="mt-4 inline-block px-4 py-2 bg-primary text-primary-foreground font-medium rounded-md hover:bg-primary/90"
              >
                Add your first meal
              </Link>
            </div>
          ) : (
            <div className="flex items-center justify-center py-16">
              <div className="text-center">
                <Utensils className="w-16 h-16 text-cookbook-warm-gray/40 mx-auto mb-4" />
                <p className="text-xl font-serif text-muted-foreground mb-6">
                  Aww, you have no plans, why not make one?
                </p>
                <Link
                  href="/planner"
                  className="px-4 py-2 bg-primary text-primary-foreground font-serif font-medium rounded-md hover:bg-primary/90 transition-colors"
                >
                  Plan New Week
                </Link>
              </div>
            </div>
          )}
        </div>
      </PaperPage>
    );
  }

  // Calculate current plan stats
  const sortedDates = Object.keys(mealPlan.meals).sort();
  const weekRange =
    sortedDates.length > 0
      ? `${format(parseISO(sortedDates[0]), 'MMM d')} - ${format(parseISO(sortedDates[sortedDates.length - 1]), 'MMM d, yyyy')}`
      : '';

  let currentPlanMealCount = 0;
  sortedDates.forEach(date => {
    const dayMeals = mealPlan.meals[date];
    if (dayMeals?.breakfast) currentPlanMealCount++;
    if (dayMeals?.lunch) currentPlanMealCount++;
    if (dayMeals?.dinner) currentPlanMealCount++;
  });

  const sampleMeals: string[] = [];
  for (const date of sortedDates) {
    const dayMeals = mealPlan.meals[date];
    if (dayMeals?.breakfast) sampleMeals.push(dayMeals.breakfast.name);
    if (dayMeals?.lunch) sampleMeals.push(dayMeals.lunch.name);
    if (dayMeals?.dinner) sampleMeals.push(dayMeals.dinner.name);
    if (sampleMeals.length >= 3) break;
  }

  return (
    <PaperPage>
      <div className="max-w-6xl mx-auto">
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-4xl font-hand font-bold text-forkast-ink">
              Dashboard
            </h1>
            {fullName && (
              <p className="text-sm font-serif text-muted-foreground mt-1">
                Welcome back, {fullName}
              </p>
            )}
          </div>
          <Link
            href={hasNoMeals ? '/meals/new' : '/planner'}
            className="px-4 py-2 bg-primary text-primary-foreground font-medium rounded-md hover:bg-primary/90 transition-colors"
          >
            {hasNoMeals ? 'Add a Meal' : 'Plan New Week'}
          </Link>
        </div>

        {hasNoMeals && (
          <div className="mb-6 rounded-xl border-2 border-dashed border-primary/40 bg-primary/5 p-6">
            <h2 className="text-lg font-serif font-semibold text-foreground">
              Start by adding the meals your family eats
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Plans and shopping lists are built from your own meals. Add a few
              favourites first, then plan the week.
            </p>
            <Link
              href="/meals/new"
              className="mt-4 inline-block px-4 py-2 bg-primary text-primary-foreground font-medium rounded-md hover:bg-primary/90"
            >
              Add your first meal
            </Link>
          </div>
        )}

        {/* Widget Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <CurrentPlanCard
            mealPlanId={mealPlan.id}
            weekRange={weekRange}
            mealCount={currentPlanMealCount}
            sampleMeals={sampleMeals}
            onShare={() => setIsShareModalOpen(true)}
          />

          <TimeSavedCard totalMealsPlanned={totalMealsPlanned} />

          <UpcomingWeeksCard weeks={next4Weeks} />

          <MealPhotosCarousel meals={userMeals} />

          <RecommendedMealsCard />
        </div>

        {/* Share Modal */}
        {mealPlan && (
          <ShareModal
            isOpen={isShareModalOpen}
            onClose={() => setIsShareModalOpen(false)}
            mealPlanId={mealPlan.id}
          />
        )}
      </div>
    </PaperPage>
  );
}

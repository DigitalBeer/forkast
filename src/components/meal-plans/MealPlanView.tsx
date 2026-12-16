'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { format, parseISO } from 'date-fns';
import { PaperPage } from '@/components/layout/PaperPage';
import { MealTypeIcon } from '@/components/ui/MealTypeIcon';
import { MealImage } from '@/components/meals/MealImage';
import { PrintableMealPlan } from '@/components/meal-plans/PrintableMealPlan';
import { ShareModal } from '@/components/plan/ShareModal';
import type { MealPlanData, MealPlanMeal } from '@/types/meal';

export interface MealPlanViewProps {
  mealPlan: MealPlanData;
  title: string;
  actions: ReactNode;
  footer?: ReactNode;
  isShareModalOpen: boolean;
  onCloseShareModal: () => void;
  extraModals?: ReactNode;
}

export function MealPlanView({
  mealPlan,
  title,
  actions,
  footer,
  isShareModalOpen,
  onCloseShareModal,
  extraModals,
}: MealPlanViewProps) {
  const sortedDates = Object.keys(mealPlan.meals).sort();
  const weekRange = `${format(parseISO(mealPlan.startDate), 'MMM d')} - ${format(parseISO(mealPlan.endDate), 'MMM d, yyyy')}`;

  return (
    <>
      <PaperPage className="print:hidden">
        <div className="max-w-6xl mx-auto">
          <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 mb-8">
            <div>
              <h1 className="text-4xl font-hand font-bold text-forkast-ink">
                {title}
              </h1>
              <p className="font-serif text-muted-foreground mt-1">
                {weekRange}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              {actions}
            </div>
          </div>

          <div className="space-y-4">
            {sortedDates.map(date => {
              const dayMeals = mealPlan.meals[date];
              const hasMeals =
                dayMeals?.breakfast || dayMeals?.lunch || dayMeals?.dinner;
              if (!hasMeals) return null;

              return (
                <div
                  key={date}
                  className="rounded wobble p-5"
                  style={{
                    background: 'rgba(168,50,50,0.04)',
                    border: '1.4px solid var(--forkast-rule)',
                  }}
                >
                  <h2 className="text-xl font-hand font-bold text-forkast-ink mb-4">
                    {format(parseISO(date), 'EEEE, MMMM d')}
                  </h2>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {dayMeals?.breakfast && (
                      <MealPlanCard
                        meal={dayMeals.breakfast}
                        mealType="Breakfast"
                      />
                    )}
                    {dayMeals?.lunch && (
                      <MealPlanCard meal={dayMeals.lunch} mealType="Lunch" />
                    )}
                    {dayMeals?.dinner && (
                      <MealPlanCard meal={dayMeals.dinner} mealType="Dinner" />
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {sortedDates.length === 0 && (
            <div className="text-center py-12">
              <p className="text-muted-foreground">
                No meals planned for this week.
              </p>
            </div>
          )}

          {footer}
        </div>
      </PaperPage>

      <ShareModal
        isOpen={isShareModalOpen}
        onClose={onCloseShareModal}
        mealPlanId={mealPlan.id}
      />

      {extraModals}

      <PrintableMealPlan mealPlan={mealPlan} />
    </>
  );
}

function MealPlanCard({
  meal,
  mealType,
}: {
  meal: MealPlanMeal;
  mealType: string;
}) {
  return (
    <Link
      href={`/meals/${meal.id}`}
      className="block rounded p-4 wobble transition-colors hover:bg-forkast-crimson/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      style={{ border: '1px solid var(--forkast-rule)' }}
    >
      <div className="flex items-start gap-3">
        <MealImage
          src={meal.thumbnail}
          alt={meal.name}
          size="thumbnail"
          mealName={meal.name}
          mealType={mealType}
          className="!w-16 !h-16 rounded-md"
        />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 mb-1">
            <MealTypeIcon type={mealType} size="sm" />
            <p className="text-xs font-serif text-forkast-forest uppercase tracking-widest">
              {mealType}
            </p>
          </div>
          <h3 className="text-base font-hand font-bold text-forkast-ink truncate">
            {meal.name}
          </h3>
        </div>
      </div>
    </Link>
  );
}

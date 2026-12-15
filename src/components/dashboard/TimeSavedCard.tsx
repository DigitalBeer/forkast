'use client';

import { Clock } from 'lucide-react';

interface TimeSavedCardProps {
  totalMealsPlanned: number;
  minutesPerMeal?: number;
}

export function TimeSavedCard({
  totalMealsPlanned,
  minutesPerMeal = 15,
}: TimeSavedCardProps) {
  const timeSavedMinutes = totalMealsPlanned * minutesPerMeal;
  const timeSavedHours = Math.round((timeSavedMinutes / 60) * 10) / 10;

  return (
    <div className="bg-card rounded-xl shadow-sm border border-border p-6">
      <div className="flex items-center gap-3 mb-4">
        <div className="p-2 bg-cookbook-sage/10 rounded-lg">
          <Clock className="w-5 h-5 text-cookbook-sage" />
        </div>
        <h2 className="text-lg font-serif font-semibold text-foreground">
          Time Saved
        </h2>
      </div>

      <div className="flex items-baseline gap-2 mb-2">
        <span className="text-3xl font-bold text-cookbook-sage">
          {timeSavedHours}
        </span>
        <span className="text-muted-foreground">hours</span>
      </div>

      <p className="text-sm text-muted-foreground">
        Based on {totalMealsPlanned} meals planned
      </p>
      <p className="text-xs text-muted-foreground/70 mt-1">
        (~{minutesPerMeal} min saved per meal)
      </p>
    </div>
  );
}

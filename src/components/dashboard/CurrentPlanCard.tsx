'use client';

import Link from 'next/link';
import { Calendar, Share2 } from 'lucide-react';

interface CurrentPlanCardProps {
  mealPlanId: string;
  weekRange: string;
  mealCount: number;
  sampleMeals: string[];
  onShare: () => void;
}

export function CurrentPlanCard({
  mealPlanId,
  weekRange,
  mealCount,
  sampleMeals,
  onShare,
}: CurrentPlanCardProps) {
  return (
    <div className="bg-card rounded-xl shadow-sm border border-border p-6 lg:col-span-2">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-4">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-cookbook-terracotta/10 rounded-lg">
            <Calendar className="w-5 h-5 text-cookbook-terracotta" />
          </div>
          <div>
            <h2 className="text-lg font-serif font-semibold text-foreground">
              Current Plan
            </h2>
            <p className="text-sm text-muted-foreground">{weekRange}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onShare}
            className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground font-medium"
          >
            <Share2 className="w-4 h-4" />
            Share
          </button>
          <Link
            href="/plan"
            className="text-sm text-cookbook-terracotta hover:text-cookbook-terracotta/80 font-medium"
          >
            View Full Plan →
          </Link>
          <Link
            href={`/meal-plans/${mealPlanId}/shopping-list`}
            className="text-sm text-cookbook-terracotta hover:text-cookbook-terracotta/80 font-medium"
          >
            Shopping list
          </Link>
        </div>
      </div>

      <div className="flex items-center gap-4 mb-4">
        <span className="text-3xl font-bold text-foreground">{mealCount}</span>
        <span className="text-muted-foreground">meals planned</span>
      </div>

      {sampleMeals.length > 0 && (
        <p className="text-sm text-muted-foreground">
          <span className="font-medium">Preview:</span> {sampleMeals.join(', ')}
        </p>
      )}
    </div>
  );
}

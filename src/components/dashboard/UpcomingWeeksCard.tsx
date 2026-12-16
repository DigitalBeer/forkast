'use client';

import Link from 'next/link';
import { TrendingUp } from 'lucide-react';

export interface UpcomingWeekSummary {
  start: string;
  end: string;
  label: string;
  hasPlans: boolean;
  planId?: string;
}

interface UpcomingWeeksCardProps {
  weeks: UpcomingWeekSummary[];
}

export function UpcomingWeeksCard({ weeks }: UpcomingWeeksCardProps) {
  return (
    <div className="bg-card rounded-xl shadow-sm border border-border p-6 lg:col-span-2">
      <div className="flex items-center gap-3 mb-4">
        <div className="p-2 bg-meal-dinner/10 rounded-lg">
          <TrendingUp className="w-5 h-5 text-meal-dinner" />
        </div>
        <h2 className="text-lg font-serif font-semibold text-foreground">
          Upcoming Weeks
        </h2>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {weeks.map((week, i) => (
          <div
            key={week.start}
            className={`p-3 rounded-lg border ${
              week.hasPlans
                ? 'bg-cookbook-sage/5 border-cookbook-sage/30'
                : 'bg-muted/50 border-border'
            }`}
          >
            <p className="text-xs text-muted-foreground mb-1">
              {i === 0 ? 'This Week' : i === 1 ? 'Next Week' : `Week ${i + 1}`}
            </p>
            <p className="text-sm font-medium text-foreground">{week.label}</p>
            <p
              className={`text-xs mt-1 ${
                week.hasPlans
                  ? 'text-cookbook-sage'
                  : 'text-muted-foreground/60'
              }`}
            >
              {week.hasPlans ? '✓ Planned' : 'No plan'}
            </p>
            {week.hasPlans ? (
              <div className="mt-1 flex items-center gap-3">
                {week.planId && (
                  <Link
                    href={`/meal-plans/${week.planId}`}
                    className="text-xs text-cookbook-terracotta hover:underline"
                  >
                    View plan
                  </Link>
                )}
                <Link
                  href={`/planner?start=${week.start}`}
                  className="text-xs text-muted-foreground hover:text-foreground hover:underline"
                >
                  Edit
                </Link>
              </div>
            ) : (
              <Link
                href={`/planner?start=${week.start}`}
                className="text-xs text-cookbook-terracotta hover:underline mt-1 inline-block"
              >
                Plan now
              </Link>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

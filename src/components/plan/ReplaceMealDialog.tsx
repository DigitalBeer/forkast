'use client';

import { format, parseISO } from 'date-fns';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogClose,
} from '@/components/ui/dialog';
import type { Meal, MealType } from '@/types/meal';
import type { PlannerMeals } from '@/lib/meal-plan/plan-edits';

interface ReplaceMealDialogProps {
  /** The meal waiting to be placed, or null when the dialog is closed. */
  pending: { meal: Meal; slotType: MealType } | null;
  weekDays: string[];
  meals: PlannerMeals;
  onReplace: (day: string) => void;
  onClose: () => void;
}

/** Shown when a meal added from the Meals page has no free slot of its type this week. */
export function ReplaceMealDialog({
  pending,
  weekDays,
  meals,
  onReplace,
  onClose,
}: ReplaceMealDialogProps) {
  return (
    <Dialog
      open={!!pending}
      onOpenChange={open => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-serif">Replace a {pending?.slotType}</DialogTitle>
          <DialogDescription>
            All {pending?.slotType} slots are full this week. Choose a day to replace with{' '}
            &ldquo;{pending?.meal.name}&rdquo;:
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2 max-h-60 overflow-y-auto">
          {pending &&
            weekDays
              .filter(day => meals[day]?.[pending.slotType])
              .map(day => (
                <div
                  key={day}
                  className="flex items-center justify-between p-2 border border-gray-200 rounded"
                >
                  <div className="text-sm">
                    <span className="font-medium">{format(parseISO(day), 'EEEE')}</span>
                    <span className="text-gray-500 ml-2">
                      {meals[day]?.[pending.slotType]?.name}
                    </span>
                  </div>
                  <button
                    onClick={() => onReplace(day)}
                    className="px-3 py-1 text-sm bg-forkast-crimson text-white rounded hover:opacity-90"
                  >
                    Replace
                  </button>
                </div>
              ))}
        </div>
        <DialogClose asChild>
          <button className="mt-2 px-4 py-2 text-sm text-gray-600 hover:underline font-serif">
            Cancel
          </button>
        </DialogClose>
      </DialogContent>
    </Dialog>
  );
}

'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Sparkles, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { format, parseISO } from 'date-fns';
import { toast } from 'sonner';
import { WeeklyCalendar } from '@/components/plan/WeeklyCalendar';
import { MealSuggestionPanel } from '@/components/plan/MealSuggestionPanel';
import { PlannerFilterBar } from '@/components/plan/PlannerFilterBar';
import { ReplaceMealDialog } from '@/components/plan/ReplaceMealDialog';
import { PlannerSelectionContext } from '@/components/plan/PlannerSelection';
import { PaperPage } from '@/components/layout/PaperPage';
import type { Meal, MealType } from '@/types/meal';
import { MealHistoryService } from '@/lib/data/meal-history.service';
import { markMealCooked } from '@/lib/data/meals';
import { autoFillWeekSlots } from '@/lib/meal-plan/autofill';
import {
  firstEmptySlot,
  placeMeal,
  removeMeal,
  replaceMeal,
  swapMeals,
  weekDates,
  type PlannerMeals,
} from '@/lib/meal-plan/plan-edits';
import { queryKeys } from '@/lib/query-keys';
import { useAuthStore } from '@/store/auth';
import { normalizeDietaryPreferences } from '@/lib/data/dietary-options';
import { usePlannerUrlState } from '@/hooks/planner/usePlannerUrlState';
import { useWeekPlan } from '@/hooks/planner/useWeekPlan';
import { useUndoableEdit } from '@/hooks/planner/useUndoableEdit';
import { usePlannerSuggestions } from '@/hooks/planner/usePlannerSuggestions';

const ADD_MEAL_STORAGE_KEY = 'addMealToPlan';

export default function PlannerPage() {
  const router = useRouter();
  const user = useAuthStore(s => s.user);

  const filters = usePlannerUrlState();
  const { weekStart, addMealRequested, clearAddMealParam } = filters;
  const weekDays = useMemo(() => weekDates(weekStart), [weekStart]);

  const { meals, setMeals, planLoaded, savePlan } = useWeekPlan(weekStart);
  const { captureUndo, showUndoToast } = useUndoableEdit<PlannerMeals>(setMeals);
  const {
    suggestions,
    allSuggestions,
    error: suggestionsError,
  } = usePlannerSuggestions({
    enabled: !!user,
    dietaryTypes: filters.dietaryTypes,
    mealTypes: filters.mealTypes,
    mealCount: filters.mealCount,
  });

  const { data: allMeals = [], isLoading: allMealsLoading } = useQuery<Meal[]>({
    queryKey: queryKeys.meals.all,
    queryFn: async () => {
      const response = await fetch('/api/meals');
      if (!response.ok) return [];
      const data = await response.json();
      return Array.isArray(data) ? data : [];
    },
    enabled: !!user,
    staleTime: 5 * 60 * 1000,
  });

  // Pre-fill the dietary filter from the profile (visible as selected chips).
  const { applyProfileDietary } = filters;
  useEffect(() => {
    if (!user) return;
    fetch('/api/profile/preferences')
      .then(r => (r.ok ? r.json() : null))
      .then(data => applyProfileDietary(normalizeDietaryPreferences(data?.dietaryPreferences)))
      .catch(() => {});
  }, [user, applyProfileDietary]);

  const [hoveredSlotId, setHoveredSlotId] = useState<string | null>(null);
  const [selectedMeal, setSelectedMeal] = useState<Meal | null>(null);

  // Escape cancels a tap-to-place selection.
  useEffect(() => {
    if (!selectedMeal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedMeal(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedMeal]);

  const placeSelected = (date: string, slot: MealType) => {
    if (!selectedMeal) return;
    const meal = selectedMeal;
    if (meals[date]?.[slot]) captureUndo(meals);
    setMeals(prev => placeMeal(prev, date, slot, meal));
    setSelectedMeal(null);
    toast.success(`Added "${meal.name}" to ${format(parseISO(date), 'EEEE')} ${slot}`);
  };
  const [isSaving, setIsSaving] = useState(false);
  const [replaceDialogMeal, setReplaceDialogMeal] = useState<{
    meal: Meal;
    slotType: MealType;
  } | null>(null);

  const handleWeekStartChange = (next: string) => {
    filters.changeWeekStart(next);
    setHoveredSlotId(null);
  };

  const handleSavePlan = async () => {
    setIsSaving(true);
    try {
      await savePlan();
      toast.success('Meal plan saved successfully!');
      router.push('/plan');
    } catch (error) {
      console.error('Error saving meal plan:', error);
      toast.error(error instanceof Error ? error.message : 'Failed to save meal plan');
    } finally {
      setIsSaving(false);
    }
  };

  // ?addMeal=1 from the Meals page: put the stored meal into the first free
  // slot of its type, or ask which day to replace if they are all full.
  const addMealHandledRef = useRef(false);
  useEffect(() => {
    if (addMealHandledRef.current || !planLoaded || !addMealRequested) return;

    const stored = sessionStorage.getItem(ADD_MEAL_STORAGE_KEY);
    if (!stored) return;
    sessionStorage.removeItem(ADD_MEAL_STORAGE_KEY);
    addMealHandledRef.current = true;

    let meal: Meal;
    try {
      meal = JSON.parse(stored) as Meal;
    } catch {
      return;
    }

    const slotType: MealType =
      meal.meal_type === 'Breakfast' || meal.meal_type === 'Lunch' || meal.meal_type === 'Dinner'
        ? meal.meal_type
        : 'Dinner';

    // Prefer today onwards: earlier days this week have already happened.
    const today = format(new Date(), 'yyyy-MM-dd');
    const upcomingDays = weekDays.filter(day => day >= today);
    const free =
      firstEmptySlot(meals, upcomingDays, [slotType]) ??
      firstEmptySlot(meals, weekDays, [slotType]);
    if (!free) {
      setReplaceDialogMeal({ meal, slotType });
      return;
    }

    setMeals(prev => placeMeal(prev, free.date, free.slot, meal));
    toast.success(`Added "${meal.name}" to ${format(parseISO(free.date), 'EEEE')} ${slotType}`);
    clearAddMealParam();
  }, [planLoaded, addMealRequested, meals, weekDays, setMeals, clearAddMealParam]);

  const handleMealDrop = (date: string, mealType: MealType, meal: Meal) => {
    setMeals(prev => placeMeal(prev, date, mealType, meal));
  };

  const handleRemove = (date: string, mealType: MealType) => {
    setMeals(prev => removeMeal(prev, date, mealType));
  };

  const handleDuplicate = (_date: string, _mealType: MealType, meal: Meal) => {
    const free = firstEmptySlot(meals, weekDays);
    if (free) handleMealDrop(free.date, free.slot, meal);
  };

  const handleMealSwap = (
    sourceDate: string,
    sourceMealType: MealType,
    targetDate: string,
    targetMealType: MealType,
  ) => {
    captureUndo(meals);
    setMeals(prev =>
      swapMeals(
        prev,
        { date: sourceDate, slot: sourceMealType },
        { date: targetDate, slot: targetMealType },
      ),
    );
    showUndoToast('Swap done.');
  };

  const handleMealReplace = (
    sourceDate: string,
    sourceMealType: MealType,
    targetDate: string,
    targetMealType: MealType,
    meal: Meal,
  ) => {
    captureUndo(meals);
    setMeals(prev =>
      replaceMeal(
        prev,
        { date: sourceDate, slot: sourceMealType },
        { date: targetDate, slot: targetMealType },
        meal,
      ),
    );
    showUndoToast('Replace done.');
  };

  const handleCooked = async (date: string, mealType: MealType, meal: Meal) => {
    const result = await markMealCooked(meal.id, { date, mealType, source: 'meal-plan' });
    if (result.success) {
      toast.success(`Marked "${meal.name}" as cooked`);
    } else {
      toast.error(result.error ?? 'Failed to mark meal as cooked');
    }
  };

  const handleSkip = async (date: string, mealType: MealType, meal: Meal) => {
    try {
      await MealHistoryService.recordMealAction(meal.id, 'skipped', {
        date,
        mealType,
        source: 'meal-plan',
      });
      handleRemove(date, mealType);
      toast.success(`Skipped "${meal.name}"`);
    } catch (error) {
      console.error('Failed to record skip action:', error);
    }
  };

  const closeReplaceDialog = () => {
    clearAddMealParam();
    setReplaceDialogMeal(null);
  };

  const handleReplaceFromDialog = (day: string) => {
    if (!replaceDialogMeal) return;
    captureUndo(meals);
    setMeals(prev => placeMeal(prev, day, replaceDialogMeal.slotType, replaceDialogMeal.meal));
    closeReplaceDialog();
    showUndoToast(`Replaced with "${replaceDialogMeal.meal.name}"`);
  };

  const hasMealsOnBoard = useMemo(
    () =>
      Object.values(meals).some(dayMeals =>
        Object.values(dayMeals ?? {}).some(Boolean),
      ),
    [meals],
  );

  const handleAutoFillWeek = () => {
    const { nextMeals, addedCount } = autoFillWeekSlots({
      weekDays,
      existingMeals: meals,
      pool: allSuggestions,
      mealTypes: filters.mealTypes,
    });

    if (addedCount === 0) {
      toast.info('No empty matching slots or meals available to auto-fill.');
      return;
    }

    captureUndo(meals);
    setMeals(nextMeals);
    showUndoToast(
      `Auto-filled ${addedCount} ${addedCount === 1 ? 'slot' : 'slots'}.`,
    );
  };

  const handleClearWeek = () => {
    if (!hasMealsOnBoard) return;
    captureUndo(meals);
    setMeals({});
    showUndoToast('Cleared the week.');
  };

  return (
    <PlannerSelectionContext.Provider
      value={{ selectedMeal, selectMeal: setSelectedMeal, placeSelected }}
    >
    <PaperPage>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <div className="text-xs font-serif uppercase tracking-widest text-forkast-forest mb-1">
              The Week Ahead
            </div>
            <h1 className="font-hand text-5xl font-bold text-forkast-ink leading-none">
              Plan Your Meals
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleAutoFillWeek}
              className="inline-flex items-center gap-2 px-4 py-2 rounded font-serif text-sm bg-forkast-forest text-forkast-paper hover:opacity-90 transition-opacity shadow-sm wobble"
            >
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              Auto-fill week
            </button>
            <button
              type="button"
              onClick={handleClearWeek}
              disabled={!hasMealsOnBoard}
              className="inline-flex items-center gap-2 px-4 py-2 rounded font-serif text-sm border border-forkast-rule text-forkast-crimson hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed transition-colors wobble"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
              Clear week
            </button>
          </div>
        </div>

        <PlannerFilterBar
          weekStart={weekStart}
          onWeekStartChange={handleWeekStartChange}
          mealTypes={filters.mealTypes}
          onMealTypesChange={filters.changeMealTypes}
          dietaryTypes={filters.dietaryTypes}
          onDietaryTypesChange={filters.changeDietaryTypes}
          mealCount={filters.mealCount}
          onMealCountChange={filters.setMealCount}
          dietaryFromProfile={filters.dietaryFromProfile}
          filtersActive={filters.filtersActive}
          onClearFilters={filters.clearFilters}
        />

        {suggestionsError && (
          <div className="bg-red-50 border border-red-200 rounded p-4 text-red-800 font-serif">
            {suggestionsError}
          </div>
        )}

        {selectedMeal && (
          <div
            role="status"
            className="sticky top-16 z-20 flex items-center justify-between gap-3 rounded border border-primary bg-primary/10 px-4 py-2 text-sm"
          >
            <span>
              Tap a slot to place <strong>{selectedMeal.name}</strong>
            </span>
            <button
              type="button"
              onClick={() => setSelectedMeal(null)}
              className="text-primary underline"
            >
              Cancel
            </button>
          </div>
        )}

        {/* Main Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Calendar - Takes 2 columns on large screens */}
          <div className="lg:col-span-2 order-2 lg:order-1">
            <WeeklyCalendar
              weekStart={weekStart}
              meals={meals}
              onMealDrop={handleMealDrop}
              onMealSwap={handleMealSwap}
              onMealReplace={handleMealReplace}
              onRemove={handleRemove}
              onDuplicate={handleDuplicate}
              onCooked={handleCooked}
              onSkip={handleSkip}
              onHover={setHoveredSlotId}
              hoveredSlotId={hoveredSlotId}
            />
          </div>

          {/* Suggestions Panel - first on phones so it's reachable */}
          <div className="lg:col-span-1 order-1 lg:order-2">
            <MealSuggestionPanel
              suggestions={suggestions}
              allMeals={allMeals}
              isLoadingAllMeals={allMealsLoading}
            />
          </div>
        </div>

        {/* Footer Actions */}
        <div className="fixed bottom-0 left-0 right-0 p-4 bg-forkast-paper border-t border-forkast-rule shadow-lg z-30 sm:relative sm:bg-transparent sm:border-0 sm:shadow-none sm:p-0">
          <div className="flex justify-end gap-4">
            <button
              onClick={handleSavePlan}
              disabled={isSaving}
              className="flex-1 sm:flex-none px-6 py-3 bg-cookbook-terracotta text-cookbook-cream font-hand rounded hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed shadow-sm transition-opacity text-xl flex items-center justify-center gap-2 wobble"
              style={{ transform: 'rotate(-1deg)' }}
            >
              {isSaving ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  Saving...
                </>
              ) : (
                'Save Plan →'
              )}
            </button>
          </div>
        </div>
      </div>

      <ReplaceMealDialog
        pending={replaceDialogMeal}
        weekDays={weekDays}
        meals={meals}
        onReplace={handleReplaceFromDialog}
        onClose={closeReplaceDialog}
      />
    </PaperPage>
    </PlannerSelectionContext.Provider>
  );
}

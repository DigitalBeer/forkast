'use client';

import { DIETARY_TYPES, type DietaryType } from '@/types/meal';
import { ALL_MEAL_TYPES } from '@/hooks/planner/usePlannerUrlState';

const MEAL_TYPE_OPTIONS = [ALL_MEAL_TYPES, 'Breakfast', 'Lunch', 'Dinner'];

interface PlannerFilterBarProps {
  weekStart: string;
  onWeekStartChange: (next: string) => void;
  mealTypes: string[];
  onMealTypesChange: (types: string[]) => void;
  dietaryTypes: DietaryType[];
  onDietaryTypesChange: (types: DietaryType[]) => void;
  mealCount: number;
  onMealCountChange: (count: number) => void;
  filtersActive: boolean;
  onClearFilters: () => void;
}

/** Week picker plus the suggestion filters shown above the planner calendar. */
export function PlannerFilterBar({
  weekStart,
  onWeekStartChange,
  mealTypes,
  onMealTypesChange,
  dietaryTypes,
  onDietaryTypesChange,
  mealCount,
  onMealCountChange,
  filtersActive,
  onClearFilters,
}: PlannerFilterBarProps) {
  const toggleMealType = (type: string) => {
    if (type === ALL_MEAL_TYPES) {
      onMealTypesChange([ALL_MEAL_TYPES]);
      return;
    }
    const isSelected = mealTypes.includes(type);
    const updated = isSelected
      ? mealTypes.filter(t => t !== type && t !== ALL_MEAL_TYPES)
      : mealTypes.includes(ALL_MEAL_TYPES)
        ? [type]
        : [...mealTypes.filter(t => t !== ALL_MEAL_TYPES), type];
    onMealTypesChange(updated.length > 0 ? updated : [ALL_MEAL_TYPES]);
  };

  const toggleDietary = (diet: DietaryType) => {
    onDietaryTypesChange(
      dietaryTypes.includes(diet)
        ? dietaryTypes.filter(d => d !== diet)
        : [...dietaryTypes, diet],
    );
  };

  return (
    <div
      className="rounded p-4 md:p-5 wobble"
      style={{
        background: 'rgba(168,50,50,0.04)',
        border: '1.4px solid var(--forkast-rule)',
      }}
    >
      <div className="flex flex-col lg:flex-row lg:items-end gap-4">
        {/* Week Start */}
        <div className="w-full lg:w-56">
          <label className="block text-xs font-serif uppercase tracking-widest text-forkast-forest mb-2">
            Week starting
          </label>
          <input
            type="date"
            value={weekStart}
            onChange={e => onWeekStartChange(e.target.value)}
            className="w-full px-3 py-1 text-sm border-b-2 border-forkast-ink bg-transparent font-hand text-base focus:outline-none focus:border-forkast-crimson"
            data-testid="plan-week-start"
          />
        </div>

        {/* Meal Type Filters */}
        <div className="flex-1">
          <label className="block text-xs font-serif uppercase tracking-widest text-forkast-ink mb-2">
            Meal Types
          </label>
          <div className="flex flex-wrap gap-2">
            {MEAL_TYPE_OPTIONS.map(type => {
              const isSelected = mealTypes.includes(type);
              return (
                <button
                  key={type}
                  onClick={() => toggleMealType(type)}
                  className={`px-3 py-1 text-sm rounded-full transition-colors font-serif wobble ${
                    isSelected ? 'text-forkast-paper' : 'text-forkast-ink hover:bg-muted'
                  }`}
                  style={
                    isSelected
                      ? { background: 'var(--forkast-ink)', border: '1.3px solid var(--forkast-ink)' }
                      : { border: '1.3px solid var(--forkast-ink)' }
                  }
                >
                  {type}
                </button>
              );
            })}
          </div>
        </div>

        {/* Dietary Filters */}
        <div className="flex-1">
          <label className="block text-xs font-serif uppercase tracking-widest text-forkast-forest mb-2">
            Dietary Preferences
          </label>
          <div className="flex flex-wrap gap-2">
            {DIETARY_TYPES.map(diet => {
              const isSelected = dietaryTypes.includes(diet);
              return (
                <button
                  key={diet}
                  onClick={() => toggleDietary(diet)}
                  className={`px-3 py-1 text-sm rounded-full transition-colors font-serif wobble ${
                    isSelected ? 'text-forkast-paper' : 'text-forkast-forest hover:bg-muted'
                  }`}
                  style={
                    isSelected
                      ? { background: 'var(--forkast-forest)', border: '1.3px solid var(--forkast-forest)' }
                      : { border: '1.3px solid var(--forkast-forest)' }
                  }
                >
                  {diet}
                </button>
              );
            })}
          </div>
        </div>

        {/* Meal Count Selector */}
        <div className="w-32">
          <label className="block text-xs font-serif uppercase tracking-widest text-forkast-ink mb-2">
            Meal Count
          </label>
          <input
            type="number"
            min="1"
            max="14"
            value={mealCount}
            onChange={e =>
              onMealCountChange(Math.min(14, Math.max(1, parseInt(e.target.value) || 1)))
            }
            className="w-full px-3 py-1 text-sm border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
          />
        </div>

        {/* Clear Filters */}
        <div className="flex items-end gap-2">
          {filtersActive && (
            <button
              onClick={onClearFilters}
              className="px-3 py-2 text-sm font-serif text-forkast-crimson hover:underline whitespace-nowrap"
            >
              clear filters
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

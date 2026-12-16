'use client';

import { useMemo, useState } from 'react';
import { dietaryLabel } from '@/lib/data/dietary-options';
import {
  STARTER_MEALS,
  filterStarterMeals,
  pickRecommendedStarterIds,
} from '@/lib/data/starter-meals';
import type { PlannableMealType } from '@/types/meal';

interface StarterMealsStepProps {
  dietaryPreferences: string[];
  dislikedIngredients: string[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
}

type CategoryFilter = 'All' | PlannableMealType;

const CATEGORIES: readonly CategoryFilter[] = ['All', 'Breakfast', 'Lunch', 'Dinner'];
const NARROW_RESULTS_THRESHOLD = 3;

export default function StarterMealsStep({
  dietaryPreferences,
  dislikedIngredients,
  selectedIds,
  onChange,
}: StarterMealsStepProps) {
  const [category, setCategory] = useState<CategoryFilter>('All');
  const [showAll, setShowAll] = useState(false);

  const matchingMeals = useMemo(
    () => filterStarterMeals(dietaryPreferences, dislikedIngredients),
    [dietaryPreferences, dislikedIngredients],
  );

  const hasNarrowResults = matchingMeals.length < NARROW_RESULTS_THRESHOLD;
  const baseMeals = hasNarrowResults && showAll ? STARTER_MEALS : matchingMeals;

  const visibleMeals = useMemo(
    () => (category === 'All' ? baseMeals : baseMeals.filter((meal) => meal.meal_type === category)),
    [baseMeals, category],
  );

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const toggle = (id: string) => {
    onChange(
      selectedSet.has(id)
        ? selectedIds.filter((existing) => existing !== id)
        : [...selectedIds, id],
    );
  };

  const handleSelectRecommended = () => {
    onChange(pickRecommendedStarterIds(baseMeals, 8));
  };

  const handleClearAll = () => {
    onChange([]);
  };

  return (
    <div>
      <h2 className="text-xl font-semibold text-gray-900 mb-1">Starter Meals</h2>
      <p className="text-sm text-gray-500 mb-4">
        Choose starter recipes to add to your kitchen so your first week is ready to plan.
      </p>

      {hasNarrowResults && (
        <div
          role="status"
          className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900"
        >
          <span>
            {matchingMeals.length === 0
              ? 'No starter meals match all of your dietary and ingredient filters.'
              : `Only ${matchingMeals.length} starter ${matchingMeals.length === 1 ? 'meal matches' : 'meals match'} your current filters.`}
          </span>
          <button
            type="button"
            onClick={() => setShowAll((prev) => !prev)}
            className="shrink-0 font-semibold text-amber-900 underline hover:no-underline focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
          >
            {showAll ? 'Show matching only' : 'Show all'}
          </button>
        </div>
      )}

      {/* Category filter pills & bulk actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter starter meals by type">
          {CATEGORIES.map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                aria-pressed={active}
                className={`px-3.5 py-1 rounded-full text-xs font-medium border transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                  active
                    ? 'bg-primary text-primary-foreground border-primary'
                    : 'bg-white text-gray-700 border-gray-300 hover:border-gray-400'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3 text-xs">
          <span className="text-gray-500 font-medium">
            {selectedIds.length} selected
          </span>
          <button
            type="button"
            onClick={handleSelectRecommended}
            className="font-medium text-primary hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
          >
            Select recommended
          </button>
          <button
            type="button"
            onClick={handleClearAll}
            disabled={selectedIds.length === 0}
            className="font-medium text-gray-500 hover:text-gray-700 disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
          >
            Clear all
          </button>
        </div>
      </div>

      {/* Selectable meal cards */}
      {visibleMeals.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-200 p-6 text-center text-sm text-gray-500">
          No starter meals in this category.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-96 overflow-y-auto pr-1">
          {visibleMeals.map((meal) => {
            const isSelected = selectedSet.has(meal.id);
            return (
              <button
                key={meal.id}
                type="button"
                onClick={() => toggle(meal.id)}
                aria-pressed={isSelected}
                className={`relative flex flex-col items-start text-left p-3.5 rounded-xl border-2 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                  isSelected
                    ? 'border-primary bg-primary/5'
                    : 'border-gray-200 bg-white hover:border-gray-300'
                }`}
              >
                {isSelected && (
                  <span className="absolute top-2.5 right-2.5 w-5 h-5 bg-primary rounded-full flex items-center justify-center">
                    <svg className="w-3 h-3 text-primary-foreground" viewBox="0 0 12 12" fill="none">
                      <path
                        d="M2 6l3 3 5-5"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                )}

                <div className="flex items-center gap-2 mb-1.5 pr-6">
                  <span className="inline-block px-2 py-0.5 text-[11px] font-medium rounded-full bg-gray-100 text-gray-700">
                    {meal.meal_type}
                  </span>
                  <span className="text-[11px] text-gray-400">
                    {meal.ingredients.length}{' '}
                    {meal.ingredients.length === 1 ? 'ingredient' : 'ingredients'}
                  </span>
                </div>

                <span className="text-sm font-semibold text-gray-900 leading-snug">
                  {meal.name}
                </span>
                <p className="text-xs text-gray-500 mt-1 line-clamp-2">
                  {meal.description}
                </p>

                {meal.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-2.5">
                    {meal.tags.map((tag) => (
                      <span
                        key={tag}
                        className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-gray-100 text-gray-600"
                      >
                        {dietaryLabel(tag)}
                      </span>
                    ))}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

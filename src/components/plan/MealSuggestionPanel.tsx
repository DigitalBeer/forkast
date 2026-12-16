'use client';

import { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { PlannerMealCard } from './PlannerMealCard';
import { MEAL_TYPES, parseIngredients, type Meal } from '@/types/meal';

type PanelTab = 'suggestions' | 'all';

const MEAL_TYPE_FILTER_OPTIONS = ['All', ...MEAL_TYPES] as const;

interface MealSuggestionPanelProps {
  suggestions: Meal[];
  allMeals?: Meal[];
  isLoadingAllMeals?: boolean;
}

function deduplicateMeals(meals: Meal[]): Meal[] {
  return Array.from(new Map(meals.map(item => [item.id, item])).values());
}

/**
 * Planner side panel with two tabs:
 * - "Suggestions": ranked suggestions from the recommendation engine
 * - "All Meals": searchable full meal repertoire with instant name/tag/ingredient
 *   and meal-type filtering.
 */
export function MealSuggestionPanel({
  suggestions,
  allMeals = [],
  isLoadingAllMeals = false,
}: MealSuggestionPanelProps) {
  const [activeTab, setActiveTab] = useState<PanelTab>('suggestions');
  const [searchQuery, setSearchQuery] = useState('');
  const [mealTypeFilter, setMealTypeFilter] = useState<string>('All');

  const uniqueSuggestions = useMemo(
    () => deduplicateMeals(suggestions),
    [suggestions],
  );
  const uniqueAllMeals = useMemo(() => deduplicateMeals(allMeals), [allMeals]);

  const filteredAllMeals = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return uniqueAllMeals.filter(meal => {
      if (
        mealTypeFilter !== 'All' &&
        meal.meal_type?.toLowerCase() !== mealTypeFilter.toLowerCase()
      ) {
        return false;
      }

      if (!query) return true;

      if (meal.name.toLowerCase().includes(query)) return true;
      if ((meal.tags ?? []).some(tag => tag.toLowerCase().includes(query))) {
        return true;
      }
      return parseIngredients(meal.ingredients).some(ingredient =>
        ingredient.name.toLowerCase().includes(query),
      );
    });
  }, [uniqueAllMeals, mealTypeFilter, searchQuery]);

  return (
    <div className="bg-card rounded-xl shadow-lg p-6 flex flex-col border border-border">
      <div className="flex flex-col gap-3 mb-4">
        <div
          role="tablist"
          aria-label="Meal panel views"
          className="grid grid-cols-2 rounded-lg bg-muted p-1 border border-border"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'suggestions'}
            onClick={() => setActiveTab('suggestions')}
            className={`px-3 py-1.5 text-sm font-serif font-semibold rounded-md transition-colors ${
              activeTab === 'suggestions'
                ? 'bg-card text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Suggestions
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'all'}
            onClick={() => setActiveTab('all')}
            className={`px-3 py-1.5 text-sm font-serif font-semibold rounded-md transition-colors ${
              activeTab === 'all'
                ? 'bg-card text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            All Meals
          </button>
        </div>

        {activeTab === 'all' && (
          <div className="space-y-2.5">
            <div className="relative">
              <Search
                className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search by name, tag, or ingredient..."
                aria-label="Search meals"
                className="w-full pl-9 pr-8 py-2 text-sm rounded-md border border-border bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div
              className="flex flex-wrap gap-1.5"
              role="group"
              aria-label="Filter by meal type"
            >
              {MEAL_TYPE_FILTER_OPTIONS.map(type => {
                const isSelected = mealTypeFilter === type;
                return (
                  <button
                    key={type}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setMealTypeFilter(type)}
                    className={`px-2.5 py-1 text-xs rounded-full font-serif transition-colors ${
                      isSelected
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-muted text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {type}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Panel List */}
      <div className="max-h-[800px] overflow-y-auto pr-2">
        {activeTab === 'suggestions' ? (
          uniqueSuggestions.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              No suggestions match these filters yet. Add more meals or loosen the filters.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {uniqueSuggestions.map(meal => (
                <PlannerMealCard key={meal.id} meal={meal} selectable />
              ))}
            </div>
          )
        ) : isLoadingAllMeals ? (
          <div className="text-center py-8 text-muted-foreground">
            Loading your meals...
          </div>
        ) : uniqueAllMeals.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            No meals in your repertoire yet. Add a meal to start planning.
          </div>
        ) : filteredAllMeals.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <p>No meals match your search.</p>
            {(searchQuery || mealTypeFilter !== 'All') && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setMealTypeFilter('All');
                }}
                className="mt-2 text-xs text-primary underline"
              >
                Reset search &amp; filter
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredAllMeals.map(meal => (
              <PlannerMealCard key={meal.id} meal={meal} selectable />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

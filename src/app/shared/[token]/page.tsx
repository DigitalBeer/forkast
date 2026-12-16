'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { format, parseISO } from 'date-fns';
import { Calendar, Check, Copy, ShoppingCart } from 'lucide-react';
import { toast } from 'sonner';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { parseIngredients } from '@/types/meal';
import { queryKeys } from '@/lib/query-keys';

const SLOTS = [
  { key: 'breakfast', label: 'Breakfast' },
  { key: 'lunch', label: 'Lunch' },
  { key: 'dinner', label: 'Dinner' },
] as const;

const CATEGORY_ORDER = [
  'produce',
  'dairy',
  'meat',
  'seafood',
  'bakery',
  'pantry',
  'other',
];

const CATEGORY_LABELS: Record<string, string> = {
  produce: '🥬 Produce',
  dairy: '🧀 Dairy',
  meat: '🥩 Meat',
  seafood: '🐟 Seafood',
  bakery: '🍞 Bakery',
  pantry: '🥫 Pantry',
  other: '📦 Other',
};

const COPY_CATEGORY_NAMES: Record<string, string> = {
  produce: 'Produce',
  dairy: 'Dairy',
  meat: 'Meat',
  seafood: 'Seafood',
  bakery: 'Bakery',
  pantry: 'Pantry',
  other: 'Other',
};

interface SharedMeal {
  id: string;
  name: string;
  description: string | null;
  ingredients?: unknown;
  instructions?: string | null;
  tags: string[] | null;
}

interface SharedMealPlan {
  id: number;
  weekStartDate: string;
  weekEndDate: string;
  createdAt: string;
  sharedAt: string;
  includeDetails: boolean;
  includeShoppingList?: boolean;
}

interface SharedShoppingListItem {
  name: string;
  quantity: number;
  unit: string;
  category: string;
  isCustom?: boolean;
}

interface SharedPlanData {
  mealPlan: SharedMealPlan;
  meals: Record<string, Record<string, SharedMeal>>;
  shoppingList?: SharedShoppingListItem[];
}

function formatQty(quantity: number): string {
  if (quantity === Math.floor(quantity)) {
    return quantity.toString();
  }
  return quantity.toFixed(2).replace(/\.?0+$/, '');
}

export default function SharedMealPlanPage({
  params,
}: {
  params: { token: string };
}) {
  const [activeTab, setActiveTab] = useState<'plan' | 'shopping'>('plan');
  const [checkedKeys, setCheckedKeys] = useState<Set<string>>(new Set());

  const { data, isLoading, error } = useQuery<SharedPlanData>({
    queryKey: queryKeys.mealPlans.shared(params.token),
    queryFn: async () => {
      const response = await fetch(`/api/shared/${params.token}`);
      if (!response.ok) {
        if (response.status === 404) {
          throw new Error(
            'This shared meal plan was not found or has been removed.',
          );
        }
        if (response.status === 410) {
          throw new Error('This shared meal plan has expired.');
        }
        throw new Error('Failed to load shared meal plan.');
      }
      return response.json();
    },
    retry: false,
  });

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <LoadingSpinner />
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center max-w-md mx-auto px-4">
          <div className="mb-4">
            <Calendar className="w-16 h-16 text-gray-300 mx-auto" />
          </div>
          <ErrorMessage
            message={
              error instanceof Error
                ? error.message
                : 'Failed to load shared meal plan'
            }
          />
        </div>
      </div>
    );
  }

  if (!data) {
    return null;
  }

  const { mealPlan, meals, shoppingList } = data;
  const hasShoppingList = Array.isArray(shoppingList);

  // Get sorted dates for the week
  const sortedDates = Object.keys(meals).sort();
  const weekRange = `${format(parseISO(mealPlan.weekStartDate), 'MMM d')} - ${format(parseISO(mealPlan.weekEndDate), 'MMM d, yyyy')}`;

  // Calculate total meals
  let totalMeals = 0;
  sortedDates.forEach((date) => {
    const dayMeals = meals[date];
    if (dayMeals?.breakfast) totalMeals++;
    if (dayMeals?.lunch) totalMeals++;
    if (dayMeals?.dinner) totalMeals++;
  });

  const toggleItemChecked = (key: string) => {
    setCheckedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleCopyShoppingList = async () => {
    if (!shoppingList || shoppingList.length === 0) return;

    const grouped: Record<string, SharedShoppingListItem[]> = {};
    for (const item of shoppingList) {
      const cat = item.category || 'other';
      if (!grouped[cat]) grouped[cat] = [];
      grouped[cat].push(item);
    }

    const sections = CATEGORY_ORDER.filter(
      (cat) => grouped[cat]?.length > 0,
    ).map((cat) => {
      const lines = grouped[cat].map((item) => {
        const unitPart = item.unit ? ` ${item.unit}` : '';
        return `- ${formatQty(item.quantity)}${unitPart} ${item.name}`;
      });
      return `${COPY_CATEGORY_NAMES[cat] || cat}:\n${lines.join('\n')}`;
    });

    try {
      await navigator.clipboard.writeText(sections.join('\n\n'));
      toast.success('Shopping list copied to clipboard');
    } catch {
      toast.error('Failed to copy shopping list');
    }
  };

  const renderMealCard = (meal: SharedMeal, mealType: string) => (
    <div
      key={`${meal.id}-${mealType}`}
      className="bg-white rounded-lg border border-gray-200 p-4"
    >
      <div className="space-y-2">
        <h4 className="font-medium text-gray-900">{meal.name}</h4>
        {meal.description && (
          <p className="text-sm text-gray-600">{meal.description}</p>
        )}
      </div>

      {meal.tags && meal.tags.length > 0 && (
        <div className="flex flex-wrap gap-1 mb-3">
          {meal.tags.map((tag) => (
            <span
              key={tag}
              className="text-xs bg-primary/10 text-primary px-2 py-1 rounded"
            >
              {tag}
            </span>
          ))}
        </div>
      )}

      {mealPlan.includeDetails && (
        <div className="border-t pt-3 mt-3">
          {meal.ingredients !== undefined && meal.ingredients !== null && (
            <div className="mb-3">
              <h5 className="text-sm font-medium text-gray-900 mb-1">
                Ingredients
              </h5>
              <ul className="text-sm text-gray-600 list-disc ml-5 space-y-0.5">
                {parseIngredients(meal.ingredients).map((ing, idx) => (
                  <li key={`${ing.name}-${idx}`}>
                    {[ing.quantity, ing.unit, ing.name].filter(Boolean).join(' ')}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {meal.instructions && (
            <div>
              <h5 className="text-sm font-medium text-gray-900 mb-1">
                Instructions
              </h5>
              <p className="text-sm text-gray-600 whitespace-pre-wrap">
                {meal.instructions}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );

  const renderShoppingList = () => {
    if (!shoppingList || shoppingList.length === 0) {
      return (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-8 text-center">
          <ShoppingCart className="w-10 h-10 text-gray-300 mx-auto mb-2" />
          <p className="text-gray-600 text-sm">
            No shopping list items for this meal plan.
          </p>
        </div>
      );
    }

    const grouped: Record<string, SharedShoppingListItem[]> = {};
    for (const item of shoppingList) {
      const cat = item.category || 'other';
      if (!grouped[cat]) grouped[cat] = [];
      grouped[cat].push(item);
    }
    const sortedCategories = CATEGORY_ORDER.filter(
      (cat) => grouped[cat]?.length > 0,
    );

    return (
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        <div className="px-6 py-4 bg-blue-50 border-b border-blue-100 flex items-center justify-between">
          <h2 className="font-semibold text-blue-900 flex items-center gap-2">
            <ShoppingCart className="w-4 h-4" />
            Shopping List
            <span className="text-sm font-normal text-blue-700">
              ({shoppingList.length} items)
            </span>
          </h2>
          <button
            type="button"
            onClick={handleCopyShoppingList}
            className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-md bg-white border border-blue-200 text-blue-900 hover:bg-blue-100 transition-colors"
          >
            <Copy className="w-3.5 h-3.5" />
            Copy list
          </button>
        </div>

        <div className="divide-y divide-gray-100">
          {sortedCategories.map((category) => (
            <div key={category} className="p-4 sm:px-6">
              <h3 className="text-sm font-semibold text-gray-700 mb-2">
                {CATEGORY_LABELS[category] || category}
              </h3>
              <ul className="space-y-1.5">
                {grouped[category].map((item, idx) => {
                  const key = `${category}-${item.name}-${item.unit}-${idx}`;
                  const isChecked = checkedKeys.has(key);
                  return (
                    <li
                      key={key}
                      className={`flex items-center justify-between text-sm py-1 ${
                        isChecked ? 'opacity-50 line-through' : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleItemChecked(key)}
                        className="flex items-center gap-2.5 text-left"
                      >
                        <span
                          className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${
                            isChecked
                              ? 'bg-green-500 border-green-500 text-white'
                              : 'border-gray-300'
                          }`}
                        >
                          {isChecked && <Check className="w-3 h-3" />}
                        </span>
                        <span className="text-gray-900">{item.name}</span>
                        {item.isCustom && (
                          <span className="text-xs bg-blue-50 text-blue-700 px-1.5 py-0.5 rounded">
                            Custom
                          </span>
                        )}
                      </button>
                      <span className="text-gray-600 font-mono text-xs">
                        {formatQty(item.quantity)}
                        {item.unit ? ` ${item.unit}` : ''}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="flex items-center justify-center gap-2 mb-2">
            <Calendar className="w-6 h-6 text-primary" />
            <h1 className="text-2xl font-bold text-gray-900">
              Shared Meal Plan
            </h1>
          </div>
          <p className="text-gray-600">{weekRange}</p>
          <p className="text-sm text-gray-500 mt-1">
            {totalMeals} meals planned • Shared{' '}
            {format(parseISO(mealPlan.sharedAt), 'MMM d, yyyy')}
          </p>
        </div>

        {/* Tabs when shopping list is included */}
        {hasShoppingList && (
          <div
            className="flex justify-center mb-6"
            role="tablist"
            aria-label="Shared meal plan sections"
          >
            <div className="inline-flex rounded-lg border border-gray-200 bg-white p-1 shadow-sm">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'plan'}
                onClick={() => setActiveTab('plan')}
                className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${
                  activeTab === 'plan'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <Calendar className="w-4 h-4" />
                Meal Plan
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'shopping'}
                onClick={() => setActiveTab('shopping')}
                className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${
                  activeTab === 'shopping'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <ShoppingCart className="w-4 h-4" />
                Shopping List ({shoppingList.length})
              </button>
            </div>
          </div>
        )}

        {/* Tab Content */}
        {hasShoppingList && activeTab === 'shopping' ? (
          renderShoppingList()
        ) : (
          <div className="space-y-6">
            {sortedDates.map((date) => {
              const dayMeals = meals[date];
              const dayName = format(parseISO(date), 'EEEE');
              const dayDate = format(parseISO(date), 'MMM d');

              return (
                <div
                  key={date}
                  className="bg-white rounded-xl shadow-sm border border-gray-200 p-6"
                >
                  <div className="flex items-center gap-3 mb-4">
                    <div className="p-2 bg-primary/10 rounded-lg">
                      <Calendar className="w-4 h-4 text-primary" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-gray-900">{dayName}</h3>
                      <p className="text-sm text-gray-500">{dayDate}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {SLOTS.map(({ key, label }) => {
                      const meal = dayMeals?.[key];
                      return (
                        <div key={key}>
                          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-1">
                            {label}
                          </p>
                          {meal ? (
                            renderMealCard(meal, key)
                          ) : (
                            <div className="bg-gray-50 rounded-lg border-2 border-dashed border-gray-200 p-4 text-center">
                              <p className="text-sm text-gray-400">Nothing planned</p>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Footer */}
        <div className="text-center mt-12 py-8 border-t border-gray-200">
          <p className="text-sm text-gray-500">
            This meal plan was shared from{' '}
            <span className="font-medium text-gray-700">Forkast</span>
          </p>
        </div>
      </div>
    </div>
  );
}

'use client';

import React, { useState } from 'react';
import { parseISO } from 'date-fns';
import { Check, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  normalizeUnit,
  type CustomShoppingItem,
  type ShoppingListItem,
} from '@/lib/shopping/aggregate';
import type { AddCustomItemInput } from '@/hooks/useHaveItState';
import { parseIngredients } from '@/types/meal';

interface MealPlanDetails {
  id: string;
  startDate: string;
  endDate: string;
  meals: Record<
    string,
    Record<string, { id: string; name: string; ingredients?: unknown[] }>
  >;
}

interface ExtendedItem extends ShoppingListItem {
  key?: string;
  isChecked: boolean;
  haveIt: boolean;
}

interface MealGroupedViewProps {
  mealPlan: MealPlanDetails | null;
  items: ShoppingListItem[];
  onToggleHaveIt: (key: string) => void;
  onToggleChecked: (key: string) => void;
  needToBuyItems: ExtendedItem[];
  alreadyHaveItems: ExtendedItem[];
  customItems?: CustomShoppingItem[];
  onAddCustomItem?: (input: AddCustomItemInput) => Promise<void> | void;
  onToggleCustomItem?: (id: number) => Promise<void> | void;
  onDeleteCustomItem?: (id: number) => Promise<void> | void;
}

const MEAL_TYPE_ORDER = ['Breakfast', 'Lunch', 'Dinner'];

export function MealGroupedView({
  mealPlan,
  onToggleHaveIt,
  onToggleChecked,
  needToBuyItems,
  alreadyHaveItems,
  customItems = [],
  onAddCustomItem,
  onToggleCustomItem,
  onDeleteCustomItem,
}: MealGroupedViewProps) {
  const [customName, setCustomName] = useState('');
  const [customQuantity, setCustomQuantity] = useState('');
  const [customUnit, setCustomUnit] = useState('');
  const [addingCustom, setAddingCustom] = useState(false);

  if (!mealPlan) {
    return <p className="text-gray-500">No meal plan data available.</p>;
  }

  const handleAddCustomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddCustomItem || !customName.trim()) return;

    const parsedQty = customQuantity.trim() ? Number(customQuantity) : 1;
    const quantity = Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : 1;

    setAddingCustom(true);
    try {
      await onAddCustomItem({
        name: customName.trim(),
        quantity,
        unit: customUnit.trim(),
      });
      setCustomName('');
      setCustomQuantity('');
      setCustomUnit('');
    } finally {
      setAddingCustom(false);
    }
  };

  // Get sorted dates
  const sortedDates = Object.keys(mealPlan.meals).sort();

  const buildItemKey = (name: string, unit?: string) =>
    `${name.trim().toLowerCase()}|${normalizeUnit(unit ?? '')}`;

  const checkedMap = new Map(
    [...needToBuyItems, ...alreadyHaveItems].map((item) => [
      item.key || buildItemKey(item.name, item.unit),
      item.isChecked,
    ]),
  );
  const haveItMap = new Map(
    [...needToBuyItems, ...alreadyHaveItems].map((item) => [
      item.key || buildItemKey(item.name, item.unit),
      item.haveIt,
    ]),
  );

  const formatDate = (dateStr: string) => {
    const date = parseISO(dateStr);
    const dayName = date.toLocaleDateString('en-US', { weekday: 'long' });
    const dateFormatted = date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });
    return { dayName, dateFormatted };
  };

  return (
    <div className="space-y-4">
      {(onAddCustomItem || customItems.length > 0) && (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
          <div className="px-4 py-3 bg-blue-50 border-b border-blue-100">
            <h2 className="font-semibold text-blue-900">
              Custom Items{' '}
              <span className="text-sm font-normal text-blue-700">
                ({customItems.length})
              </span>
            </h2>
          </div>
          <div className="p-4 space-y-3">
            {onAddCustomItem && (
              <form
                onSubmit={handleAddCustomSubmit}
                className="flex flex-wrap sm:flex-nowrap items-center gap-2"
              >
                <input
                  type="text"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="Add custom item (e.g. paper towels)"
                  aria-label="Custom item name"
                  className="flex-1 min-w-[160px] rounded-md border border-gray-300 px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
                <input
                  type="number"
                  value={customQuantity}
                  onChange={(e) => setCustomQuantity(e.target.value)}
                  placeholder="Qty"
                  min="0.01"
                  step="any"
                  aria-label="Custom item quantity"
                  className="w-20 rounded-md border border-gray-300 px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
                <input
                  type="text"
                  value={customUnit}
                  onChange={(e) => setCustomUnit(e.target.value)}
                  placeholder="Unit"
                  aria-label="Custom item unit"
                  className="w-24 rounded-md border border-gray-300 px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
                <Button
                  type="submit"
                  size="sm"
                  disabled={!customName.trim() || addingCustom}
                >
                  <Plus className="w-4 h-4 mr-1" />
                  Add
                </Button>
              </form>
            )}

            {customItems.length > 0 && (
              <ul className="space-y-1.5">
                {customItems.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-2 text-sm py-1"
                  >
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onToggleCustomItem?.(item.id)}
                        aria-label={`Mark ${item.name} as ${item.isChecked ? 'unchecked' : 'checked'}`}
                        className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${
                          item.isChecked
                            ? 'bg-green-500 border-green-500 text-white'
                            : 'border-gray-300 hover:border-gray-400'
                        }`}
                      >
                        {item.isChecked && <Check className="w-3 h-3" />}
                      </button>
                      <span
                        className={
                          item.isChecked
                            ? 'text-gray-400 line-through'
                            : 'text-gray-700'
                        }
                      >
                        {item.quantity} {item.unit ? `${item.unit} ` : ''}
                        {item.name}
                      </span>
                    </div>
                    {onDeleteCustomItem && (
                      <button
                        type="button"
                        onClick={() => onDeleteCustomItem(item.id)}
                        aria-label={`Delete ${item.name}`}
                        className="p-1 rounded text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {sortedDates.map((date) => {
        const dayMeals = mealPlan.meals[date];
        const { dayName, dateFormatted } = formatDate(date);

        if (!dayMeals || Object.keys(dayMeals).length === 0) {
          return null;
        }

        return (
          <div
            key={date}
            className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden"
          >
            {/* Day Header */}
            <div className="px-4 py-3 bg-gray-50 border-b border-gray-100">
              <h2 className="font-semibold text-gray-900">
                {dayName}
                <span className="text-sm font-normal text-gray-500 ml-2">
                  {dateFormatted}
                </span>
              </h2>
            </div>

            {/* Meals for the Day */}
            <div className="divide-y divide-gray-100">
              {MEAL_TYPE_ORDER.map((mealType) => {
                const mealKey = mealType.toLowerCase() as keyof typeof dayMeals;
                const meal = dayMeals[mealKey] || dayMeals[mealType];

                if (!meal) return null;

                const ingredients = parseIngredients(meal.ingredients);

                return (
                  <div key={mealType} className="px-4 py-3">
                    <div className="flex items-center gap-2 mb-2">
                      <span className="text-xs font-medium uppercase text-gray-500">
                        {mealType}
                      </span>
                      <span className="text-sm font-medium text-gray-900">
                        {meal.name}
                      </span>
                    </div>

                    {ingredients.length > 0 ? (
                      <ul className="space-y-1 ml-4">
                        {ingredients
                          .filter((ing) => ing.name && ing.name.trim() !== '')
                          .map((ing, idx) => {
                            const itemKey = buildItemKey(ing.name, ing.unit);
                            const isChecked = checkedMap.get(itemKey) || false;
                            const isHaveIt = haveItMap.get(itemKey) || false;

                            return (
                              <li
                                key={`${ing.name}-${ing.unit || 'no-unit'}-${idx}`}
                                className="flex items-center gap-2 text-sm"
                              >
                                <button
                                  type="button"
                                  onClick={() => ing.name && onToggleChecked(itemKey)}
                                  className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${
                                    isChecked
                                      ? 'bg-green-500 border-green-500 text-white'
                                      : 'border-gray-300 hover:border-gray-400'
                                  }`}
                                >
                                  {isChecked && <Check className="w-3 h-3" />}
                                </button>
                                <span
                                  className={
                                    isChecked
                                      ? 'text-gray-400 line-through'
                                      : 'text-gray-700'
                                  }
                                >
                                  {ing.quantity && `${ing.quantity} `}
                                  {ing.unit && `${ing.unit} `}
                                  {ing.name}
                                </span>
                                {!isHaveIt ? (
                                  <button
                                    type="button"
                                    onClick={() => ing.name && onToggleHaveIt(itemKey)}
                                    className="text-xs px-2 py-1 rounded bg-gray-100 hover:bg-green-100 text-gray-600 hover:text-green-700 transition-colors"
                                  >
                                    Have it?
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => ing.name && onToggleHaveIt(itemKey)}
                                    className="text-xs px-2 py-1 rounded bg-green-50 hover:bg-blue-50 text-green-700 hover:text-blue-700 transition-colors"
                                    title="Move back to Need to buy"
                                  >
                                    Have it · Need to buy
                                  </button>
                                )}
                              </li>
                            );
                          })}
                      </ul>
                    ) : (
                      <p className="text-xs text-gray-400 ml-4">
                        No ingredients listed
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}

      {sortedDates.length === 0 && (
        <p className="text-center text-gray-500 py-8">
          No meals found in this plan.
        </p>
      )}
    </div>
  );
}

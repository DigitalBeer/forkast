'use client';

import { createContext, useContext } from 'react';
import type { Meal, MealType } from '@/types/meal';

/**
 * Tap-to-place for the planner: pick a meal in the suggestions panel, then
 * tap (or press Enter on) a slot. Drag and drop only works with a mouse --
 * the HTML5 drag backend has no touch support -- so this is how the planner
 * works on phones and from the keyboard.
 */
export interface PlannerSelection {
  selectedMeal: Meal | null;
  selectMeal: (meal: Meal | null) => void;
  placeSelected: (date: string, slot: MealType) => void;
}

export const PlannerSelectionContext = createContext<PlannerSelection>({
  selectedMeal: null,
  selectMeal: () => {},
  placeSelected: () => {},
});

export const usePlannerSelection = () => useContext(PlannerSelectionContext);

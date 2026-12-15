"use client";

import { useEffect, useState, useCallback } from "react";
import { addDays, format, startOfWeek } from "date-fns";
import { useAuthStore } from "@/store/auth";
import { type Meal } from "@/types/meal";
import { getAllMeals } from "@/lib/data/meals";

export function useMeals() {
  const { user } = useAuthStore();
  const [meals, setMeals] = useState<Meal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchMeals = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await getAllMeals(!!user);
      if (result.success && result.data) {
        setMeals(result.data);
      } else {
        throw new Error(result.error || 'Failed to load meals');
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to load meals";
      console.error("useMeals: fetch failed.", message);
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    fetchMeals();
  }, [fetchMeals]);

  function addMealToPlan(meal: Meal) {
    // Local-time Monday of the current week (not UTC, which can be a day off).
    // On a Sunday the week is all but over, so plan into next week instead.
    const now = new Date();
    const monday = startOfWeek(now, { weekStartsOn: 1 });
    const weekStart = format(now.getDay() === 0 ? addDays(monday, 7) : monday, 'yyyy-MM-dd');
    sessionStorage.setItem('addMealToPlan', JSON.stringify(meal));
    window.location.href = `/planner?start=${weekStart}&addMeal=1`;
  }

  return {
    meals,
    setMeals,
    addMealToPlan,
    loading,
    error,
    refetch: fetchMeals,
  };
}

"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { addDays, format, startOfWeek } from "date-fns";
import { useAuthStore } from "@/store/auth";
import { type Meal } from "@/types/meal";
import { getAllMeals } from "@/lib/data/meals";
import { queryKeys } from "@/lib/query-keys";

export function useMeals() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const authLoading = useAuthStore((s) => s.loading);

  const {
    data: meals = [],
    isLoading,
    error: queryError,
    refetch,
  } = useQuery<Meal[]>({
    queryKey: queryKeys.meals.all,
    queryFn: async () => {
      const result = await getAllMeals(!!user);
      if (!result.success || !result.data) {
        throw new Error(result.error || "Failed to load meals");
      }
      return result.data;
    },
    enabled: !authLoading,
    staleTime: 5 * 60 * 1000,
  });

  const setMeals = useCallback(
    (updater: Meal[] | ((prev: Meal[]) => Meal[])) => {
      queryClient.setQueryData<Meal[]>(queryKeys.meals.all, (prev) =>
        typeof updater === "function" ? updater(prev ?? []) : updater,
      );
    },
    [queryClient],
  );

  const addMealToPlan = useCallback(
    (meal: Meal) => {
      // Local-time Monday of the current week (not UTC, which can be a day off).
      // On a Sunday the week is all but over, so plan into next week instead.
      const now = new Date();
      const monday = startOfWeek(now, { weekStartsOn: 1 });
      const weekStart = format(
        now.getDay() === 0 ? addDays(monday, 7) : monday,
        "yyyy-MM-dd",
      );
      sessionStorage.setItem("addMealToPlan", JSON.stringify(meal));
      router.push(`/planner?start=${weekStart}&addMeal=1`);
    },
    [router],
  );

  const error = queryError
    ? queryError instanceof Error
      ? queryError.message
      : "Failed to load meals"
    : null;

  return {
    meals,
    setMeals,
    addMealToPlan,
    loading: authLoading || isLoading,
    error,
    refetch,
  };
}

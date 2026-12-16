"use client";

import { useEffect, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/store/auth";
import { MealForm, type MealFormInputs } from "@/components/meals/MealForm";
import { getMeal, upsertMeal } from "@/lib/data/meals";
import { toast } from "sonner";
import { PaperPage } from "@/components/layout/PaperPage";
import { queryKeys } from "@/lib/query-keys";

import { parseIngredients, type Meal } from "@/types/meal";

export default function EditMealPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const params = useParams<{ id: string }>();
  const { user, loading: authLoading } = useAuthStore();

  const [meal, setMeal] = useState<Meal | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Fetch existing meal
  useEffect(() => {
    // Wait until AuthProvider knows whether we're signed in: before that,
    // `user` is unknown and the lookup would go to the wrong store.
    if (!params?.id || authLoading) return;
    let cancelled = false;

    async function fetchMeal(id: string) {
      setLoading(true);
      setError(null);
      try {
        const response = await getMeal(id, !!user);
        if (cancelled) return;
        if (response.success && response.data) {
          setMeal(response.data as Meal);
        } else {
          setMeal(null);
          setError(response.success ? null : response.error || 'Failed to fetch meal data');
        }
      } catch (err: unknown) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load meal");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    fetchMeal(params.id);

    return () => {
      cancelled = true;
    };
  }, [params?.id, user, authLoading]);

  async function handleSubmit(data: MealFormInputs) {
    if (!params?.id) return;
    try {
      const result = await upsertMeal(data, params.id);
      if (!result.success) {
        throw new Error(result.error || 'Failed to save meal');
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.meals.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.meals.detail(params.id) }),
      ]);
      toast.success("Meal successfully updated");
      router.push("/meals");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to save meal");
    }
  }

  if (loading) return <p className="p-4 text-sm text-muted-foreground">Loading...</p>;
  if (error) return <p className="p-4 text-sm text-destructive">{error}</p>;
  if (!meal) return <p className="p-4 text-sm">Meal not found.</p>;

  const defaults: MealFormInputs = {
    name: meal.name,
    meal_type: meal.meal_type,
    description: meal.description ?? "",
    tags: meal.tags ?? [],
    ingredients: parseIngredients(meal.ingredients),
    instructions: meal.instructions ?? "",
    sourceUrl: meal.sourceUrl ?? "",
    image_url: meal.image_url ?? "",
    prep_time_minutes: meal.prep_time_minutes,
    cook_time_minutes: meal.cook_time_minutes,
    servings: meal.servings,
  };

  return (
    <PaperPage>
      <div className="max-w-lg">
        <h1 className="mb-4 text-2xl font-hand font-bold text-forkast-ink">Edit Meal</h1>
        <MealForm defaultValues={defaults} onSubmit={handleSubmit} />
      </div>
    </PaperPage>
  );
}

"use client";

import { useEffect, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import { useAuthStore } from "@/store/auth";
import { MealForm, type MealFormInputs } from "@/components/meals/MealForm";
import { getMeal, upsertMeal } from "@/lib/data/meals";
import { toast } from "sonner";
import { PaperPage } from "@/components/layout/PaperPage";

import { parseIngredients, type Meal } from "@/types/meal";

export default function EditMealPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const { user } = useAuthStore();

  const [meal, setMeal] = useState<Meal | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Fetch existing meal
  useEffect(() => {
    async function fetchMeal() {
      if (!params?.id) return;
      setLoading(true);
      try {
        const response = await getMeal(params.id, !!user);
        if (response.success && response.data) {
          setMeal(response.data as Meal);
        } else {
          throw new Error(response.error || 'Failed to fetch meal data');
        }
      } catch (err: unknown) {  
        setError(err instanceof Error ? err.message : "Failed to load meal");
      } finally {
        setLoading(false);
      }
    }
    fetchMeal();
  }, [params?.id, user]);

  async function handleSubmit(data: MealFormInputs) {
    if (!params?.id) return;
    try {
      const result = await upsertMeal(data, params.id);
      if (!result.success) {
        throw new Error(result.error || 'Failed to save meal');
      }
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

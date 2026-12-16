"use client";

import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { MealForm, type MealFormInputs } from "@/components/meals/MealForm";
import { upsertMeal } from "@/lib/data/meals";
import { toast } from "sonner";
import { useSubscription } from "@/hooks/useSubscription";
import { UpgradePrompt } from "@/components/subscription/UpgradePrompt";
import { PaperPage } from "@/components/layout/PaperPage";
import { queryKeys } from "@/lib/query-keys";

export default function NewMealPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { canAddMeals, mealCount, mealLimit, loading } = useSubscription();

  async function handleSubmit(data: MealFormInputs) {
    // Check if user can add more meals
    if (!canAddMeals) {
      toast.error("You've reached the free tier limit. Upgrade to Premium for unlimited meals.");
      return;
    }

    try {
      const result = await upsertMeal(data);
      if (!result.success) {
        throw new Error(result.error || 'Failed to save meal');
      }

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.meals.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.subscription.current }),
      ]);
      toast.success("Meal successfully created");
      router.push("/meals");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to save meal");
    }
  }

  return (
    <PaperPage>
      <div className="max-w-lg mx-auto">
        <h1 className="mb-4 text-2xl font-hand font-bold text-forkast-ink">Add New Meal</h1>
        {loading ? (
          <div className="p-8">Loading...</div>
        ) : !canAddMeals ? (
          <UpgradePrompt mealCount={mealCount} mealLimit={mealLimit} variant="modal" />
        ) : (
          <MealForm onSubmit={handleSubmit} />
        )}
      </div>
    </PaperPage>
  );
}

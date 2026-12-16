"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/supabase/require-user";
import { isValidMealId } from "@/lib/utils";
import { hasReachedMealLimit, MEAL_LIMIT_MESSAGE } from "@/lib/subscription";
import { logError } from "@/lib/logger";
import { parseIngredients, type Meal } from "@/types/meal";

// These actions only handle signed-in users' meals (stored in Supabase).
// Signed-out users' meals live in localStorage and are handled client-side
// by src/lib/data/meals.ts.

const MEAL_IMAGES_BUCKET = "meal-images";

export interface DeleteMealResponse {
  success: boolean;
  error?: string;
  mealId?: string;
}

export interface DuplicateMealResponse {
  success: boolean;
  error?: string;
  meal?: Meal;
}

/** Storage path of an image in our bucket, or null for external/absent URLs. */
function storagePathFromUrl(imageUrl: unknown, userId: string): string | null {
  if (typeof imageUrl !== "string") return null;
  const marker = `/storage/v1/object/public/${MEAL_IMAGES_BUCKET}/`;
  const index = imageUrl.indexOf(marker);
  if (index === -1) return null;
  // Strip query string / fragment before decoding so cache-busters don't break removal.
  const rawSegment = imageUrl.slice(index + marker.length).split(/[?#]/)[0];
  let path: string;
  try {
    path = decodeURIComponent(rawSegment);
  } catch {
    return null;
  }
  if (path.includes("..") || path.includes("\\")) return null;
  return path.startsWith(`${userId}/`) ? path : null;
}

export async function deleteMealAction(
  mealId: string,
): Promise<DeleteMealResponse> {
  if (!isValidMealId(mealId)) {
    return { success: false, error: "Invalid meal ID provided.", mealId };
  }

  try {
    const { supabase, user } = await requireUser();
    if (!user) {
      return { success: false, error: "Unauthorized", mealId };
    }

    const { data: deletedRows, error: deleteError } = await supabase
      .from("meals")
      .delete()
      .eq("id", mealId)
      .eq("user_id", user.id)
      .select("id, image_url");

    if (deleteError) throw deleteError;

    if (!deletedRows || deletedRows.length === 0) {
      return {
        success: false,
        error: "You don't have permission to delete this meal (or it no longer exists).",
        mealId,
      };
    }

    // Best-effort: remove the meal's uploaded photo if no other meal uses it.
    const imageUrl = deletedRows[0].image_url;
    const imagePath = storagePathFromUrl(imageUrl, user.id);
    if (imagePath && typeof imageUrl === "string") {
      const { count: remainingRefs } = await supabase
        .from("meals")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .eq("image_url", imageUrl);

      if ((remainingRefs ?? 0) === 0) {
        const { error: storageError } = await supabase.storage
          .from(MEAL_IMAGES_BUCKET)
          .remove([imagePath]);
        if (storageError) logError("deleteMealAction (image cleanup)", storageError);
      }
    }

    revalidatePath("/meals");
    return { success: true, mealId };
  } catch (error) {
    logError("deleteMealAction", error);
    return {
      success: false,
      error: "Failed to delete the meal. Please try again.",
      mealId,
    };
  }
}

export async function duplicateMealAction(
  mealId: string,
): Promise<DuplicateMealResponse> {
  if (!isValidMealId(mealId)) {
    return { success: false, error: "Invalid meal ID provided." };
  }

  try {
    const { supabase, user } = await requireUser();
    if (!user) {
      return { success: false, error: "Unauthorized" };
    }

    const { data: original, error: fetchError } = await supabase
      .from("meals")
      .select(
        "name, meal_type, description, ingredients, instructions, tags, source_url, image_url, prep_time_minutes, cook_time_minutes, servings",
      )
      .eq("id", mealId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (fetchError) throw fetchError;
    if (!original) {
      return { success: false, error: "Meal not found." };
    }

    // A copy is a new meal, so it counts against the free-tier cap.
    if (await hasReachedMealLimit(supabase, user.id)) {
      return { success: false, error: MEAL_LIMIT_MESSAGE };
    }

    const {
      prep_time_minutes: origPrep,
      cook_time_minutes: origCook,
      servings: origServings,
      ...baseOriginal
    } = original;

    const { data: copy, error: insertError } = await supabase
      .from("meals")
      .insert({
        ...baseOriginal,
        name: `${original.name} (Copy)`,
        ingredients: parseIngredients(original.ingredients),
        ...(typeof origPrep === "number" ? { prep_time_minutes: origPrep } : {}),
        ...(typeof origCook === "number" ? { cook_time_minutes: origCook } : {}),
        ...(typeof origServings === "number" ? { servings: origServings } : {}),
        user_id: user.id,
      })
      .select("*")
      .single();

    if (insertError) throw insertError;

    revalidatePath("/meals");
    const {
      prep_time_minutes: copyPrep,
      cook_time_minutes: copyCook,
      servings: copyServings,
      ...copyRest
    } = copy;
    return {
      success: true,
      meal: {
        ...copyRest,
        id: String(copy.id),
        tags: copy.tags ?? [],
        ingredients: parseIngredients(copy.ingredients),
        sourceUrl: copy.source_url ?? undefined,
        ...(typeof copyPrep === "number" ? { prep_time_minutes: copyPrep } : {}),
        ...(typeof copyCook === "number" ? { cook_time_minutes: copyCook } : {}),
        ...(typeof copyServings === "number" ? { servings: copyServings } : {}),
      } as Meal,
    };
  } catch (error) {
    logError("duplicateMealAction", error);
    return {
      success: false,
      error: "Failed to duplicate the meal. Please try again.",
    };
  }
}

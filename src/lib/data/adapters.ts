import { createClient } from "@/lib/supabase/client";
import type { MealFormInputs } from "@/lib/validation/meal";
import type { Meal } from "@/types/meal";
import { MEAL_TYPES, parseIngredients } from "@/types/meal";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";

/** localStorage key for signed-out users' meals (name kept for existing data). */
export const LOCAL_MEALS_KEY = "bmad_meals";

const ingredientSchema = z.object({
  name: z.string(),
  quantity: z.number().optional(),
  unit: z.string().optional(),
});

// Shape of a meal stored in localStorage. `ingredients` is the structured
// array the meal form produces; a plain string is still accepted for meals
// saved by older versions of the app.
const localStorageMealSchema = z.object({
  id: z.string(),
  name: z.string(),
  meal_type: z.enum(MEAL_TYPES).optional(),
  description: z.string().optional(),
  sourceUrl: z.string().optional(),
  tags: z.array(z.string()).optional(),
  ingredients: z.union([z.string(), z.array(ingredientSchema)]).optional(),
  instructions: z.string().optional(),
  image_url: z.string().optional(),
  prep_time_minutes: z.number().int().min(0).optional(),
  cook_time_minutes: z.number().int().min(0).optional(),
  servings: z.number().int().positive().optional(),
  last_prepared: z.string().optional(),
  usage_count: z.number().optional(),
  created_at: z.string().optional(),
});

// --- Base Adapter --- //

export type StorableMeal = MealFormInputs & { id: string };

export interface StorageAdapter {
  upsert(item: MealFormInputs, id?: string, userId?: string): Promise<StorableMeal | undefined>;
  get(id: string): Promise<Meal | undefined>;
  getAll(): Promise<Meal[]>;
  delete(id: string): Promise<void>;
}

/** Convert a `meals` row (snake_case, jsonb ingredients) into a `Meal`. */
export function mealFromRow(row: Record<string, unknown>): Meal {
  const { source_url, prep_time_minutes, cook_time_minutes, servings, ...rest } = row;
  return {
    ...(rest as unknown as Meal),
    id: String(row.id),
    tags: Array.isArray(row.tags) ? (row.tags as string[]) : [],
    ingredients: parseIngredients(row.ingredients),
    sourceUrl: typeof source_url === "string" ? source_url : undefined,
    ...(typeof prep_time_minutes === "number" ? { prep_time_minutes } : {}),
    ...(typeof cook_time_minutes === "number" ? { cook_time_minutes } : {}),
    ...(typeof servings === "number" ? { servings } : {}),
  };
}

// --- Supabase Adapter --- //

class SupabaseAdapter implements StorageAdapter {
  private client?: SupabaseClient;

  // Accepts an injected Supabase client; defaults to the browser client.
  constructor(client?: SupabaseClient) {
    this.client = client;
  }

  private getClient(): SupabaseClient {
    return this.client ?? createClient();
  }

  async upsert(data: MealFormInputs, id?: string, userId?: string) {
    const supabase = this.getClient();
    const payload = {
      id,
      user_id: userId,
      name: data.name,
      meal_type: data.meal_type,
      description: data.description,
      tags: data.tags ?? [],
      ingredients: parseIngredients(data.ingredients),
      instructions: data.instructions,
      image_url: (data as { image_url?: string }).image_url || undefined,
      source_url: data.sourceUrl || null,
      ...(typeof data.prep_time_minutes === "number"
        ? { prep_time_minutes: data.prep_time_minutes }
        : {}),
      ...(typeof data.cook_time_minutes === "number"
        ? { cook_time_minutes: data.cook_time_minutes }
        : {}),
      ...(typeof data.servings === "number" ? { servings: data.servings } : {}),
    };
    const { data: meal, error } = await supabase.from("meals").upsert(payload).select().single();
    if (error) throw error;
    return meal as StorableMeal;
  }

  async get(id: string) {
    const supabase = this.getClient();
    const { data, error } = await supabase.from("meals").select("*").eq("id", id).maybeSingle();
    if (error) throw error;
    return data ? mealFromRow(data) : undefined;
  }

  async getAll(): Promise<Meal[]> {
    const supabase = this.getClient();
    const { data, error } = await supabase.from("meals").select("*");
    if (error) throw error;
    return (data ?? []).map(mealFromRow);
  }

  async delete(id: string) {
    const supabase = this.getClient();
    const { error } = await supabase.from("meals").delete().eq("id", id);
    if (error) throw error;
  }
}

// --- Local Storage Adapter --- //

class LocalStorageAdapter implements StorageAdapter {
  private readLocal(): StorableMeal[] {
    if (typeof window === "undefined") {
      throw new Error(
        "LocalStorageAdapter cannot be used outside the browser. " +
        "Server code must use SupabaseAdapter with an authenticated user.",
      );
    }
    try {
      const parsed = JSON.parse(localStorage.getItem(LOCAL_MEALS_KEY) ?? "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private writeLocal(meals: StorableMeal[]) {
    if (typeof window === "undefined") {
      throw new Error(
        "LocalStorageAdapter cannot be used outside the browser. " +
        "Server code must use SupabaseAdapter with an authenticated user.",
      );
    }
    localStorage.setItem(LOCAL_MEALS_KEY, JSON.stringify(meals));
  }

  async upsert(data: MealFormInputs, id?: string, _userId?: string) {
    const meals = this.readLocal();
    if (id) {
      const idx = meals.findIndex((m) => m.id === id);
      if (idx >= 0) {
        meals[idx] = { ...meals[idx], ...data } as StorableMeal;
      }
    } else {
      const newId = crypto.randomUUID();
      meals.push({ ...data, id: newId, created_at: new Date().toISOString() } as StorableMeal);
      id = newId;
    }
    this.writeLocal(meals);
    return meals.find((m) => m.id === id);
  }

  async get(id: string) {
    return (await this.getAll()).find((m) => m.id === id);
  }

  async getAll(): Promise<Meal[]> {
    return this.readLocal()
      .map(stored => {
        const validation = localStorageMealSchema.safeParse(stored);
        if (!validation.success) {
          console.warn('Invalid meal data in localStorage:', validation.error.message);
          return null;
        }
        const validated = validation.data;
        return {
          ...validated,
          meal_type: validated.meal_type ?? MEAL_TYPES[0],
          description: validated.description ?? "",
          tags: validated.tags ?? [],
          ingredients: typeof validated.ingredients === "string"
            ? this.parseLegacyIngredients(validated.ingredients)
            : parseIngredients(validated.ingredients),
          instructions: validated.instructions ?? "",
          sourceUrl: validated.sourceUrl ?? "",
        } as Meal;
      })
      .filter((meal): meal is Meal => meal !== null);
  }

  /** Older app versions stored "2 cups flour, 1 egg" as a single string. */
  private parseLegacyIngredients(ingredientsStr: string): Meal['ingredients'] {
    if (!ingredientsStr.trim()) return [];
    return ingredientsStr.split(',').map(ing => {
      const parts = ing.trim().split(' ');
      if (parts.length >= 2) {
        const quantity = parseFloat(parts[0]);
        const unit = parts[1];
        const name = parts.slice(2).join(' ');
        return {
          name: name || ing.trim(),
          quantity: isNaN(quantity) ? 1 : quantity,
          unit: unit || 'unit'
        };
      }
      return { name: ing.trim(), quantity: 1, unit: 'unit' };
    });
  }

  async delete(id: string) {
    this.writeLocal(this.readLocal().filter((m) => m.id !== id));
  }
}

// --- Factory --- //

function getMealAdapter(isAuthenticated: boolean, client?: SupabaseClient): StorageAdapter {
  if (isAuthenticated) {
    return new SupabaseAdapter(client);
  }
  return new LocalStorageAdapter();
}

// Internal exports for meals.ts and anonymousDataMigration.ts only
/** @internal */
export { SupabaseAdapter, LocalStorageAdapter, getMealAdapter };

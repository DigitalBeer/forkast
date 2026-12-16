import { z } from "zod";
import { isValid, parseISO } from "date-fns";
import { ISO_DATE_REGEX } from "@/lib/meal-plan/save-plan";
import { MEAL_TYPES } from "@/types/meal";

export function isValidIsoDate(value: string): boolean {
  return ISO_DATE_REGEX.test(value) && isValid(parseISO(value));
}

export function parsePositiveIntId(raw: string): number | null {
  if (!/^\d+$/.test(raw)) return null;
  const num = Number(raw);
  return Number.isSafeInteger(num) && num > 0 ? num : null;
}

export async function parseJsonBody<S extends z.ZodTypeAny>(
  req: Request,
  schema: S,
): Promise<{ ok: true; data: z.infer<S> } | { ok: false; error: string }> {
  const raw = await req.json().catch(() => undefined);
  if (raw === undefined) {
    return { ok: false, error: "Invalid JSON body" };
  }
  const result = schema.safeParse(raw);
  if (!result.success) {
    const firstIssue = result.error.issues[0];
    return { ok: false, error: firstIssue?.message || "Invalid request body" };
  }
  return { ok: true, data: result.data };
}

export const isoDateSchema = z
  .string()
  .refine(isValidIsoDate, "Expected valid date (YYYY-MM-DD)");

export const profilePreferencesPutSchema = z.object({
  dietaryPreferences: z.array(z.string().max(64)).max(50).optional(),
  dislikedIngredients: z.array(z.string().max(100)).max(100).optional(),
  mealTypePreferences: z.record(z.string(), z.unknown()).optional(),
  onboardingCompleted: z.boolean().optional(),
});

export const staplesPostSchema = z.object({
  staples: z
    .array(
      z
        .object({
          name: z.unknown().optional(),
          category: z.unknown().optional(),
        })
        .passthrough(),
    )
    .max(500),
});

export const recommendationDismissSchema = z.object({
  mealName: z.string().trim().min(1, "mealName is required").max(200),
});

export const recommendationAddSchema = z.object({
  name: z.string().trim().min(1, "name is required").max(200),
  mealType: z.unknown().optional(),
});

export function resolveRecommendationMealType(value: unknown): string {
  return typeof value === "string" &&
    (MEAL_TYPES as readonly string[]).includes(value)
    ? value
    : "Dinner";
}

export const createShareSchema = z.object({
  includeDetails: z.boolean().optional().default(false),
  includeShoppingList: z.boolean().optional().default(false),
  expiresAt: z.union([z.string(), z.null()]).optional(),
});

export const duplicatePlanSchema = z.object({
  fromWeekStart: isoDateSchema,
});

export const scrapeRecipeSchema = z.object({
  url: z.string().trim().min(1),
});

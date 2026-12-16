import { z } from "zod";
import { isHttpUrl } from "@/lib/utils";

const isValidUrl = (value: string) => {
  if (!value) return true; // Empty is valid (optional field)
  try {
    const url = value.includes("://") ? value : `https://${value}`;
    new URL(url);
    return true;
  } catch {
    return false;
  }
};

const coerceOptionalNumber = (schema: z.ZodNumber) =>
  z.preprocess((value) => {
    if (value === "" || value === null || value === undefined) return undefined;
    if (typeof value === "number" && Number.isNaN(value)) return undefined;
    return value;
  }, schema.optional());

export const mealSchema = z.object({
  name: z.string().min(1, "Name is required"),
  meal_type: z.preprocess(
    (value) => (value === "" ? undefined : value),
    z.enum(["Breakfast", "Lunch", "Dinner", "Snack"]).optional(),
  ),
  description: z.string().optional(),
  sourceUrl: z
    .string()
    .refine((value) => !value || isValidUrl(value), {
      message: "Please enter a valid URL (e.g., example.com or http://example.com)",
    })
    .transform((value) => {
      if (!value) return "";
      return value.includes("://") ? value : `https://${value}`;
    })
    // Rendered as a link, so only web URLs (blocks `javascript:` etc.).
    .refine((value) => !value || isHttpUrl(value), {
      message: "URL must start with http:// or https://",
    })
    .optional(),
  tags: z.string().array().optional(),
  ingredients: z
    .object({
      name: z.string().optional().default(""),
      quantity: z.preprocess(
        (value) => {
          if (value === "" || value === null || value === undefined) return undefined;
          if (typeof value === "number" && Number.isNaN(value)) return undefined;
          return value;
        },
        z.coerce.number().positive("Qty must be >0").optional(),
      ),
      unit: z.string().optional().default(""),
    })
    .superRefine((ingredient, ctx) => {
      const hasAny =
        (ingredient.name ?? "").trim().length > 0 ||
        (ingredient.quantity !== undefined && Number.isFinite(ingredient.quantity)) ||
        (ingredient.unit ?? "").trim().length > 0;

      if (!hasAny) return;

      if (!(ingredient.name ?? "").trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["name"],
          message: "Add the ingredient name (or remove this row)",
        });
      }
    })
    .array()
    .optional()
    .default([]),
  image: z.any().optional(),
  image_url: z.string().optional(),
  instructions: z.string().optional(),
  prep_time_minutes: coerceOptionalNumber(
    z.coerce
      .number()
      .int("Prep time must be a whole number")
      .min(0, "Prep time cannot be negative"),
  ),
  cook_time_minutes: coerceOptionalNumber(
    z.coerce
      .number()
      .int("Cook time must be a whole number")
      .min(0, "Cook time cannot be negative"),
  ),
  servings: coerceOptionalNumber(
    z.coerce
      .number()
      .int("Servings must be a whole number")
      .positive("Servings must be at least 1"),
  ),
});

export type MealFormInputs = z.infer<typeof mealSchema>;

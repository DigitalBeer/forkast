"use client";

import { useEffect } from "react";
import { useForm, useFieldArray, FieldErrors } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { MealImageUpload } from "./MealImageUpload";
import { MealRecipeImportSection } from "./form/MealRecipeImportSection";
import { MealIngredientsSection } from "./form/MealIngredientsSection";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { cn, isHttpUrl } from "@/lib/utils";
import { mealSchema, type MealFormInputs } from "@/lib/validation/meal";
import {
  parseDurationMinutes,
  parseIngredientLine,
  parseServingsCount,
} from "@/lib/ingredients/parse-ingredient-line";
import { TagAutocomplete } from "@/components/ui/TagAutocomplete";
import { useTags } from "@/hooks/useTags";
import { useAuthStore } from "@/store/auth";
import { useHydration } from "@/hooks/useHydration";
import { useSubscription } from "@/hooks/useSubscription";
import { MealTypeIcon } from "@/components/ui/MealTypeIcon";
import { toast } from "sonner";
import type { ScrapedRecipe } from "@/lib/scraping/types";

export { mealSchema, type MealFormInputs } from "@/lib/validation/meal";

export interface MealFormProps {
  defaultValues?: MealFormInputs;
  onSubmit: (data: MealFormInputs) => Promise<void> | void;
  submitLabel?: string;
  className?: string;
}

export function MealForm({ defaultValues, onSubmit, submitLabel = "Save Meal", className }: MealFormProps) {
  const { control, register, handleSubmit, formState: { errors, isSubmitting }, setValue, watch, reset } = useForm<MealFormInputs>({
    reValidateMode: 'onChange',
    resolver: zodResolver(mealSchema),
    defaultValues: defaultValues ?? {
      name: "",
      description: "",
      tags: [],
      sourceUrl: "",
      ingredients: [{ name: "", quantity: undefined, unit: "" }],
      instructions: "",
      image_url: "",
      prep_time_minutes: undefined,
      cook_time_minutes: undefined,
      servings: undefined,
    },
  });

  const {
    fields: ingredientFields,
    append: addIngredient,
    remove: removeIngredient,
    replace: replaceIngredients,
  } = useFieldArray({ control, name: "ingredients" });

  useEffect(() => {
    if (ingredientFields.length === 0) {
      addIngredient({ name: "", quantity: undefined, unit: "" });
    }
  }, [ingredientFields.length, addIngredient]);

  const { user } = useAuthStore();
  const { tags: availableTags, createTag } = useTags();
  const hydrated = useHydration();
  const { isPremium, loading: subscriptionLoading } = useSubscription();
  const sourceUrlRegister = register("sourceUrl");

  const handleTagsChange = (tags: string[]) => {
    setValue("tags", tags, { shouldValidate: true });
  };

  const handleCreateTag = async (tagName: string) => {
    if (!hydrated || !user) return null;
    const newTag = await createTag(tagName);
    // Adapt the returned object to match the expected type
    if (newTag) {
      return { id: newTag.id, name: newTag.name };
    }
    return null;
  };

  const submit = async (data: MealFormInputs) => {
    const cleaned = {
      ...data,
      ingredients: (data.ingredients ?? []).filter(i => i.name.trim()),
    } as MealFormInputs;
    await onSubmit(cleaned);
  }

  const onFormError = (_errors: FieldErrors) => {
    toast.error("Please fix the highlighted fields before saving.");
  };

  const handleRecipeImport = (recipe: ScrapedRecipe) => {
    // Check if there's already content in the ingredients or instructions
    const currentIngredients = watch("ingredients") || [];
    const hasExistingData = (currentIngredients.some(ing => ing.name.trim().length > 0)) ||
      (watch("instructions")?.trim().length || 0) > 0 ||
      (watch("name")?.trim().length || 0) > 0;

    if (hasExistingData) {
      if (!window.confirm('Importing this recipe will replace your current form data. Are you sure you want to proceed?')) {
        return;
      }
    }

    // Populate form with scraped data
    setValue("name", recipe.name, { shouldValidate: true });
    setValue("sourceUrl", recipe.sourceUrl, { shouldValidate: true });
    setValue("instructions", recipe.instructions, { shouldValidate: true });
    setValue("prep_time_minutes", parseDurationMinutes(recipe.prepTime), { shouldValidate: true });
    setValue("cook_time_minutes", parseDurationMinutes(recipe.cookTime), { shouldValidate: true });
    setValue("servings", parseServingsCount(recipe.servings), { shouldValidate: true });

    const currentImageUrl = watch("image_url")?.trim();
    if (!currentImageUrl && isHttpUrl(recipe.imageUrl)) {
      setValue("image_url", recipe.imageUrl, { shouldValidate: false });
    }

    // Convert scraped ingredient strings into structured { name, quantity, unit } rows
    const importedIngredients = recipe.ingredients
      .map(parseIngredientLine)
      .filter(ing => ing.name.trim().length > 0);

    // Replace existing ingredients with imported ones atomically.
    // (Looping over `ingredientFields.length` with `removeIngredient(0)` froze
    // the tab because `ingredientFields` is a render snapshot.)
    if (importedIngredients.length > 0) {
      replaceIngredients(importedIngredients);
    }
  };

  return (
    <form onSubmit={handleSubmit(submit, onFormError)} className={cn("space-y-6", className)} noValidate aria-label="Meal information form" aria-busy={isSubmitting} data-testid="meal-form">
      {/* Name */}
      <div>
        <label className="block text-sm font-medium mb-1" htmlFor="name">
          Meal Name<span className="text-destructive" aria-hidden="true">*</span>
          <span className="sr-only"> (required)</span>
        </label>
        <Input
          id="name"
          placeholder="Tacos"
          aria-invalid={!!errors.name}
          aria-describedby={errors.name ? "name-error" : undefined}
          disabled={isSubmitting}
          {...register("name", { required: true })}
          required
        />
        {errors.name && (
          <p id="name-error" className="text-xs text-destructive mt-1" role="alert">
            {errors.name.message}
          </p>
        )}
      </div>

      {/* Import from URL - Premium Feature */}
      <MealRecipeImportSection
        isPremium={isPremium}
        subscriptionLoading={subscriptionLoading}
        onImport={handleRecipeImport}
      />

      {/* Source URL */}
      <div>
        <label className="block text-sm font-medium mb-1" htmlFor="sourceUrl">
          Source URL
        </label>
        <Input
          id="sourceUrl"
          type="text"
          placeholder="example.com/recipe"
          {...sourceUrlRegister}
          onBlur={(e) => {
            sourceUrlRegister.onBlur(e);
            // Auto-format the URL when the field loses focus
            const value = e.target.value.trim();
            if (value && !value.match(/^https?:\/\//)) {
              setValue('sourceUrl', `https://${value}`, { shouldValidate: true });
            }
          }}
        />
        {errors.sourceUrl && (
          <p className="text-xs text-destructive mt-1" role="alert">{errors.sourceUrl.message}</p>
        )}
      </div>

      {/* Meal Type */}
      <div>
        <label className="block text-sm font-medium mb-1" htmlFor="meal_type">
          Meal Type
        </label>
        <div className="flex items-center gap-2">
          {watch("meal_type") && (
            <MealTypeIcon type={watch("meal_type") as string} size="md" />
          )}
          <select
            id="meal_type"
            className="w-full rounded-md border border-input px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-ring"
            {...register("meal_type")}
          >
            <option value="">Select meal type...</option>
            <option value="Breakfast">Breakfast</option>
            <option value="Lunch">Lunch</option>
            <option value="Dinner">Dinner</option>
            <option value="Snack">Snack</option>
          </select>
        </div>
        {errors.meal_type && <p className="text-xs text-destructive mt-1" role="alert">{errors.meal_type.message}</p>}
      </div>

      {/* Prep Time, Cook Time & Servings */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="block text-sm font-medium mb-1" htmlFor="prep_time_minutes">
            Prep Time (min)
          </label>
          <Input
            id="prep_time_minutes"
            data-testid="prep-time-minutes"
            type="number"
            min="0"
            step="1"
            placeholder="15"
            aria-invalid={!!errors.prep_time_minutes}
            aria-describedby={errors.prep_time_minutes ? "prep-time-error" : undefined}
            disabled={isSubmitting}
            {...register("prep_time_minutes")}
          />
          {errors.prep_time_minutes && (
            <p id="prep-time-error" className="text-xs text-destructive mt-1" role="alert">
              {errors.prep_time_minutes.message}
            </p>
          )}
        </div>

        <div>
          <label className="block text-sm font-medium mb-1" htmlFor="cook_time_minutes">
            Cook Time (min)
          </label>
          <Input
            id="cook_time_minutes"
            data-testid="cook-time-minutes"
            type="number"
            min="0"
            step="1"
            placeholder="30"
            aria-invalid={!!errors.cook_time_minutes}
            aria-describedby={errors.cook_time_minutes ? "cook-time-error" : undefined}
            disabled={isSubmitting}
            {...register("cook_time_minutes")}
          />
          {errors.cook_time_minutes && (
            <p id="cook-time-error" className="text-xs text-destructive mt-1" role="alert">
              {errors.cook_time_minutes.message}
            </p>
          )}
        </div>

        <div>
          <label className="block text-sm font-medium mb-1" htmlFor="servings">
            Servings
          </label>
          <Input
            id="servings"
            data-testid="servings"
            type="number"
            min="1"
            step="1"
            placeholder="4"
            aria-invalid={!!errors.servings}
            aria-describedby={errors.servings ? "servings-error" : undefined}
            disabled={isSubmitting}
            {...register("servings")}
          />
          {errors.servings && (
            <p id="servings-error" className="text-xs text-destructive mt-1" role="alert">
              {errors.servings.message}
            </p>
          )}
        </div>
      </div>

      {/* Description */}
      <div>
        <label className="block text-sm font-medium mb-1" htmlFor="description">
          Description
        </label>
        <textarea
          id="description"
          className="w-full h-20 rounded-md border border-input px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-ring"
          placeholder="A quick description"
          {...register("description")}
        />
        {errors.description && <p className="text-xs text-destructive mt-1" role="alert">{errors.description.message}</p>}
      </div>

      {/* Tags */}
      <div>
        <label className="block text-sm font-medium mb-1" htmlFor="tags">
          Tags
        </label>
        <TagAutocomplete
          value={watch("tags") || []}
          onChange={handleTagsChange}
          suggestions={availableTags.map(tag => tag.name)}
          onCreateTag={handleCreateTag}
          placeholder="Add tags..."
          disabled={isSubmitting}
        />
      </div>




      {/* Ingredients */}
      <MealIngredientsSection
        fields={ingredientFields}
        append={addIngredient}
        remove={removeIngredient}
        register={register}
        watch={watch}
        setValue={setValue}
        errors={errors}
        isSubmitting={isSubmitting}
      />

      {/* Instructions */}
      <div>
        <label className="block text-sm font-medium mb-1" htmlFor="instructions">
          Cooking Instructions
        </label>
        <textarea
          id="instructions"
          className="w-full min-h-[120px] rounded-md border border-input px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-ring"
          placeholder="Step-by-step instructions..."
          {...register("instructions")}
        />
        {errors.instructions && <p className="text-xs text-destructive mt-1">{errors.instructions.message}</p>}
      </div>

      {/* Image Upload */}
      <div>
        <label className="block text-sm font-medium mb-1">Meal Image</label>
        <MealImageUpload
          currentImageUrl={watch("image_url") || undefined}
          onImageUrlChange={(url) => setValue("image_url", url ?? "", { shouldValidate: false })}
          disabled={isSubmitting}
        />
      </div>

      {/* Form Actions */}
      <div className="flex flex-col sm:flex-row gap-3 pt-2">
        <Button
          type="submit"
          data-testid="save-meal"
          disabled={isSubmitting}
          className="w-full sm:w-auto"
          aria-busy={isSubmitting}
          aria-live="polite"
        >
          {isSubmitting ? "Saving..." : submitLabel}
        </Button>

        <Button
          type="button"
          variant="outline"
          onClick={() => {
            if (window.confirm('Are you sure you want to clear the form?')) {
              reset();
            }
          }}
          disabled={isSubmitting}
          className="w-full sm:w-auto"
        >
          Clear Form
        </Button>
      </div>
    </form>
  );
}

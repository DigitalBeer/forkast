"use client";

import { useEffect, useRef, useState } from "react";
import type {
  FieldArrayWithId,
  FieldErrors,
  UseFieldArrayAppend,
  UseFieldArrayRemove,
  UseFormRegister,
  UseFormSetValue,
  UseFormWatch,
} from "react-hook-form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { MeasurementConverter } from "@/components/common/MeasurementConverter";
import { getUnitCategory } from "@/lib/measurements/conversions";
import type { MealFormInputs } from "@/lib/validation/meal";

interface MealIngredientsSectionProps {
  fields: FieldArrayWithId<MealFormInputs, "ingredients", "id">[];
  append: UseFieldArrayAppend<MealFormInputs, "ingredients">;
  remove: UseFieldArrayRemove;
  register: UseFormRegister<MealFormInputs>;
  watch: UseFormWatch<MealFormInputs>;
  setValue: UseFormSetValue<MealFormInputs>;
  errors: FieldErrors<MealFormInputs>;
  isSubmitting: boolean;
}

export function MealIngredientsSection({
  fields,
  append,
  remove,
  register,
  watch,
  setValue,
  errors,
  isSubmitting,
}: MealIngredientsSectionProps) {
  const [converterOpen, setConverterOpen] = useState<number | null>(null);
  const focusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (focusTimerRef.current !== null) {
        clearTimeout(focusTimerRef.current);
      }
    };
  }, []);

  return (
    <fieldset className="space-y-2" disabled={isSubmitting}>
      <legend className="block text-sm font-medium mb-1">Ingredients</legend>
      <div className="space-y-3">
        {fields.map((field, index) => (
          <div
            key={field.id}
            className="flex flex-col sm:flex-row gap-2 items-start sm:items-center"
          >
            <div className="flex-1 w-full space-y-1">
              <label htmlFor={`ingredient-${index + 1}-name`} className="sr-only">
                Ingredient {index + 1} name
              </label>
              <Input
                id={`ingredient-${index + 1}-name`}
                data-testid={`ingredient-${index + 1}-name`}
                placeholder="e.g., Flour"
                aria-invalid={!!errors.ingredients?.[index]?.name}
                aria-describedby={
                  errors.ingredients?.[index]?.name
                    ? `ingredient-${index + 1}-error`
                    : undefined
                }
                {...register(`ingredients.${index}.name` as const)}
                className="w-full"
              />
              {(errors.ingredients?.[index]?.name ||
                errors.ingredients?.[index]?.quantity) && (
                <p
                  id={`ingredient-${index + 1}-error`}
                  className="text-xs text-destructive mt-1"
                  role="alert"
                >
                  {errors.ingredients?.[index]?.name?.message ??
                    errors.ingredients?.[index]?.quantity?.message}
                </p>
              )}
            </div>

            <div className="flex gap-2 w-full sm:w-auto">
              <div className="w-24">
                <label
                  htmlFor={`ingredient-${index + 1}-quantity`}
                  className="sr-only"
                >
                  Quantity
                </label>
                <Input
                  id={`ingredient-${index + 1}-quantity`}
                  data-testid={`ingredient-${index + 1}-quantity`}
                  type="number"
                  step="0.1"
                  min="0"
                  placeholder="Qty"
                  aria-label={`Quantity for ingredient ${index + 1}`}
                  aria-invalid={!!errors.ingredients?.[index]?.quantity}
                  {...register(`ingredients.${index}.quantity`)}
                  className="w-full"
                />
              </div>

              <div className="w-20">
                <label htmlFor={`ingredient-${index + 1}-unit`} className="sr-only">
                  Unit
                </label>
                <select
                  id={`ingredient-${index + 1}-unit`}
                  data-testid={`ingredient-${index + 1}-unit`}
                  className="w-full border rounded-md px-2 py-2 text-sm h-10 bg-background"
                  aria-label={`Unit for ingredient ${index + 1}`}
                  {...register(`ingredients.${index}.unit` as const)}
                >
                  <option value="">–</option>
                  <option value="g">g</option>
                  <option value="kg">kg</option>
                  <option value="oz">oz</option>
                  <option value="lb">lb</option>
                  <option value="ml">ml</option>
                  <option value="l">l</option>
                  <option value="cup">cup</option>
                  <option value="tsp">tsp</option>
                  <option value="tbsp">tbsp</option>
                  <option value="pinch">pinch</option>
                  <option value="clove">clove</option>
                  <option value="tin">tin</option>
                  <option value="pack">pack</option>
                  <option value="bunch">bunch</option>
                </select>
              </div>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-10 px-2 shrink-0 text-xs"
                aria-label={`Convert units for ingredient ${index + 1}`}
                data-testid={`convert-ingredient-${index + 1}`}
                onClick={() =>
                  setConverterOpen(converterOpen === index ? null : index)
                }
                disabled={!getUnitCategory(watch(`ingredients.${index}.unit`) || "")}
              >
                Convert
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-10 w-10 shrink-0"
                aria-label={`Remove ingredient ${index + 1}`}
                onClick={() => remove(index)}
              >
                <span aria-hidden="true">✕</span>
              </Button>
            </div>
            {converterOpen === index && (
              <div className="w-full mt-2 print:hidden">
                <MeasurementConverter
                  mode="ingredient"
                  initialValue={watch(`ingredients.${index}.quantity`) || 1}
                  initialUnit={watch(`ingredients.${index}.unit`) || ""}
                  onApply={(value, unit) => {
                    setValue(`ingredients.${index}.quantity`, value, {
                      shouldValidate: true,
                    });
                    setValue(`ingredients.${index}.unit`, unit, {
                      shouldValidate: true,
                    });
                    setConverterOpen(null);
                  }}
                  onClose={() => setConverterOpen(null)}
                />
              </div>
            )}
          </div>
        ))}

        <Button
          type="button"
          data-testid="add-ingredient"
          variant="secondary"
          size="sm"
          onClick={() => {
            const newIndex = fields.length + 1;
            append({ name: "", quantity: undefined, unit: "" });
            if (focusTimerRef.current !== null) {
              clearTimeout(focusTimerRef.current);
            }
            focusTimerRef.current = setTimeout(() => {
              const newInput = document.getElementById(
                `ingredient-${newIndex}-name`,
              );
              if (newInput) newInput.focus();
            }, 0);
          }}
          className="mt-2"
        >
          + Add Ingredient
        </Button>
      </div>
      {errors.ingredients && (
        <p className="text-xs text-destructive mt-1" role="alert">
          {errors.ingredients.message}
        </p>
      )}
    </fieldset>
  );
}

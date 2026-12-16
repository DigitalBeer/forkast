'use client';

import Link from 'next/link';
import { Utensils } from 'lucide-react';
import { MealImage } from '@/components/meals/MealImage';
import type { MealPlanMeal } from '@/types/meal';

interface MealPhotosCarouselProps {
  meals: MealPlanMeal[];
}

export function MealPhotosCarousel({ meals }: MealPhotosCarouselProps) {
  if (meals.length === 0) {
    return null;
  }

  return (
    <div className="bg-card rounded-xl shadow-sm border border-border p-6 lg:col-span-3">
      <div className="flex items-center gap-3 mb-4">
        <div className="p-2 bg-meal-breakfast/10 rounded-lg">
          <Utensils className="w-5 h-5 text-meal-breakfast" />
        </div>
        <h2 className="text-lg font-serif font-semibold text-foreground">
          Your Meals
        </h2>
      </div>

      <div className="flex gap-4 overflow-x-auto pb-2">
        {meals.slice(0, 8).map(meal => (
          <Link
            key={meal.id}
            href={`/meals/${meal.id}`}
            className="flex-shrink-0 w-32 group focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
          >
            <MealImage
              src={meal.image_url || meal.thumbnail}
              alt={meal.name}
              size="thumbnail"
              mealName={meal.name}
            />
            <p className="text-xs text-muted-foreground group-hover:text-foreground mt-1 truncate">
              {meal.name}
            </p>
          </Link>
        ))}
      </div>
    </div>
  );
}

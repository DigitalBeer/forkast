'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '@/store/auth';
import { getMeal, markMealCooked } from '@/lib/data/meals';
import { queryKeys } from '@/lib/query-keys';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Edit, Trash2, Loader2, CheckCircle2 } from 'lucide-react';
import Link from 'next/link';
import { MealImage } from '@/components/meals/MealImage';
import { formatDistanceToNow } from 'date-fns';
import { useImageUpload } from '@/hooks/useImageUpload';
import { toast } from 'sonner';
import { PaperPage } from '@/components/layout/PaperPage';

import { parseIngredients, type Meal } from '@/types/meal';
import { isHttpUrl } from '@/lib/utils';

export default function MealDetailPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const params = useParams<{ id: string }>();
  const { user, loading: authLoading } = useAuthStore();

  const [meal, setMeal] = useState<Meal | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [removeImageLoading, setRemoveImageLoading] = useState(false);
  const [markingCooked, setMarkingCooked] = useState(false);

  const handleCooked = async () => {
    if (!meal) return;
    setMarkingCooked(true);
    const result = await markMealCooked(meal.id, { source: 'meal-page' });
    setMarkingCooked(false);
    if (result.success) {
      setMeal({
        ...meal,
        last_prepared: new Date().toISOString(),
        usage_count: (meal.usage_count ?? 0) + 1,
      });
      void queryClient.invalidateQueries({ queryKey: queryKeys.meals.all });
      toast.success(`Marked "${meal.name}" as cooked today`);
    } else {
      toast.error(result.error ?? 'Failed to mark meal as cooked');
    }
  };

  // Fetch meal data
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
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load meal');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    fetchMeal(params.id);

    return () => {
      cancelled = true;
    };
  }, [params?.id, user, authLoading]);

  const { deleteImage } = useImageUpload();

  const handleRemoveImage = async () => {
    if (!meal?.image_url) return;
    setRemoveImageLoading(true);
    try {
      // Step 1: Delete from storage — only proceed if successful
      const deleted = await deleteImage(meal.image_url);
      if (!deleted) {
        toast.error('Failed to remove image from storage. Please try again.');
        setRemoveImageLoading(false);
        return;
      }

      // Step 2: Update meal record to clear image_url
      // Only send image_url — name omitted to avoid stale-overwrite race
      const updateRes = await fetch('/api/meals', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: meal.id, image_url: null }),
      });

      if (!updateRes.ok) {
        const payload = (await updateRes.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(payload?.error ?? 'Failed to update meal');
      }

      // Step 3: Update local state and invalidate meals cache
      setMeal(prev => (prev ? { ...prev, image_url: undefined } : null));
      void queryClient.invalidateQueries({ queryKey: queryKeys.meals.all });
      toast.success('Image removed');
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to remove image';
      toast.error(message);
    } finally {
      setRemoveImageLoading(false);
    }
  };

  if (loading)
    return <p className="p-4 text-sm text-muted-foreground">Loading...</p>;
  if (error) return <p className="p-4 text-sm text-destructive">{error}</p>;
  if (!meal) return <p className="p-4 text-sm">Meal not found.</p>;

  return (
    <PaperPage>
      <div className="max-w-4xl mx-auto">
        {/* Nav */}
        <div className="flex items-center justify-between mb-6">
          <Button variant="ghost" onClick={() => router.back()}>
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back
          </Button>
          <div className="flex flex-wrap gap-2 justify-end">
            {user && (
              <Button variant="outline" onClick={handleCooked} disabled={markingCooked}>
                <CheckCircle2 className="w-4 h-4 mr-2" />
                {markingCooked ? 'Saving...' : 'Cooked today'}
              </Button>
            )}
            <Link href={`/meals/${meal.id}/edit`}>
              <Button>
                <Edit className="w-4 h-4 mr-2" />
                Edit Meal
              </Button>
            </Link>
          </div>
        </div>

        {/* Content */}
        <div>
          {/* Meal Header */}
          <div className="bg-white rounded-lg shadow-sm p-6 mb-6">
            <div className="flex flex-col md:flex-row gap-6">
              {/* Image */}
              {meal.image_url && (
                <div className="flex flex-col items-center gap-2">
                  <MealImage
                    src={meal.image_url}
                    alt={meal.name}
                    size="full"
                    className="w-full md:w-64 h-48 md:h-64"
                  />
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleRemoveImage}
                    disabled={removeImageLoading}
                    className="text-destructive hover:text-destructive"
                  >
                    {removeImageLoading ? (
                      <Loader2 className="w-4 h-4 mr-1 animate-spin" />
                    ) : (
                      <Trash2 className="w-4 h-4 mr-1" />
                    )}
                    Remove Image
                  </Button>
                </div>
              )}

              {/* Info */}
              <div className="flex-1">
                <h1 className="text-3xl font-bold text-gray-900 mb-2">
                  {meal.name}
                </h1>

                {meal.meal_type && (
                  <Badge variant="secondary" className="mb-4">
                    {meal.meal_type}
                  </Badge>
                )}

                {meal.last_prepared && (
                  <p className="text-sm text-gray-500 mb-4">
                    Last made{' '}
                    {formatDistanceToNow(new Date(meal.last_prepared), {
                      addSuffix: true,
                    })}
                  </p>
                )}

                {meal.description && (
                  <p className="text-gray-700 mb-4">{meal.description}</p>
                )}

                {isHttpUrl(meal.sourceUrl) && (
                  <a
                    href={meal.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary hover:text-primary/80 text-sm"
                  >
                    View Recipe Source
                  </a>
                )}
              </div>
            </div>
          </div>

          {/* Tags */}
          {meal.tags && meal.tags.length > 0 && (
            <div className="bg-white rounded-lg shadow-sm p-6 mb-6">
              <h2 className="text-lg font-semibold mb-3">Tags</h2>
              <div className="flex flex-wrap gap-2">
                {meal.tags.map(tag => (
                  <Badge key={tag} variant="outline">
                    {tag}
                  </Badge>
                ))}
              </div>
            </div>
          )}

          {/* Ingredients */}
          {(() => {
            const normalizedIngredients = parseIngredients(
              meal.ingredients,
            );
            return (
              normalizedIngredients.length > 0 && (
                <div className="bg-white rounded-lg shadow-sm p-6 mb-6">
                  <h2 className="text-lg font-semibold mb-3">Ingredients</h2>
                  <div className="space-y-2">
                    {normalizedIngredients.map((ingredient, index) => (
                      <div
                        key={index}
                        className="flex justify-between items-center py-2 border-b last:border-0"
                      >
                        <span className="font-medium">{ingredient.name}</span>
                        <span className="text-gray-500">
                          {ingredient.quantity} {ingredient.unit}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )
            );
          })()}

          {/* Instructions */}
          {meal.instructions && (
            <div className="bg-white rounded-lg shadow-sm p-6">
              <h2 className="text-lg font-semibold mb-3">Instructions</h2>
              <div className="whitespace-pre-wrap text-gray-700">
                {meal.instructions}
              </div>
            </div>
          )}
        </div>
      </div>
    </PaperPage>
  );
}

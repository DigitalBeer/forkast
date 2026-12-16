'use client';

import { useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '@/store/auth';
import { getMeal, markMealCooked } from '@/lib/data/meals';
import { queryKeys } from '@/lib/query-keys';
import { createClient } from '@/lib/supabase/client';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  ArrowLeft,
  Edit,
  Trash2,
  Loader2,
  CheckCircle2,
  Clock,
  Users,
  Minus,
  Plus,
  RotateCcw,
  Thermometer,
} from 'lucide-react';
import Link from 'next/link';
import { MealImage } from '@/components/meals/MealImage';
import { MeasurementConverter } from '@/components/common/MeasurementConverter';
import { formatDistanceToNow } from 'date-fns';
import { useImageUpload } from '@/hooks/useImageUpload';
import { toast } from 'sonner';
import { PaperPage } from '@/components/layout/PaperPage';
import {
  convert,
  formatConvertedValue,
  getUnitCategory,
} from '@/lib/measurements/conversions';
import { parseIngredients, type Meal } from '@/types/meal';
import { isHttpUrl } from '@/lib/utils';

type UnitDisplayMode = 'original' | 'metric' | 'imperial';

const CULINARY_FRACTIONS: Array<{ value: number; glyph: string }> = [
  { value: 0.125, glyph: '⅛' },
  { value: 0.25, glyph: '¼' },
  { value: 1 / 3, glyph: '⅓' },
  { value: 0.375, glyph: '⅜' },
  { value: 0.5, glyph: '½' },
  { value: 0.625, glyph: '⅝' },
  { value: 2 / 3, glyph: '⅔' },
  { value: 0.75, glyph: '¾' },
  { value: 0.875, glyph: '⅞' },
];

const FRACTION_FRIENDLY_UNITS = new Set(['', 'cup', 'tsp', 'tbsp', 'oz', 'lb']);

function formatDurationBadge(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins > 0 ? `${hours} hr ${mins} min` : `${hours} hr`;
}

function formatDisplayQuantity(value: number, unit: string): string {
  if (!Number.isFinite(value) || value <= 0) return '';

  if (FRACTION_FRIENDLY_UNITS.has(unit.toLowerCase())) {
    const whole = Math.floor(value);
    const remainder = value - whole;

    if (remainder < 0.02) {
      return String(whole);
    }
    if (remainder >= 0.98) {
      return String(whole + 1);
    }

    const match = CULINARY_FRACTIONS.find(
      (f) => Math.abs(remainder - f.value) <= 0.02,
    );
    if (match) {
      return whole > 0 ? `${whole} ${match.glyph}` : match.glyph;
    }
  }

  return formatConvertedValue(value);
}

function convertIngredientForDisplay(
  quantity: number | undefined,
  unit: string,
  mode: UnitDisplayMode,
): { quantity: number | undefined; unit: string } {
  if (quantity === undefined || !Number.isFinite(quantity) || quantity <= 0 || mode === 'original') {
    return { quantity, unit };
  }

  const lower = unit.toLowerCase();
  const isLitre = lower === 'l';
  const category = isLitre ? 'volume' : getUnitCategory(lower);
  if (!category || category === 'temperature') {
    return { quantity, unit };
  }

  if (mode === 'metric') {
    if (category === 'weight') {
      if (lower === 'g' || lower === 'kg') return { quantity, unit: lower };
      const grams = convert(quantity, lower, 'g');
      if (grams === null) return { quantity, unit };
      if (grams >= 1000) {
        const kg = convert(grams, 'g', 'kg');
        return kg !== null ? { quantity: kg, unit: 'kg' } : { quantity: grams, unit: 'g' };
      }
      return { quantity: grams, unit: 'g' };
    }

    if (lower === 'ml' || lower === 'l') return { quantity, unit: lower };
    const ml = convert(quantity, lower, 'ml');
    if (ml === null) return { quantity, unit };
    if (ml >= 1000) {
      return { quantity: ml / 1000, unit: 'l' };
    }
    return { quantity: ml, unit: 'ml' };
  }

  // Imperial
  if (category === 'weight') {
    if (lower === 'oz' || lower === 'lb') return { quantity, unit: lower };
    const oz = convert(quantity, lower, 'oz');
    if (oz === null) return { quantity, unit };
    if (oz >= 16) {
      const lb = convert(oz, 'oz', 'lb');
      return lb !== null ? { quantity: lb, unit: 'lb' } : { quantity: oz, unit: 'oz' };
    }
    return { quantity: oz, unit: 'oz' };
  }

  if (lower === 'cup' || lower === 'tsp' || lower === 'tbsp') {
    return { quantity, unit: lower };
  }
  const mlValue = isLitre ? quantity * 1000 : quantity;
  if (mlValue < 15) {
    const tsp = convert(mlValue, 'ml', 'tsp');
    return tsp !== null ? { quantity: tsp, unit: 'tsp' } : { quantity, unit };
  }
  if (mlValue < 60) {
    const tbsp = convert(mlValue, 'ml', 'tbsp');
    return tbsp !== null ? { quantity: tbsp, unit: 'tbsp' } : { quantity, unit };
  }
  const cup = convert(mlValue, 'ml', 'cup');
  return cup !== null ? { quantity: cup, unit: 'cup' } : { quantity, unit };
}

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

  // Interactive cooking state
  const [targetServings, setTargetServings] = useState<number>(4);
  const [unitSystem, setUnitSystem] = useState<UnitDisplayMode>('original');
  const [preferredSystem, setPreferredSystem] = useState<'metric' | 'imperial' | null>(null);
  const userToggledUnitSystemRef = useRef(false);
  const [checkedIngredients, setCheckedIngredients] = useState<Record<number, boolean>>({});
  const [showTempConverter, setShowTempConverter] = useState(false);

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
          const loaded = response.data as Meal;
          setMeal(loaded);
          setTargetServings(
            loaded.servings && loaded.servings > 0 ? loaded.servings : 4,
          );
          setCheckedIngredients({});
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

  // Fetch user's preferred measurement system when signed in
  useEffect(() => {
    if (!user) {
      setPreferredSystem(null);
      return;
    }
    let cancelled = false;

    async function loadMeasurementPreference(userId: string) {
      try {
        const supabase = createClient();
        const { data } = await supabase
          .from('profiles')
          .select('measurement_system')
          .eq('id', userId)
          .maybeSingle();

        if (cancelled || !data) return;
        const system =
          data.measurement_system === 'imperial'
            ? 'imperial'
            : data.measurement_system === 'metric'
              ? 'metric'
              : null;

        setPreferredSystem(system);
        if (system && !userToggledUnitSystemRef.current) {
          setUnitSystem(system);
        }
      } catch {
        // Non-fatal: keep default 'original' display
      }
    }

    loadMeasurementPreference(user.id);
    return () => {
      cancelled = true;
    };
  }, [user]);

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

  const baseServings = meal.servings && meal.servings > 0 ? meal.servings : 4;
  const scaleFactor = targetServings / baseServings;
  const normalizedIngredients = parseIngredients(meal.ingredients);
  const checkedCount = Object.values(checkedIngredients).filter(Boolean).length;
  const hasPrep = typeof meal.prep_time_minutes === 'number';
  const hasCook = typeof meal.cook_time_minutes === 'number';
  const totalMinutes =
    hasPrep && hasCook
      ? (meal.prep_time_minutes ?? 0) + (meal.cook_time_minutes ?? 0)
      : undefined;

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

                <div className="flex flex-wrap items-center gap-2 mb-4">
                  {meal.meal_type && (
                    <Badge variant="secondary">{meal.meal_type}</Badge>
                  )}
                  {hasPrep && (
                    <Badge variant="outline" className="gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      Prep: {formatDurationBadge(meal.prep_time_minutes!)}
                    </Badge>
                  )}
                  {hasCook && (
                    <Badge variant="outline" className="gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      Cook: {formatDurationBadge(meal.cook_time_minutes!)}
                    </Badge>
                  )}
                  {totalMinutes !== undefined && (
                    <Badge variant="outline" className="gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      Total: {formatDurationBadge(totalMinutes)}
                    </Badge>
                  )}
                  {typeof meal.servings === 'number' && (
                    <Badge variant="outline" className="gap-1">
                      <Users className="w-3.5 h-3.5" />
                      {meal.servings} {meal.servings === 1 ? 'serving' : 'servings'}
                    </Badge>
                  )}
                </div>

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

          {/* Ingredients & Interactive Cooking Controls */}
          {normalizedIngredients.length > 0 && (
            <div className="bg-white rounded-lg shadow-sm p-6 mb-6">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
                <h2 className="text-lg font-semibold">Ingredients</h2>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Serving Scaler */}
                  <div
                    className="inline-flex items-center gap-1 border rounded-md px-2 py-1 bg-muted/30"
                    role="group"
                    aria-label="Serving scaler"
                  >
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      aria-label="Decrease servings"
                      data-testid="servings-decrease"
                      disabled={targetServings <= 1}
                      onClick={() => setTargetServings((s) => Math.max(1, s - 1))}
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </Button>
                    <span
                      className="text-sm font-medium px-1.5 min-w-[5.5rem] text-center"
                      data-testid="servings-display"
                    >
                      {targetServings} {targetServings === 1 ? 'serving' : 'servings'}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      aria-label="Increase servings"
                      data-testid="servings-increase"
                      onClick={() => setTargetServings((s) => s + 1)}
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </Button>
                    {targetServings !== baseServings && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs text-muted-foreground"
                        onClick={() => setTargetServings(baseServings)}
                      >
                        Reset
                      </Button>
                    )}
                  </div>

                  {/* Unit System Toggle */}
                  <div
                    className="inline-flex rounded-md border overflow-hidden"
                    role="group"
                    aria-label="Measurement unit system"
                  >
                    {(['original', 'metric', 'imperial'] as const).map((mode) => {
                      const label =
                        mode === 'original'
                          ? 'Original'
                          : mode === 'metric'
                            ? 'Metric'
                            : 'Imperial';
                      const active = unitSystem === mode;
                      const isPreferred = preferredSystem === mode;
                      return (
                        <button
                          key={mode}
                          type="button"
                          aria-pressed={active}
                          data-testid={`unit-toggle-${mode}`}
                          onClick={() => {
                            userToggledUnitSystemRef.current = true;
                            setUnitSystem(mode);
                          }}
                          className={`px-2.5 py-1.5 text-xs font-medium transition-colors ${
                            active
                              ? 'bg-primary text-primary-foreground'
                              : 'bg-background text-foreground hover:bg-muted'
                          }`}
                          title={isPreferred ? 'Your profile preference' : undefined}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                {normalizedIngredients.map((ingredient, index) => {
                  const checked = !!checkedIngredients[index];
                  const scaledQty =
                    ingredient.quantity !== undefined
                      ? ingredient.quantity * scaleFactor
                      : undefined;
                  const converted = convertIngredientForDisplay(
                    scaledQty,
                    ingredient.unit,
                    unitSystem,
                  );
                  const formattedQty =
                    converted.quantity !== undefined
                      ? formatDisplayQuantity(converted.quantity, converted.unit)
                      : '';
                  const measureText = [formattedQty, converted.unit]
                    .filter(Boolean)
                    .join(' ');

                  return (
                    <label
                      key={index}
                      className="flex justify-between items-center gap-3 py-2.5 px-2 -mx-2 rounded-md border-b last:border-0 cursor-pointer hover:bg-muted/30 transition-colors"
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setCheckedIngredients((prev) => ({
                              ...prev,
                              [index]: !prev[index],
                            }))
                          }
                          className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary shrink-0"
                        />
                        <span
                          className={`font-medium ${
                            checked ? 'line-through text-muted-foreground' : ''
                          }`}
                        >
                          {ingredient.name}
                        </span>
                      </span>
                      {measureText && (
                        <span
                          className={`text-sm shrink-0 ${
                            checked
                              ? 'line-through text-muted-foreground'
                              : 'text-gray-600'
                          }`}
                        >
                          {measureText}
                        </span>
                      )}
                    </label>
                  );
                })}
              </div>

              {/* Checklist reset & Temperature converter */}
              <div className="mt-4 pt-3 border-t flex flex-wrap items-center justify-between gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setCheckedIngredients({})}
                  disabled={checkedCount === 0}
                  data-testid="reset-checklist"
                >
                  <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
                  Reset checklist
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowTempConverter((prev) => !prev)}
                  aria-expanded={showTempConverter}
                  data-testid="temp-converter-toggle"
                >
                  <Thermometer className="w-4 h-4 mr-1.5" />
                  Temp Converter (°C ↔ °F)
                </Button>
              </div>

              {showTempConverter && (
                <div className="mt-4 max-w-sm">
                  <MeasurementConverter
                    mode="temperature"
                    initialValue={180}
                    initialUnit="c"
                    onClose={() => setShowTempConverter(false)}
                  />
                </div>
              )}
            </div>
          )}

          {/* Instructions */}
          {meal.instructions && (
            <div className="bg-white rounded-lg shadow-sm p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <h2 className="text-lg font-semibold">Instructions</h2>
                {normalizedIngredients.length === 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setShowTempConverter((prev) => !prev)}
                    aria-expanded={showTempConverter}
                    data-testid="temp-converter-toggle"
                  >
                    <Thermometer className="w-4 h-4 mr-1.5" />
                    Temp Converter (°C ↔ °F)
                  </Button>
                )}
              </div>
              {normalizedIngredients.length === 0 && showTempConverter && (
                <div className="mb-4 max-w-sm">
                  <MeasurementConverter
                    mode="temperature"
                    initialValue={180}
                    initialUnit="c"
                    onClose={() => setShowTempConverter(false)}
                  />
                </div>
              )}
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

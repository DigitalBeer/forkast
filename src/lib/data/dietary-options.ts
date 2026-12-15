export interface UserPreferences {
  dietaryPreferences: string[];
  dislikedIngredients: string[];
  mealTypePreferences: {
    breakfast: string[];
    lunch: string[];
    dinner: string[];
  };
}

// The one list of diets, used by onboarding, the profile page and the
// planner's filters. Ids are what is stored (profiles.dietary_preferences)
// and matched against meal tags; labels are for display.
export const DIETARY_TYPES = [
  'vegetarian',
  'vegan',
  'gluten-free',
  'dairy-free',
  'nut-free',
  'low-carb',
  'keto',
  'paleo',
  'halal',
  'kosher',
] as const;

export type DietaryType = (typeof DIETARY_TYPES)[number];

export const DIETARY_OPTIONS: ReadonlyArray<{
  id: DietaryType;
  label: string;
  icon: string;
  description: string;
}> = [
  { id: 'vegetarian', label: 'Vegetarian', icon: '🥗', description: 'No meat or fish' },
  { id: 'vegan', label: 'Vegan', icon: '🌱', description: 'No animal products' },
  { id: 'gluten-free', label: 'Gluten-Free', icon: '🌾', description: 'No gluten' },
  { id: 'dairy-free', label: 'Dairy-Free', icon: '🥛', description: 'No dairy' },
  { id: 'nut-free', label: 'Nut-Free', icon: '🥜', description: 'No nuts' },
  { id: 'low-carb', label: 'Low-Carb', icon: '🥦', description: 'Fewer carbs' },
  { id: 'keto', label: 'Keto', icon: '🥑', description: 'Low carb, high fat' },
  { id: 'paleo', label: 'Paleo', icon: '🍖', description: 'Whole foods, no grains' },
  { id: 'halal', label: 'Halal', icon: '🌙', description: 'Halal only' },
  { id: 'kosher', label: 'Kosher', icon: '✡️', description: 'Kosher only' },
];

export function dietaryLabel(id: string): string {
  return DIETARY_OPTIONS.find(o => o.id === id)?.label ?? id;
}

/**
 * Normalise stored/legacy values ("Vegetarian", "Gluten Free") to known ids,
 * dropping anything unknown. The profile page used to store capitalised
 * labels, which the planner then silently ignored.
 */
export function normalizeDietaryPreferences(values: unknown): DietaryType[] {
  if (!Array.isArray(values)) return [];
  const ids = values
    .filter((v): v is string => typeof v === 'string')
    .map(v => v.trim().toLowerCase().replace(/\s+/g, '-'))
    .filter((v): v is DietaryType => (DIETARY_TYPES as readonly string[]).includes(v));
  return [...new Set(ids)];
}

export const MEAL_TYPE_OPTIONS = {
  breakfast: [
    { id: 'continental', label: 'Continental' },
    { id: 'full-english', label: 'Full English' },
    { id: 'smoothie-bowl', label: 'Smoothie Bowl' },
    { id: 'overnight-oats', label: 'Overnight Oats' },
    { id: 'eggs-toast', label: 'Eggs & Toast' },
  ],
  lunch: [
    { id: 'salad', label: 'Salad' },
    { id: 'sandwich', label: 'Sandwich' },
    { id: 'soup', label: 'Soup' },
    { id: 'wrap', label: 'Wrap' },
    { id: 'grain-bowl', label: 'Grain Bowl' },
  ],
  dinner: [
    { id: 'italian', label: 'Italian' },
    { id: 'asian', label: 'Asian' },
    { id: 'mexican', label: 'Mexican' },
    { id: 'mediterranean', label: 'Mediterranean' },
    { id: 'indian', label: 'Indian' },
    { id: 'american-bbq', label: 'American BBQ' },
    { id: 'thai', label: 'Thai' },
  ],
} as const;

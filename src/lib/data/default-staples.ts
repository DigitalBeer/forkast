/**
 * Default staple ingredients that users commonly have in their pantry.
 * Users can customize this list in their profile settings.
 */
export interface Staple {
  id: string;
  name: string;
  category: 'spices' | 'oils' | 'grains' | 'dairy' | 'condiments' | 'other';
}

// Shelf-stable cupboard items only: fresh food (eggs, milk, butter) is left
// off, otherwise a new user's shopping list silently hides things they need
// to buy. Users can add their own on the Pantry staples page.
export const DEFAULT_STAPLES: Staple[] = [
  // Spices & Seasonings
  { id: 'salt', name: 'salt', category: 'spices' },
  { id: 'black-pepper', name: 'black pepper', category: 'spices' },
  { id: 'garlic-powder', name: 'garlic powder', category: 'spices' },
  { id: 'onion-powder', name: 'onion powder', category: 'spices' },
  { id: 'paprika', name: 'paprika', category: 'spices' },
  { id: 'dried-oregano', name: 'dried oregano', category: 'spices' },
  { id: 'dried-basil', name: 'dried basil', category: 'spices' },
  { id: 'cumin', name: 'cumin', category: 'spices' },
  { id: 'chilli-powder', name: 'chilli powder', category: 'spices' },
  { id: 'cinnamon', name: 'cinnamon', category: 'spices' },

  // Oils
  { id: 'olive-oil', name: 'olive oil', category: 'oils' },
  { id: 'vegetable-oil', name: 'vegetable oil', category: 'oils' },

  // Grains & Baking
  { id: 'flour', name: 'flour', category: 'grains' },
  { id: 'sugar', name: 'sugar', category: 'grains' },
  { id: 'brown-sugar', name: 'brown sugar', category: 'grains' },
  { id: 'rice', name: 'rice', category: 'grains' },
  { id: 'baking-powder', name: 'baking powder', category: 'grains' },
  { id: 'bicarbonate-of-soda', name: 'bicarbonate of soda', category: 'grains' },

  // Condiments
  { id: 'soy-sauce', name: 'soy sauce', category: 'condiments' },
  { id: 'vinegar', name: 'vinegar', category: 'condiments' },
  { id: 'ketchup', name: 'ketchup', category: 'condiments' },
  { id: 'mustard', name: 'mustard', category: 'condiments' },

  // Other
  { id: 'water', name: 'water', category: 'other' },
  { id: 'stock-cubes', name: 'stock cubes', category: 'other' },
];

/**
 * Get staple names as a lowercase set for quick lookup
 */
export function getStapleNamesSet(staples: Staple[]): Set<string> {
  return new Set(staples.map(s => s.name.toLowerCase()));
}

/**
 * Check if an ingredient is a staple (case-insensitive). It matches when the
 * staple is the whole ingredient or its last word(s), allowing a plural:
 * "sea salt" and "extra virgin olive oil" match "salt" / "olive oil", but
 * "onion" does not match "onion powder" and "rice noodles" does not match
 * "rice". (Plain substring matching used to mark onions as "already have".)
 */
export function isStapleIngredient(ingredientName: string, staples: Staple[]): boolean {
  const name = ingredientName.toLowerCase().trim().replace(/\s+/g, ' ');
  if (!name) return false;
  return staples.some(staple => {
    const stapleName = staple.name.toLowerCase().trim();
    if (!stapleName) return false;
    const escaped = stapleName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(^|\\s)${escaped}(e?s)?$`).test(name);
  });
}

/**
 * Group staples by category
 */
export function groupStaplesByCategory(staples: Staple[]): Record<string, Staple[]> {
  return staples.reduce((acc, staple) => {
    const category = staple.category;
    if (!acc[category]) {
      acc[category] = [];
    }
    acc[category].push(staple);
    return acc;
  }, {} as Record<string, Staple[]>);
}

export const STAPLE_CATEGORIES = ['spices', 'oils', 'grains', 'dairy', 'condiments', 'other'] as const;
export type StapleCategory = typeof STAPLE_CATEGORIES[number];

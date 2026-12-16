import type { Ingredient } from "@/types/meal";
import { convertVolume, convertWeight } from "@/lib/measurements/conversions";

export interface ShoppingListItem {
  name: string;
  quantity: number;
  unit: string;
  category: string;
}

export interface CustomShoppingItem {
  id: number;
  mealPlanId: number;
  name: string;
  quantity: number;
  unit: string;
  category: string;
  isChecked: boolean;
  createdAt?: string;
}

export class IngredientFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "IngredientFormatError";
  }
}

// Expanded categorization map with more ingredients
const CATEGORY_MAP: Record<string, string> = {
  // Produce
  apple: "produce", banana: "produce", onion: "produce", garlic: "produce",
  tomato: "produce", lettuce: "produce", carrot: "produce", pepper: "produce",
  spinach: "produce", potato: "produce", cilantro: "produce", lime: "produce",
  lemon: "produce", avocado: "produce", cucumber: "produce", broccoli: "produce",
  mushroom: "produce", celery: "produce", ginger: "produce", parsley: "produce",
  basil: "produce", mint: "produce", kale: "produce", cabbage: "produce",
  zucchini: "produce", squash: "produce", butternut: "produce", pumpkin: "produce",
  asparagus: "produce", beetroot: "produce", aubergine: "produce", eggplant: "produce",
  courgette: "produce", sweetcorn: "produce", corn: "produce", peas: "produce",
  beans: "produce", "green beans": "produce", "runner beans": "produce",
  leek: "produce", shallot: "produce", "spring onion": "produce", scallion: "produce",
  radish: "produce", turnip: "produce", swede: "produce", parsnip: "produce",
  orange: "produce", grapefruit: "produce", melon: "produce", watermelon: "produce",
  strawberry: "produce", raspberry: "produce", blueberry: "produce", berry: "produce",
  grape: "produce", pear: "produce", peach: "produce", mango: "produce",
  pineapple: "produce", coconut: "produce", kiwi: "produce", plum: "produce",
  cherry: "produce", fig: "produce", date: "produce", pomegranate: "produce",
  
  // Dairy
  milk: "dairy", cheese: "dairy", butter: "dairy", yogurt: "dairy", cream: "dairy",
  egg: "dairy", eggs: "dairy", cheddar: "dairy", mozzarella: "dairy", parmesan: "dairy",
  feta: "dairy", gouda: "dairy", brie: "dairy", "cream cheese": "dairy",
  "sour cream": "dairy", "greek yogurt": "dairy", mascarpone: "dairy",
  ricotta: "dairy", halloumi: "dairy", "cottage cheese": "dairy",
  "double cream": "dairy", "single cream": "dairy", "whipping cream": "dairy",
  
  // Meat
  chicken: "meat", beef: "meat", pork: "meat", bacon: "meat", turkey: "meat",
  sausage: "meat", ham: "meat", lamb: "meat", duck: "meat", venison: "meat",
  steak: "meat", mince: "meat", "ground beef": "meat", "ground turkey": "meat",
  prosciutto: "meat", salami: "meat", chorizo: "meat", pancetta: "meat",
  "chicken breast": "meat", "chicken thigh": "meat", "pork chop": "meat",
  "beef strip": "meat", "lamb chop": "meat", meatball: "meat",
  
  // Seafood
  salmon: "seafood", shrimp: "seafood", tuna: "seafood", cod: "seafood",
  prawn: "seafood", crab: "seafood", lobster: "seafood", mussel: "seafood",
  clam: "seafood", oyster: "seafood", squid: "seafood", calamari: "seafood",
  anchovy: "seafood", mackerel: "seafood", sardine: "seafood", haddock: "seafood",
  trout: "seafood", bass: "seafood", halibut: "seafood", fish: "seafood",
  "white fish": "seafood", "smoked salmon": "seafood",
  
  // Bakery
  bread: "bakery", tortilla: "bakery", bun: "bakery", roll: "bakery",
  bagel: "bakery", croissant: "bakery", muffin: "bakery", pastry: "bakery",
  pita: "bakery", naan: "bakery", flatbread: "bakery", ciabatta: "bakery",
  baguette: "bakery", sourdough: "bakery", brioche: "bakery",
  "pizza dough": "bakery", wrap: "bakery",
  
  // Pantry
  rice: "pantry", pasta: "pantry", flour: "pantry", sugar: "pantry",
  salt: "pantry", oil: "pantry", vinegar: "pantry", spices: "pantry",
  "tomato sauce": "pantry", "olive oil": "pantry", "vegetable oil": "pantry",
  spaghetti: "pantry", noodle: "pantry", penne: "pantry", linguine: "pantry",
  orzo: "pantry", couscous: "pantry", lasagne: "pantry", lasagna: "pantry",
  macaroni: "pantry", "egg noodles": "pantry", quinoa: "pantry", bulgur: "pantry",
  oat: "pantry", oats: "pantry", cereal: "pantry", granola: "pantry",
  "baked beans": "pantry", "kidney beans": "pantry", chickpea: "pantry",
  lentil: "pantry", stock: "pantry", broth: "pantry", bouillon: "pantry",
  "tomato paste": "pantry", "tomato puree": "pantry", "passata": "pantry",
  "canned tomato": "pantry", "chopped tomato": "pantry",
  honey: "pantry", maple: "pantry", syrup: "pantry", jam: "pantry",
  peanut: "pantry", almond: "pantry", walnut: "pantry", cashew: "pantry",
  "nut butter": "pantry", "peanut butter": "pantry",
  soy: "pantry", "soy sauce": "pantry", sauce: "pantry", ketchup: "pantry",
  mustard: "pantry", mayonnaise: "pantry", mayo: "pantry",
  curry: "pantry", "curry paste": "pantry", "curry powder": "pantry",
  paprika: "pantry", cumin: "pantry", coriander: "pantry", turmeric: "pantry",
  oregano: "pantry", thyme: "pantry", rosemary: "pantry", sage: "pantry",
  cayenne: "pantry", chili: "pantry", chilli: "pantry", "chilli flakes": "pantry",
  "black pepper": "pantry", cinnamon: "pantry",
  nutmeg: "pantry", vanilla: "pantry", "baking powder": "pantry",
  "baking soda": "pantry", yeast: "pantry", cocoa: "pantry", chocolate: "pantry",
};

// Keywords for fallback categorization
const CATEGORY_KEYWORDS: Record<string, string[]> = {
  produce: ["fresh", "salad", "leaf", "vegetable", "fruit", "herb"],
  dairy: ["milk", "cheese", "cream", "yogurt", "egg"],
  meat: ["chicken", "beef", "pork", "lamb", "steak", "mince", "sausage", "bacon", "ham"],
  seafood: ["fish", "salmon", "shrimp", "prawn", "tuna", "cod", "seafood"],
  bakery: ["bread", "roll", "bun", "dough", "pastry", "tortilla"],
  pantry: ["sauce", "paste", "oil", "stock", "rice", "pasta", "flour", "sugar", "spice", "dried", "canned", "tin"],
};

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildWholeWordRegex(word: string): RegExp {
  const plural = word.endsWith("y")
    ? `(?:${escapeRegExp(word)}|${escapeRegExp(word.slice(0, -1))}ies)`
    : `${escapeRegExp(word)}(?:e?s)?`;
  return new RegExp(`\\b${plural}\\b`);
}

const CATEGORY_ENTRIES_LONGEST_FIRST = Object.entries(CATEGORY_MAP)
  .sort(([a], [b]) => b.length - a.length)
  .map(([ingredient, category]) => ({
    ingredient,
    category,
    pattern: buildWholeWordRegex(ingredient),
  }));

const CATEGORY_KEYWORD_PATTERNS = Object.entries(CATEGORY_KEYWORDS).map(
  ([category, keywords]) => ({
    category,
    patterns: keywords.map(buildWholeWordRegex),
  }),
);

export function categorizeIngredient(name: string): string {
  const key = name.toLowerCase().trim().replace(/^["'\s]+/, ""); // Remove leading quotes and spaces
  
  // Exact match
  if (CATEGORY_MAP[key]) {
    return CATEGORY_MAP[key];
  }
  
  // Whole-word match, longest known ingredient first so "olive oil" beats
  // "oil" and "eggplant" is not read as "egg". Plain substring matching
  // used to file "graham crackers" under meat (ham) and "cornflour" under
  // produce (corn).
  for (const { category, pattern } of CATEGORY_ENTRIES_LONGEST_FIRST) {
    if (pattern.test(key)) {
      return category;
    }
  }

  // Reverse direction: the name is a whole word of a known ingredient
  // ("thigh" -> "chicken thigh"). Short names are skipped so that e.g. "on"
  // or "tin" cannot match half the map.
  if (key.length >= 4) {
    const keyPattern = buildWholeWordRegex(key);
    for (const { ingredient, category } of CATEGORY_ENTRIES_LONGEST_FIRST) {
      if (keyPattern.test(ingredient)) {
        return category;
      }
    }
  }

  // Keyword-based fallback
  for (const { category, patterns } of CATEGORY_KEYWORD_PATTERNS) {
    for (const pattern of patterns) {
      if (pattern.test(key)) {
        return category;
      }
    }
  }

  return "other";
}

function normalizeName(name: string): string {
  // Remove leading/trailing quotes, whitespace, and normalize internal spaces
  return name
    .replace(/^["'\s]+|["'\s]+$/g, "") // Strip leading/trailing quotes and spaces
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}

// Parse quantity and unit from ingredient name string like "2 x 300g chicken breasts"
// Returns { cleanName, quantity, unit } 
function parseQuantityFromName(rawName: string): { cleanName: string; quantity: number; unit: string } {
  let name = rawName.replace(/^["'\s]+|["'\s]+$/g, "").trim(); // Clean quotes
  let quantity = 1;
  let unit = "";

  // Pattern: "2 x 300g chicken breasts" -> qty=2, unit="300g", name="chicken breasts"
  const multiplierPattern = /^(\d+)\s*x\s*(\d+[a-z]*)\s+(.+)$/i;
  const multiplierMatch = name.match(multiplierPattern);
  if (multiplierMatch) {
    quantity = parseInt(multiplierMatch[1], 10);
    unit = multiplierMatch[2];
    name = multiplierMatch[3];
    return { cleanName: name, quantity, unit };
  }

  // Pattern: "300g chicken" -> qty=1, unit="300g", name="chicken"
  const unitFirstPattern = /^(\d+[a-z]+)\s+(.+)$/i;
  const unitFirstMatch = name.match(unitFirstPattern);
  if (unitFirstMatch) {
    unit = unitFirstMatch[1];
    name = unitFirstMatch[2];
    return { cleanName: name, quantity, unit };
  }

  // Pattern: "1/2 cup flour", "1.5 cups flour", or "1 tbsp oil"
  // Must run BEFORE `numberFirstPattern` so integer quantities with units
  // (e.g. "1 tbsp oil", "2 cups flour") capture the unit instead of treating
  // the unit as part of the ingredient name.
  const fractionUnitPattern =
    /^(\d+(?:[./]\d+)?)\s+(cup|cups|tbsp|tsp|oz|ml|l|g|kg|lb|lbs|tablespoon|tablespoons|teaspoon|teaspoons)\s+(.+)$/i;
  const fractionMatch = name.match(fractionUnitPattern);
  if (fractionMatch) {
    const qtyStr = fractionMatch[1];
    let parsedQty = NaN;
    if (qtyStr.includes("/")) {
      const [num, denom] = qtyStr.split("/").map(Number);
      if (denom !== 0) {
        parsedQty = num / denom;
      }
    } else {
      parsedQty = parseFloat(qtyStr);
    }
    if (Number.isFinite(parsedQty) && parsedQty > 0) {
      quantity = parsedQty;
      unit = fractionMatch[2].toLowerCase();
      name = fractionMatch[3];
      return { cleanName: name, quantity, unit };
    }
  }

  // Pattern: "2 eggs" or "3 bananas" -> qty=2/3, unit="", name="eggs"/"bananas"
  const numberFirstPattern = /^(\d+)\s+(.+)$/;
  const numberFirstMatch = name.match(numberFirstPattern);
  if (numberFirstMatch) {
    quantity = parseInt(numberFirstMatch[1], 10);
    name = numberFirstMatch[2];
    return { cleanName: name, quantity, unit };
  }

  return { cleanName: name, quantity, unit };
}

// Accepts several shapes:
// - string (JSON stringified array)
// - Ingredient[]
// - Array<{ name: string; quantity?: number; amount?: number; unit?: string }>
// - null/undefined (returns empty array)
export function parseIngredientsField(raw: unknown): Ingredient[] {
  // Handle null/undefined gracefully
  if (raw === null || raw === undefined) {
    return [];
  }

  let value: unknown = raw;
  if (typeof raw === "string") {
    // Handle empty strings
    if (raw.trim() === "") {
      return [];
    }
    try {
      value = JSON.parse(raw);
    } catch (_e) {
      // If it's not valid JSON, it's likely plain text ingredients (e.g., "2 eggs, butter, salt")
      // Skip these meals rather than throwing an error
      console.warn('Skipping plain text ingredients:', raw.substring(0, 50));
      return [];
    }
  }

  if (!Array.isArray(value)) {
    throw new IngredientFormatError("ingredients field is not an array");
  }

  const parsed: Ingredient[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") {
      // Skip invalid items instead of throwing
      console.warn('Skipping invalid ingredient item:', item);
      continue;
    }
    const obj = item as Record<string, unknown>;
    const rawName = typeof obj.name === "string" ? obj.name : "";
    const quantityRaw = (obj.quantity ?? obj.amount) as unknown;
    const unitRaw = typeof obj.unit === "string" ? obj.unit : "";

    if (!rawName.trim()) {
      // skip blank names rather than throwing
      continue;
    }

    // Try to extract quantity/unit from name if not already provided
    const { cleanName, quantity: parsedQty, unit: parsedUnit } = parseQuantityFromName(rawName);
    
    // Use provided values if available, otherwise use parsed values
    let quantity = 1;
    if (typeof quantityRaw === "number" && Number.isFinite(quantityRaw) && quantityRaw > 0) {
      quantity = quantityRaw;
    } else if (typeof quantityRaw === "string" && quantityRaw.trim()) {
      const n = Number(quantityRaw);
      if (Number.isFinite(n) && n > 0) quantity = n;
    } else {
      quantity = parsedQty; // Use parsed quantity from name
    }

    const unit = unitRaw || parsedUnit; // Use provided unit or parsed unit
    const name = cleanName.replace(/^["'\s]+|["'\s]+$/g, ""); // Final cleanup of name

    parsed.push({ name, quantity, unit });
  }

  return parsed;
}

const UNIT_ALIASES: Record<string, string> = {
  cups: "cup",
  tablespoons: "tbsp",
  tablespoon: "tbsp",
  teaspoons: "tsp",
  teaspoon: "tsp",
  grams: "g",
  gram: "g",
  kilograms: "kg",
  kilogram: "kg",
  milliliters: "ml",
  millilitres: "ml",
  milliliter: "ml",
  millilitre: "ml",
  liters: "l",
  litres: "l",
  liter: "l",
  litre: "l",
  lbs: "lb",
  pound: "lb",
  pounds: "lb",
  ounces: "oz",
  ounce: "oz",
};

/**
 * Normalize unit aliases (e.g. "cups" -> "cup", "grams" -> "g") to canonical lowercase units.
 */
export function normalizeUnit(unit: string): string {
  const cleaned = unit.trim().toLowerCase();
  return UNIT_ALIASES[cleaned] ?? cleaned;
}

function roundQuantity(value: number): number {
  return Math.round(value * 1000) / 1000;
}

type MergeBucket =
  | { kind: "weight_metric"; name: string; category: string; baseTotal: number }
  | { kind: "volume_metric"; name: string; category: string; baseTotal: number }
  | { kind: "exact"; name: string; unit: string; category: string; baseTotal: number };

export function aggregateIngredients(ingredients: Ingredient[]): ShoppingListItem[] {
  const map = new Map<string, MergeBucket>();

  for (const ing of ingredients) {
    const name = normalizeName(ing.name);
    const unit = normalizeUnit(ing.unit || "");
    const qty = typeof ing.quantity === "number" && Number.isFinite(ing.quantity) ? ing.quantity : 1;

    let key: string;
    let kind: MergeBucket["kind"];
    let baseQty: number;

    if (unit === "g" || unit === "kg") {
      key = `${name}|__weight_metric__`;
      kind = "weight_metric";
      baseQty = convertWeight(qty, unit, "g");
    } else if (unit === "ml" || unit === "l") {
      key = `${name}|__volume_metric__`;
      kind = "volume_metric";
      baseQty = unit === "ml" ? convertVolume(qty, "ml", "ml") : qty * 1000;
    } else {
      key = `${name}|${unit}`;
      kind = "exact";
      baseQty = qty;
    }

    const existing = map.get(key);
    if (!existing) {
      const category = categorizeIngredient(name);
      if (kind === "exact") {
        map.set(key, { kind: "exact", name, unit, category, baseTotal: baseQty });
      } else {
        map.set(key, { kind, name, category, baseTotal: baseQty });
      }
    } else {
      existing.baseTotal += baseQty;
    }
  }

  const result: ShoppingListItem[] = [];
  for (const bucket of map.values()) {
    if (bucket.kind === "weight_metric") {
      if (bucket.baseTotal >= 1000) {
        result.push({
          name: bucket.name,
          quantity: roundQuantity(convertWeight(bucket.baseTotal, "g", "kg")),
          unit: "kg",
          category: bucket.category,
        });
      } else {
        result.push({
          name: bucket.name,
          quantity: roundQuantity(bucket.baseTotal),
          unit: "g",
          category: bucket.category,
        });
      }
    } else if (bucket.kind === "volume_metric") {
      if (bucket.baseTotal >= 1000) {
        result.push({
          name: bucket.name,
          quantity: roundQuantity(bucket.baseTotal / 1000),
          unit: "l",
          category: bucket.category,
        });
      } else {
        result.push({
          name: bucket.name,
          quantity: roundQuantity(bucket.baseTotal),
          unit: "ml",
          category: bucket.category,
        });
      }
    } else {
      result.push({
        name: bucket.name,
        quantity: roundQuantity(bucket.baseTotal),
        unit: bucket.unit,
        category: bucket.category,
      });
    }
  }

  // sort by category then name
  return result.sort((a, b) => {
    if (a.category === b.category) return a.name.localeCompare(b.name);
    return a.category.localeCompare(b.category);
  });
}

export function aggregateFromMeals(meals: Array<{ id: number | string; name?: string; ingredients: unknown }>): ShoppingListItem[] {
  const all: Ingredient[] = [];
  for (const meal of meals) {
    const ings = parseIngredientsField(meal.ingredients);
    all.push(...ings);
  }
  return aggregateIngredients(all);
}

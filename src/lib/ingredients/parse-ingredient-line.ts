import type { Ingredient } from '@/types/meal';

/**
 * Units supported by `MealIngredientsSection` (`src/components/meals/form/MealIngredientsSection.tsx`).
 */
export const SUPPORTED_INGREDIENT_UNITS = [
  'g',
  'kg',
  'oz',
  'lb',
  'ml',
  'l',
  'cup',
  'tsp',
  'tbsp',
  'pinch',
  'clove',
  'tin',
  'pack',
  'bunch',
  '',
] as const;

export type SupportedIngredientUnit = (typeof SUPPORTED_INGREDIENT_UNITS)[number];

const UNICODE_FRACTIONS: Record<string, number> = {
  '½': 0.5,
  '⅓': 1 / 3,
  '⅔': 2 / 3,
  '¼': 0.25,
  '¾': 0.75,
  '⅕': 0.2,
  '⅖': 0.4,
  '⅗': 0.6,
  '⅘': 0.8,
  '⅙': 1 / 6,
  '⅚': 5 / 6,
  '⅛': 0.125,
  '⅜': 0.375,
  '⅝': 0.625,
  '⅞': 0.875,
};

const UNICODE_FRACTION_CHARS = Object.keys(UNICODE_FRACTIONS).join('');

const UNIT_ALIASES: Record<string, Exclude<SupportedIngredientUnit, ''>> = {
  g: 'g',
  gram: 'g',
  grams: 'g',
  gr: 'g',
  kg: 'kg',
  kgs: 'kg',
  kilogram: 'kg',
  kilograms: 'kg',
  kilo: 'kg',
  kilos: 'kg',
  oz: 'oz',
  ozs: 'oz',
  ounce: 'oz',
  ounces: 'oz',
  lb: 'lb',
  lbs: 'lb',
  pound: 'lb',
  pounds: 'lb',
  ml: 'ml',
  mls: 'ml',
  milliliter: 'ml',
  milliliters: 'ml',
  millilitre: 'ml',
  millilitres: 'ml',
  l: 'l',
  liter: 'l',
  liters: 'l',
  litre: 'l',
  litres: 'l',
  cup: 'cup',
  cups: 'cup',
  c: 'cup',
  tsp: 'tsp',
  tsps: 'tsp',
  teaspoon: 'tsp',
  teaspoons: 'tsp',
  t: 'tsp',
  tbsp: 'tbsp',
  tbsps: 'tbsp',
  tbs: 'tbsp',
  tbl: 'tbsp',
  tb: 'tbsp',
  tablespoon: 'tbsp',
  tablespoons: 'tbsp',
  pinch: 'pinch',
  pinches: 'pinch',
  clove: 'clove',
  cloves: 'clove',
  tin: 'tin',
  tins: 'tin',
  can: 'tin',
  cans: 'tin',
  pack: 'pack',
  packs: 'pack',
  package: 'pack',
  packages: 'pack',
  packet: 'pack',
  packets: 'pack',
  pkg: 'pack',
  bunch: 'bunch',
  bunches: 'bunch',
};

const MIXED_ASCII_RE = /^(\d+)\s*[-\s]\s*(\d+)\s*\/\s*(\d+)/;
const MIXED_UNICODE_RE = new RegExp(`^(\\d+)\\s*([${UNICODE_FRACTION_CHARS}])`);
const ASCII_FRACTION_RE = /^(\d+)\s*\/\s*(\d+)/;
const UNICODE_FRACTION_RE = new RegExp(`^([${UNICODE_FRACTION_CHARS}])`);
const NUMBER_RE = /^(\d+(?:\.\d+)?)/;
const RANGE_TAIL_RE = new RegExp(
  `^\\s*(?:[-–—]|to\\b)\\s*(?:\\d+(?:\\.\\d+)?(?:\\s+\\d+\\/\\d+)?|\\d+\\/\\d+|[${UNICODE_FRACTION_CHARS}])`,
  'i',
);

function roundQuantity(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function parseLeadingQuantity(
  text: string,
): { quantity: number; rest: string } | null {
  let working = text.replace(/^(?:about|approx\.?|roughly|~)\s*/i, '').trimStart();

  let quantity: number | null = null;
  let consumed = 0;

  const mixedAscii = working.match(MIXED_ASCII_RE);
  if (mixedAscii) {
    const whole = Number(mixedAscii[1]);
    const num = Number(mixedAscii[2]);
    const denom = Number(mixedAscii[3]);
    if (denom > 0) {
      quantity = whole + num / denom;
      consumed = mixedAscii[0].length;
    }
  }

  if (quantity === null) {
    const mixedUnicode = working.match(MIXED_UNICODE_RE);
    if (mixedUnicode) {
      const whole = Number(mixedUnicode[1]);
      const frac = UNICODE_FRACTIONS[mixedUnicode[2]];
      if (frac !== undefined) {
        quantity = whole + frac;
        consumed = mixedUnicode[0].length;
      }
    }
  }

  if (quantity === null) {
    const asciiFrac = working.match(ASCII_FRACTION_RE);
    if (asciiFrac) {
      const num = Number(asciiFrac[1]);
      const denom = Number(asciiFrac[2]);
      if (denom > 0) {
        quantity = num / denom;
        consumed = asciiFrac[0].length;
      }
    }
  }

  if (quantity === null) {
    const unicodeFrac = working.match(UNICODE_FRACTION_RE);
    if (unicodeFrac) {
      const frac = UNICODE_FRACTIONS[unicodeFrac[1]];
      if (frac !== undefined) {
        quantity = frac;
        consumed = unicodeFrac[0].length;
      }
    }
  }

  if (quantity === null) {
    const numMatch = working.match(NUMBER_RE);
    if (numMatch) {
      quantity = Number(numMatch[1]);
      consumed = numMatch[0].length;
    }
  }

  if (quantity === null || !Number.isFinite(quantity) || quantity <= 0) {
    return null;
  }

  working = working.slice(consumed);
  // Consume optional range upper bound (e.g., "2-3 cups" -> quantity 2, rest "cups").
  const rangeTail = working.match(RANGE_TAIL_RE);
  if (rangeTail) {
    working = working.slice(rangeTail[0].length);
  }

  return {
    quantity: roundQuantity(quantity),
    rest: working.trimStart(),
  };
}

function mapUnitToken(token: string): SupportedIngredientUnit | null {
  if (token === 'T') return 'tbsp';
  return UNIT_ALIASES[token.toLowerCase()] ?? null;
}

/**
 * Parse a raw scraped ingredient string (e.g., `"1 1/2 tbsp olive oil"`,
 * `"300g chicken breast"`, `"salt and pepper to taste"`) into a structured
 * `Ingredient` with units mapped to `MealIngredientsSection` values.
 */
export function parseIngredientLine(raw: string): Ingredient {
  const cleaned = raw.replace(/^[-*•]\s*/, '').trim();
  if (!cleaned) {
    return { name: '', unit: '' };
  }

  const parsedQty = parseLeadingQuantity(cleaned);
  if (!parsedQty) {
    return { name: cleaned, unit: '' };
  }

  const { quantity, rest } = parsedQty;
  if (!rest) {
    return { name: cleaned, unit: '' };
  }

  let unit: SupportedIngredientUnit = '';
  let namePart = rest;

  const unitMatch = rest.match(/^([a-zA-Z]+)\.?(?=\s|$|,|;|\))/);
  if (unitMatch) {
    const mapped = mapUnitToken(unitMatch[1]);
    if (mapped) {
      unit = mapped;
      namePart = rest
        .slice(unitMatch[0].length)
        .replace(/^[\s,;]+/, '')
        .replace(/^of\s+/i, '')
        .trim();
    }
  }

  if (!namePart) {
    return { name: cleaned, unit: '' };
  }

  return {
    name: namePart,
    quantity,
    unit,
  };
}

/**
 * Parse a duration string (ISO 8601 like `"PT45M"`, `"PT1H30M"`, or human-readable
 * like `"1 hr 30 min"`, `"30 min"`, `"1.5 hours"`) into whole minutes.
 */
export function parseDurationMinutes(raw?: string): number | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;

  const isoMatch = trimmed.match(
    /^P(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/i,
  );
  if (isoMatch && (isoMatch[1] || isoMatch[2] || isoMatch[3] || isoMatch[4])) {
    const days = isoMatch[1] ? Number(isoMatch[1]) : 0;
    const hours = isoMatch[2] ? Number(isoMatch[2]) : 0;
    const minutes = isoMatch[3] ? Number(isoMatch[3]) : 0;
    const seconds = isoMatch[4] ? Number(isoMatch[4]) : 0;
    const total = Math.round(days * 1440 + hours * 60 + minutes + seconds / 60);
    return Number.isFinite(total) && total >= 0 ? total : undefined;
  }

  const daysMatch = trimmed.match(/(\d+(?:\.\d+)?)\s*(?:days?|d)(?![a-z])/i);
  const hoursMatch = trimmed.match(/(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|hr|h)(?![a-z])/i);
  const minutesMatch = trimmed.match(/(\d+(?:\.\d+)?)\s*(?:minutes?|mins?|min|m)(?![a-z])/i);
  const secondsMatch = trimmed.match(/(\d+(?:\.\d+)?)\s*(?:seconds?|secs?|sec|s)(?![a-z])/i);

  if (daysMatch || hoursMatch || minutesMatch || secondsMatch) {
    const days = daysMatch ? Number(daysMatch[1]) : 0;
    const hours = hoursMatch ? Number(hoursMatch[1]) : 0;
    const minutes = minutesMatch ? Number(minutesMatch[1]) : 0;
    const seconds = secondsMatch ? Number(secondsMatch[1]) : 0;
    const total = Math.round(days * 1440 + hours * 60 + minutes + seconds / 60);
    return Number.isFinite(total) && total >= 0 ? total : undefined;
  }

  if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
    const numeric = Math.round(Number(trimmed));
    return Number.isFinite(numeric) && numeric >= 0 ? numeric : undefined;
  }

  return undefined;
}

/**
 * Parse a servings / recipeYield string (e.g., `"4 servings"`, `"4-6"`, `"6"`)
 * into a positive whole-number count.
 */
export function parseServingsCount(raw?: string): number | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || /^\s*-\s*\d/.test(trimmed)) return undefined;

  const match = trimmed.match(/(\d+(?:\.\d+)?)/);
  if (!match) return undefined;

  const count = Math.round(Number(match[1]));
  return Number.isFinite(count) && count > 0 ? count : undefined;
}

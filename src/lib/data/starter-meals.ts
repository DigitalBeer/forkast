import {
  DIETARY_TYPES,
  normalizeDietaryPreferences,
  type DietaryType,
} from '@/lib/data/dietary-options';
import type { Ingredient, PlannableMealType } from '@/types/meal';

export interface StarterMeal {
  id: string;
  name: string;
  meal_type: PlannableMealType;
  description: string;
  tags: DietaryType[];
  ingredients: Ingredient[];
  instructions: string;
}

/**
 * Curated catalog of 24 family-friendly starter meals (6 Breakfast, 6 Lunch,
 * 12 Dinner) used during onboarding so new accounts start with a ready-to-plan
 * recipe box.
 */
export const STARTER_MEALS: readonly StarterMeal[] = [
  // -------------------------------------------------------------------------
  // Breakfast (6)
  // -------------------------------------------------------------------------
  {
    id: 'starter-berry-overnight-oats',
    name: 'Berry Chia Overnight Oats',
    meal_type: 'Breakfast',
    description: 'Creamy make-ahead oats layered with chia seeds and sweet mixed berries.',
    tags: ['vegetarian', 'vegan', 'dairy-free', 'nut-free', 'halal', 'kosher'],
    ingredients: [
      { name: 'Rolled oats', quantity: 80, unit: 'g' },
      { name: 'Oat milk', quantity: 180, unit: 'ml' },
      { name: 'Chia seeds', quantity: 1, unit: 'tbsp' },
      { name: 'Mixed berries', quantity: 80, unit: 'g' },
      { name: 'Maple syrup', quantity: 1, unit: 'tbsp' },
    ],
    instructions:
      '1. Stir oats, oat milk, chia seeds, and maple syrup together in a jar.\n2. Fold in half the mixed berries, cover, and refrigerate overnight.\n3. Top with the remaining berries before serving.',
  },
  {
    id: 'starter-avocado-egg-toast',
    name: 'Smashed Avocado & Poached Egg Toast',
    meal_type: 'Breakfast',
    description: 'Crisp wholegrain sourdough topped with lemony avocado and soft poached eggs.',
    tags: ['vegetarian', 'dairy-free', 'nut-free', 'halal', 'kosher'],
    ingredients: [
      { name: 'Wholegrain sourdough bread', quantity: 2, unit: 'slices' },
      { name: 'Avocado', quantity: 1, unit: 'whole' },
      { name: 'Eggs', quantity: 2, unit: 'whole' },
      { name: 'Cherry tomatoes', quantity: 60, unit: 'g' },
      { name: 'Lemon juice', quantity: 1, unit: 'tsp' },
      { name: 'Red pepper flakes', unit: 'pinch' },
    ],
    instructions:
      '1. Toast the sourdough slices until golden.\n2. Mash the avocado with lemon juice and a pinch of salt, then spread over the toast.\n3. Poach the eggs for 3 minutes, place on top, and finish with halved cherry tomatoes and pepper flakes.',
  },
  {
    id: 'starter-spinach-feta-frittata',
    name: 'Spinach & Feta Frittata',
    meal_type: 'Breakfast',
    description: 'Fluffy baked egg frittata packed with baby spinach, tomatoes, and tangy feta.',
    tags: ['vegetarian', 'gluten-free', 'nut-free', 'low-carb', 'keto', 'halal', 'kosher'],
    ingredients: [
      { name: 'Eggs', quantity: 6, unit: 'whole' },
      { name: 'Baby spinach', quantity: 100, unit: 'g' },
      { name: 'Feta cheese', quantity: 60, unit: 'g' },
      { name: 'Cherry tomatoes', quantity: 100, unit: 'g' },
      { name: 'Olive oil', quantity: 1, unit: 'tbsp' },
      { name: 'Black pepper', unit: 'pinch' },
    ],
    instructions:
      '1. Heat olive oil in an oven-safe skillet and wilt the spinach for 2 minutes.\n2. Whisk eggs with black pepper, pour into the skillet, and scatter over tomatoes and crumbled feta.\n3. Bake at 190°C (375°F) for 12–15 minutes until set in the center.',
  },
  {
    id: 'starter-mango-chia-smoothie-bowl',
    name: 'Tropical Mango & Chia Smoothie Bowl',
    meal_type: 'Breakfast',
    description: 'Thick blended mango and spinach bowl finished with crunchy seeds.',
    tags: ['vegetarian', 'vegan', 'gluten-free', 'dairy-free', 'paleo', 'halal', 'kosher'],
    ingredients: [
      { name: 'Frozen mango chunks', quantity: 150, unit: 'g' },
      { name: 'Banana', quantity: 1, unit: 'whole' },
      { name: 'Coconut milk', quantity: 120, unit: 'ml' },
      { name: 'Baby spinach', quantity: 40, unit: 'g' },
      { name: 'Chia seeds', quantity: 1, unit: 'tbsp' },
      { name: 'Pumpkin seeds', quantity: 15, unit: 'g' },
    ],
    instructions:
      '1. Blend frozen mango, banana, coconut milk, and spinach until thick and smooth.\n2. Pour into a chilled bowl.\n3. Top with chia seeds and pumpkin seeds.',
  },
  {
    id: 'starter-banana-oat-pancakes',
    name: 'Fluffy Banana Oat Pancakes',
    meal_type: 'Breakfast',
    description: 'Naturally sweet blender pancakes made with ripe bananas and rolled oats.',
    tags: ['vegetarian', 'nut-free', 'halal', 'kosher'],
    ingredients: [
      { name: 'Bananas', quantity: 2, unit: 'whole' },
      { name: 'Rolled oats', quantity: 120, unit: 'g' },
      { name: 'Eggs', quantity: 2, unit: 'whole' },
      { name: 'Milk', quantity: 120, unit: 'ml' },
      { name: 'Baking powder', quantity: 1, unit: 'tsp' },
      { name: 'Cinnamon', quantity: 0.5, unit: 'tsp' },
      { name: 'Butter', quantity: 1, unit: 'tbsp' },
    ],
    instructions:
      '1. Blend bananas, oats, eggs, milk, baking powder, and cinnamon until smooth.\n2. Melt butter in a nonstick skillet over medium heat.\n3. Cook small ladles of batter for 2 minutes per side until golden.',
  },
  {
    id: 'starter-herb-mushroom-scramble',
    name: 'Herb & Mushroom Egg Scramble',
    meal_type: 'Breakfast',
    description: 'Savory scrambled eggs sautéed with cremini mushrooms, peppers, and parsley.',
    tags: [
      'vegetarian',
      'gluten-free',
      'dairy-free',
      'nut-free',
      'low-carb',
      'keto',
      'paleo',
      'halal',
      'kosher',
    ],
    ingredients: [
      { name: 'Eggs', quantity: 4, unit: 'whole' },
      { name: 'Cremini mushrooms', quantity: 100, unit: 'g' },
      { name: 'Bell pepper', quantity: 1, unit: 'whole' },
      { name: 'Green onions', quantity: 2, unit: 'stalks' },
      { name: 'Olive oil', quantity: 1, unit: 'tbsp' },
      { name: 'Fresh parsley', quantity: 1, unit: 'tbsp' },
    ],
    instructions:
      '1. Sauté sliced mushrooms and diced bell pepper in olive oil for 4 minutes.\n2. Pour in whisked eggs and gently fold over low heat until softly set.\n3. Finish with sliced green onions and fresh parsley.',
  },

  // -------------------------------------------------------------------------
  // Lunch (6)
  // -------------------------------------------------------------------------
  {
    id: 'starter-mediterranean-chickpea-salad',
    name: 'Mediterranean Chickpea & Cucumber Salad',
    meal_type: 'Lunch',
    description: 'Bright no-cook salad with chickpeas, crisp cucumber, olives, and lemon dressing.',
    tags: ['vegetarian', 'vegan', 'gluten-free', 'dairy-free', 'nut-free', 'halal', 'kosher'],
    ingredients: [
      { name: 'Chickpeas', quantity: 400, unit: 'g' },
      { name: 'Cucumber', quantity: 1, unit: 'whole' },
      { name: 'Cherry tomatoes', quantity: 150, unit: 'g' },
      { name: 'Red onion', quantity: 0.5, unit: 'whole' },
      { name: 'Kalamata olives', quantity: 50, unit: 'g' },
      { name: 'Olive oil', quantity: 2, unit: 'tbsp' },
      { name: 'Lemon juice', quantity: 2, unit: 'tbsp' },
      { name: 'Dried oregano', quantity: 1, unit: 'tsp' },
    ],
    instructions:
      '1. Rinse and drain chickpeas, then combine with diced cucumber, halved tomatoes, sliced red onion, and olives.\n2. Whisk olive oil, lemon juice, and oregano together.\n3. Toss everything well and chill or serve immediately.',
  },
  {
    id: 'starter-grilled-chicken-caesar-wrap',
    name: 'Grilled Chicken & Romaine Wrap',
    meal_type: 'Lunch',
    description: 'Tender sliced chicken breast tossed with crisp romaine and yogurt-parmesan dressing.',
    tags: ['nut-free'],
    ingredients: [
      { name: 'Chicken breast', quantity: 250, unit: 'g' },
      { name: 'Whole wheat tortillas', quantity: 2, unit: 'whole' },
      { name: 'Romaine lettuce', quantity: 100, unit: 'g' },
      { name: 'Parmesan cheese', quantity: 30, unit: 'g' },
      { name: 'Greek yogurt', quantity: 3, unit: 'tbsp' },
      { name: 'Lemon juice', quantity: 1, unit: 'tbsp' },
      { name: 'Garlic', quantity: 1, unit: 'clove' },
    ],
    instructions:
      '1. Pan-sear or grill seasoned chicken breast for 5–6 minutes per side, then slice.\n2. Mix Greek yogurt, grated parmesan, lemon juice, and minced garlic.\n3. Toss romaine with the dressing, pile onto tortillas with chicken, and roll tightly.',
  },
  {
    id: 'starter-red-lentil-soup',
    name: 'Spiced Red Lentil & Carrot Soup',
    meal_type: 'Lunch',
    description: 'Velvety, warming red lentil soup simmered with sweet carrots, cumin, and lemon.',
    tags: ['vegetarian', 'vegan', 'gluten-free', 'dairy-free', 'nut-free', 'halal', 'kosher'],
    ingredients: [
      { name: 'Red lentils', quantity: 200, unit: 'g' },
      { name: 'Carrots', quantity: 2, unit: 'whole' },
      { name: 'Yellow onion', quantity: 1, unit: 'whole' },
      { name: 'Garlic', quantity: 2, unit: 'cloves' },
      { name: 'Vegetable broth', quantity: 900, unit: 'ml' },
      { name: 'Ground cumin', quantity: 1, unit: 'tsp' },
      { name: 'Olive oil', quantity: 1, unit: 'tbsp' },
      { name: 'Lemon juice', quantity: 1, unit: 'tbsp' },
    ],
    instructions:
      '1. Sauté diced onion, carrots, garlic, and cumin in olive oil for 5 minutes.\n2. Add rinsed red lentils and vegetable broth, then simmer for 20 minutes until tender.\n3. Stir in lemon juice and blend partially for a creamy texture.',
  },
  {
    id: 'starter-quinoa-black-bean-bowl',
    name: 'Southwest Quinoa & Black Bean Bowl',
    meal_type: 'Lunch',
    description: 'Colorful protein-rich grain bowl with black beans, corn, peppers, and avocado.',
    tags: ['vegetarian', 'vegan', 'gluten-free', 'dairy-free', 'nut-free', 'halal', 'kosher'],
    ingredients: [
      { name: 'Quinoa', quantity: 150, unit: 'g' },
      { name: 'Black beans', quantity: 400, unit: 'g' },
      { name: 'Sweet corn', quantity: 120, unit: 'g' },
      { name: 'Avocado', quantity: 1, unit: 'whole' },
      { name: 'Red bell pepper', quantity: 1, unit: 'whole' },
      { name: 'Lime juice', quantity: 2, unit: 'tbsp' },
      { name: 'Fresh cilantro', quantity: 2, unit: 'tbsp' },
      { name: 'Olive oil', quantity: 1, unit: 'tbsp' },
    ],
    instructions:
      '1. Cook quinoa according to package directions and fluff with a fork.\n2. Arrange quinoa in bowls with rinsed black beans, corn, diced bell pepper, and sliced avocado.\n3. Drizzle with olive oil and lime juice, then scatter cilantro on top.',
  },
  {
    id: 'starter-tuna-avocado-salad',
    name: 'Lemon Herb Tuna & Avocado Salad',
    meal_type: 'Lunch',
    description: 'Mayo-free tuna salad folded with creamy avocado, crisp celery, and Dijon.',
    tags: ['gluten-free', 'dairy-free', 'nut-free', 'low-carb', 'keto', 'paleo', 'halal', 'kosher'],
    ingredients: [
      { name: 'Tuna', quantity: 280, unit: 'g' },
      { name: 'Avocado', quantity: 1, unit: 'whole' },
      { name: 'Celery', quantity: 2, unit: 'stalks' },
      { name: 'Red onion', quantity: 0.25, unit: 'whole' },
      { name: 'Mixed salad greens', quantity: 120, unit: 'g' },
      { name: 'Olive oil', quantity: 1, unit: 'tbsp' },
      { name: 'Lemon juice', quantity: 2, unit: 'tbsp' },
      { name: 'Dijon mustard', quantity: 1, unit: 'tsp' },
    ],
    instructions:
      '1. Mash avocado with lemon juice, olive oil, and Dijon mustard.\n2. Fold in drained tuna, finely chopped celery, and minced red onion.\n3. Serve over a bed of mixed salad greens.',
  },
  {
    id: 'starter-tomato-soup-cheddar-melt',
    name: 'Roasted Tomato Soup & Cheddar Melt',
    meal_type: 'Lunch',
    description: 'Sweet roasted vine tomato soup paired with a golden sourdough cheddar toastie.',
    tags: ['vegetarian', 'nut-free', 'halal', 'kosher'],
    ingredients: [
      { name: 'Vine tomatoes', quantity: 600, unit: 'g' },
      { name: 'Garlic', quantity: 3, unit: 'cloves' },
      { name: 'Vegetable broth', quantity: 400, unit: 'ml' },
      { name: 'Sourdough bread', quantity: 4, unit: 'slices' },
      { name: 'Cheddar cheese', quantity: 100, unit: 'g' },
      { name: 'Olive oil', quantity: 2, unit: 'tbsp' },
      { name: 'Fresh basil', quantity: 15, unit: 'g' },
    ],
    instructions:
      '1. Roast halved tomatoes and garlic drizzled with olive oil at 200°C (400°F) for 25 minutes.\n2. Blend roasted tomatoes with hot vegetable broth and basil until silky.\n3. Pan-toast sourdough sandwiches filled with cheddar until crisp and melted, then serve alongside the soup.',
  },

  // -------------------------------------------------------------------------
  // Dinner (12)
  // -------------------------------------------------------------------------
  {
    id: 'starter-spaghetti-bolognese',
    name: 'Classic Beef Spaghetti Bolognese',
    meal_type: 'Dinner',
    description: 'Rich slow-simmered beef and tomato ragù tossed with al dente spaghetti.',
    tags: ['dairy-free', 'nut-free'],
    ingredients: [
      { name: 'Ground beef', quantity: 450, unit: 'g' },
      { name: 'Spaghetti', quantity: 350, unit: 'g' },
      { name: 'Crushed tomatoes', quantity: 400, unit: 'g' },
      { name: 'Yellow onion', quantity: 1, unit: 'whole' },
      { name: 'Carrots', quantity: 1, unit: 'whole' },
      { name: 'Garlic', quantity: 3, unit: 'cloves' },
      { name: 'Olive oil', quantity: 1, unit: 'tbsp' },
      { name: 'Dried oregano', quantity: 1, unit: 'tsp' },
    ],
    instructions:
      '1. Sauté finely chopped onion, carrot, and garlic in olive oil until softened.\n2. Brown ground beef, then stir in crushed tomatoes and oregano and simmer for 20 minutes.\n3. Toss with cooked spaghetti and serve hot.',
  },
  {
    id: 'starter-lemon-garlic-salmon',
    name: 'Sheet-Pan Lemon Garlic Salmon & Asparagus',
    meal_type: 'Dinner',
    description: 'Flaky roasted salmon fillets with tender asparagus spears and blistered tomatoes.',
    tags: ['gluten-free', 'dairy-free', 'nut-free', 'low-carb', 'keto', 'paleo', 'halal', 'kosher'],
    ingredients: [
      { name: 'Salmon fillets', quantity: 500, unit: 'g' },
      { name: 'Asparagus', quantity: 300, unit: 'g' },
      { name: 'Cherry tomatoes', quantity: 150, unit: 'g' },
      { name: 'Garlic', quantity: 3, unit: 'cloves' },
      { name: 'Lemon', quantity: 1, unit: 'whole' },
      { name: 'Olive oil', quantity: 2, unit: 'tbsp' },
      { name: 'Fresh dill', quantity: 10, unit: 'g' },
    ],
    instructions:
      '1. Arrange salmon fillets, trimmed asparagus, and cherry tomatoes on a lined baking sheet.\n2. Brush with olive oil and minced garlic, then top salmon with lemon slices.\n3. Roast at 200°C (400°F) for 14 minutes and garnish with fresh dill.',
  },
  {
    id: 'starter-crispy-tofu-broccoli-stir-fry',
    name: 'Crispy Tofu & Broccoli Stir-Fry',
    meal_type: 'Dinner',
    description: 'Golden pan-seared tofu and crisp veggies glazed in ginger-tamari sauce over rice.',
    tags: ['vegetarian', 'vegan', 'gluten-free', 'dairy-free', 'nut-free', 'halal', 'kosher'],
    ingredients: [
      { name: 'Firm tofu', quantity: 350, unit: 'g' },
      { name: 'Broccoli florets', quantity: 300, unit: 'g' },
      { name: 'Carrots', quantity: 2, unit: 'whole' },
      { name: 'Snap peas', quantity: 120, unit: 'g' },
      { name: 'Tamari sauce', quantity: 3, unit: 'tbsp' },
      { name: 'Sesame oil', quantity: 1, unit: 'tbsp' },
      { name: 'Garlic', quantity: 2, unit: 'cloves' },
      { name: 'Fresh ginger', quantity: 1, unit: 'tbsp' },
      { name: 'Jasmine rice', quantity: 250, unit: 'g' },
    ],
    instructions:
      '1. Cook jasmine rice and pan-sear cubed tofu in sesame oil until golden.\n2. Stir-fry broccoli, sliced carrots, and snap peas with garlic and ginger for 4 minutes.\n3. Return tofu to the pan, toss with tamari sauce, and serve over rice.',
  },
  {
    id: 'starter-chicken-fajita-skillet',
    name: 'Sizzling Chicken & Bell Pepper Fajitas',
    meal_type: 'Dinner',
    description: 'Smoky spiced chicken strips and sweet peppers served with warm corn tortillas.',
    tags: ['gluten-free', 'dairy-free', 'nut-free'],
    ingredients: [
      { name: 'Chicken breast', quantity: 500, unit: 'g' },
      { name: 'Bell peppers', quantity: 3, unit: 'whole' },
      { name: 'Red onion', quantity: 1, unit: 'whole' },
      { name: 'Corn tortillas', quantity: 8, unit: 'whole' },
      { name: 'Olive oil', quantity: 2, unit: 'tbsp' },
      { name: 'Ground cumin', quantity: 1, unit: 'tsp' },
      { name: 'Smoked paprika', quantity: 1, unit: 'tsp' },
      { name: 'Lime', quantity: 1, unit: 'whole' },
    ],
    instructions:
      '1. Slice chicken, bell peppers, and onion into strips and toss with olive oil, cumin, and paprika.\n2. Sear in a hot skillet for 8–10 minutes until charred at the edges and cooked through.\n3. Squeeze fresh lime over the skillet and serve in warm corn tortillas.',
  },
  {
    id: 'starter-creamy-mushroom-risotto',
    name: 'Creamy Mushroom & Thyme Risotto',
    meal_type: 'Dinner',
    description: 'Silky Arborio rice simmered with earthy mushrooms, fresh thyme, and parmesan.',
    tags: ['vegetarian', 'gluten-free', 'nut-free', 'halal', 'kosher'],
    ingredients: [
      { name: 'Arborio rice', quantity: 300, unit: 'g' },
      { name: 'Cremini mushrooms', quantity: 250, unit: 'g' },
      { name: 'Vegetable broth', quantity: 1000, unit: 'ml' },
      { name: 'Parmesan cheese', quantity: 60, unit: 'g' },
      { name: 'Yellow onion', quantity: 1, unit: 'whole' },
      { name: 'Garlic', quantity: 2, unit: 'cloves' },
      { name: 'Butter', quantity: 2, unit: 'tbsp' },
      { name: 'Fresh thyme', quantity: 4, unit: 'sprigs' },
    ],
    instructions:
      '1. Sauté sliced mushrooms and thyme in butter until browned, then set aside.\n2. Cook diced onion and garlic, toast Arborio rice for 2 minutes, and add warm broth one ladle at a time.\n3. Once tender, fold in mushrooms and grated parmesan.',
  },
  {
    id: 'starter-coconut-chickpea-curry',
    name: 'Coconut Chickpea & Spinach Curry',
    meal_type: 'Dinner',
    description: 'Cozy one-pot chickpea curry in creamy coconut-tomato sauce with basmati rice.',
    tags: ['vegetarian', 'vegan', 'gluten-free', 'dairy-free', 'halal', 'kosher'],
    ingredients: [
      { name: 'Chickpeas', quantity: 400, unit: 'g' },
      { name: 'Coconut milk', quantity: 400, unit: 'ml' },
      { name: 'Diced tomatoes', quantity: 400, unit: 'g' },
      { name: 'Baby spinach', quantity: 150, unit: 'g' },
      { name: 'Yellow onion', quantity: 1, unit: 'whole' },
      { name: 'Garlic', quantity: 3, unit: 'cloves' },
      { name: 'Garam masala', quantity: 2, unit: 'tsp' },
      { name: 'Basmati rice', quantity: 250, unit: 'g' },
    ],
    instructions:
      '1. Sauté chopped onion, garlic, and garam masala until fragrant.\n2. Add chickpeas, diced tomatoes, and coconut milk, simmering for 15 minutes.\n3. Wilt spinach into the curry and serve alongside steamed basmati rice.',
  },
  {
    id: 'starter-turkey-zucchini-meatballs',
    name: 'Turkey Meatballs with Zucchini Noodles',
    meal_type: 'Dinner',
    description: 'Tender herb turkey meatballs simmered in marinara over light zucchini spirals.',
    tags: ['gluten-free', 'dairy-free', 'low-carb', 'keto', 'paleo'],
    ingredients: [
      { name: 'Ground turkey', quantity: 450, unit: 'g' },
      { name: 'Zucchini', quantity: 3, unit: 'whole' },
      { name: 'Marinara sauce', quantity: 350, unit: 'g' },
      { name: 'Eggs', quantity: 1, unit: 'whole' },
      { name: 'Almond flour', quantity: 40, unit: 'g' },
      { name: 'Garlic', quantity: 2, unit: 'cloves' },
      { name: 'Italian seasoning', quantity: 1, unit: 'tsp' },
      { name: 'Olive oil', quantity: 1, unit: 'tbsp' },
    ],
    instructions:
      '1. Mix ground turkey, egg, almond flour, garlic, and Italian seasoning, then roll into meatballs.\n2. Brown meatballs in olive oil, pour in marinara sauce, and simmer 12 minutes.\n3. Quickly sauté spiralized zucchini for 2 minutes and top with meatballs and sauce.',
  },
  {
    id: 'starter-peanut-sesame-noodles',
    name: 'Peanut Sesame Soba Noodles with Edamame',
    meal_type: 'Dinner',
    description: 'Chilled or warm buckwheat noodles tossed in creamy peanut-tamari dressing.',
    tags: ['vegetarian', 'vegan', 'dairy-free', 'halal', 'kosher'],
    ingredients: [
      { name: 'Buckwheat soba noodles', quantity: 250, unit: 'g' },
      { name: 'Edamame', quantity: 150, unit: 'g' },
      { name: 'Red cabbage', quantity: 100, unit: 'g' },
      { name: 'Cucumber', quantity: 0.5, unit: 'whole' },
      { name: 'Peanut butter', quantity: 3, unit: 'tbsp' },
      { name: 'Tamari sauce', quantity: 2, unit: 'tbsp' },
      { name: 'Rice vinegar', quantity: 1, unit: 'tbsp' },
      { name: 'Sesame seeds', quantity: 1, unit: 'tbsp' },
    ],
    instructions:
      '1. Cook soba noodles and edamame according to package directions, then drain.\n2. Whisk peanut butter, tamari, rice vinegar, and 2 tbsp warm water until smooth.\n3. Toss noodles with shredded cabbage, cucumber, edamame, sauce, and sesame seeds.',
  },
  {
    id: 'starter-sheet-pan-herb-chicken',
    name: 'Herb-Roasted Chicken Thighs & Root Veggies',
    meal_type: 'Dinner',
    description: 'Crispy-skinned rosemary chicken roasted on one pan with sweet potatoes and sprouts.',
    tags: ['gluten-free', 'dairy-free', 'nut-free', 'paleo'],
    ingredients: [
      { name: 'Chicken thighs', quantity: 600, unit: 'g' },
      { name: 'Sweet potatoes', quantity: 350, unit: 'g' },
      { name: 'Brussels sprouts', quantity: 250, unit: 'g' },
      { name: 'Red onion', quantity: 1, unit: 'whole' },
      { name: 'Olive oil', quantity: 2, unit: 'tbsp' },
      { name: 'Fresh rosemary', quantity: 2, unit: 'sprigs' },
      { name: 'Garlic', quantity: 3, unit: 'cloves' },
    ],
    instructions:
      '1. Toss cubed sweet potatoes, halved Brussels sprouts, and onion wedges with olive oil, rosemary, and garlic.\n2. Nestle seasoned chicken thighs onto the sheet pan.\n3. Roast at 210°C (410°F) for 30–35 minutes until chicken is cooked through and vegetables are caramelized.',
  },
  {
    id: 'starter-garlic-lemon-prawn-linguine',
    name: 'Garlic Lemon Prawn Linguine',
    meal_type: 'Dinner',
    description: 'Quick 20-minute pasta tossed with garlicky prawns, cherry tomatoes, and spinach.',
    tags: ['dairy-free', 'nut-free'],
    ingredients: [
      { name: 'Prawns', quantity: 350, unit: 'g' },
      { name: 'Linguine', quantity: 300, unit: 'g' },
      { name: 'Garlic', quantity: 4, unit: 'cloves' },
      { name: 'Cherry tomatoes', quantity: 200, unit: 'g' },
      { name: 'Baby spinach', quantity: 80, unit: 'g' },
      { name: 'Olive oil', quantity: 2, unit: 'tbsp' },
      { name: 'Lemon', quantity: 1, unit: 'whole' },
      { name: 'Red pepper flakes', unit: 'pinch' },
    ],
    instructions:
      '1. Cook linguine in salted water, reserving a splash of pasta water.\n2. Sauté garlic, red pepper flakes, and cherry tomatoes in olive oil, then sear prawns for 3 minutes.\n3. Toss linguine, wilted spinach, lemon juice, and pasta water together.',
  },
  {
    id: 'starter-cauliflower-steaks-chimichurri',
    name: 'Cauliflower Steaks with Herb Chimichurri',
    meal_type: 'Dinner',
    description: 'Caramelized roasted cauliflower slabs drizzled with bright parsley-cilantro sauce.',
    tags: [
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
    ],
    ingredients: [
      { name: 'Cauliflower', quantity: 1, unit: 'whole' },
      { name: 'Fresh parsley', quantity: 30, unit: 'g' },
      { name: 'Fresh cilantro', quantity: 20, unit: 'g' },
      { name: 'Garlic', quantity: 2, unit: 'cloves' },
      { name: 'Olive oil', quantity: 3, unit: 'tbsp' },
      { name: 'Red wine vinegar', quantity: 2, unit: 'tbsp' },
      { name: 'Smoked paprika', quantity: 1, unit: 'tsp' },
    ],
    instructions:
      '1. Slice cauliflower into thick steaks, brush with olive oil and smoked paprika, and roast at 220°C (425°F) for 25 minutes.\n2. Finely chop parsley, cilantro, and garlic, then stir with remaining olive oil and vinegar.\n3. Spoon chimichurri generously over the hot cauliflower steaks.',
  },
  {
    id: 'starter-sweet-potato-black-bean-tacos',
    name: 'Roasted Sweet Potato & Black Bean Tacos',
    meal_type: 'Dinner',
    description: 'Warm corn tacos loaded with cumin-roasted sweet potato, black beans, and avocado.',
    tags: ['vegetarian', 'vegan', 'gluten-free', 'dairy-free', 'nut-free', 'halal', 'kosher'],
    ingredients: [
      { name: 'Sweet potatoes', quantity: 400, unit: 'g' },
      { name: 'Black beans', quantity: 400, unit: 'g' },
      { name: 'Corn tortillas', quantity: 8, unit: 'whole' },
      { name: 'Red cabbage', quantity: 100, unit: 'g' },
      { name: 'Avocado', quantity: 1, unit: 'whole' },
      { name: 'Lime', quantity: 1, unit: 'whole' },
      { name: 'Ground cumin', quantity: 1, unit: 'tsp' },
      { name: 'Olive oil', quantity: 1, unit: 'tbsp' },
    ],
    instructions:
      '1. Roast diced sweet potatoes with olive oil and cumin at 210°C (410°F) for 20 minutes.\n2. Warm black beans and corn tortillas.\n3. Fill tortillas with sweet potatoes, beans, shredded cabbage, sliced avocado, and a squeeze of lime.',
  },
];

export const STARTER_MEAL_BY_ID: ReadonlyMap<string, StarterMeal> = new Map(
  STARTER_MEALS.map((meal) => [meal.id, meal]),
);

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function compileDislikePatterns(dislikedIngredients: string[]): RegExp[] {
  const patterns: RegExp[] = [];
  for (const raw of dislikedIngredients) {
    const clean = raw.trim().toLowerCase().replace(/[-_]+/g, ' ');
    if (!clean) continue;

    const forms = [clean];
    if (clean.endsWith('ies') && clean.length > 4) {
      forms.push(`${clean.slice(0, -3)}y`);
    } else if (/(?:s|x|z|ch|sh|o)es$/.test(clean) && clean.length > 4) {
      forms.push(clean.slice(0, -2));
    } else if (
      clean.endsWith('s') &&
      !clean.endsWith('ss') &&
      !clean.endsWith('us') &&
      clean.length > 3
    ) {
      forms.push(clean.slice(0, -1));
    }

    const uniqueForms = [...new Set(forms)].map(escapeRegExp);
    patterns.push(new RegExp(`\\b(?:${uniqueForms.join('|')})(?:e?s)?\\b`, 'i'));
  }
  return patterns;
}

/**
 * Filter the curated starter catalog to meals that satisfy all selected
 * dietary preferences (normalized via `normalizeDietaryPreferences`) and do not
 * contain any disliked ingredient (case-insensitive word-boundary matching
 * against ingredient names).
 */
export function filterStarterMeals(
  dietaryPreferences: string[],
  dislikedIngredients: string[],
): StarterMeal[] {
  const requiredDiets = normalizeDietaryPreferences(dietaryPreferences);
  const dislikePatterns = compileDislikePatterns(dislikedIngredients);

  return STARTER_MEALS.filter((meal) => {
    if (requiredDiets.length > 0 && !requiredDiets.every((diet) => meal.tags.includes(diet))) {
      return false;
    }
    if (
      dislikePatterns.length > 0 &&
      meal.ingredients.some((ing) => dislikePatterns.some((pattern) => pattern.test(ing.name)))
    ) {
      return false;
    }
    return true;
  });
}

/**
 * Select a balanced starter pack of up to `limit` meal IDs distributed across
 * Dinner, Breakfast, and Lunch so Week 1 meal plans cover all daily slots.
 */
export function pickRecommendedStarterIds(
  meals: readonly StarterMeal[],
  limit = 8,
): string[] {
  if (limit <= 0 || meals.length === 0) return [];

  const buckets: Record<PlannableMealType, StarterMeal[]> = {
    Dinner: [],
    Breakfast: [],
    Lunch: [],
  };
  for (const meal of meals) {
    buckets[meal.meal_type].push(meal);
  }

  const order: PlannableMealType[] = ['Dinner', 'Breakfast', 'Lunch'];
  const picked: string[] = [];

  while (picked.length < limit) {
    let addedInRound = false;
    for (const type of order) {
      if (picked.length >= limit) break;
      const next = buckets[type].shift();
      if (next) {
        picked.push(next.id);
        addedInRound = true;
      }
    }
    if (!addedInRound) break;
  }

  return picked;
}

// Keep runtime reference to DIETARY_TYPES so callers/tests can verify tag canonicality.
export { DIETARY_TYPES };

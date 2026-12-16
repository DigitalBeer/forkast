import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DndProvider } from 'react-dnd';
import { HTML5Backend } from 'react-dnd-html5-backend';
import { MealSuggestionPanel } from '../MealSuggestionPanel';
import { PlannerSelectionContext } from '../PlannerSelection';
import type { Meal } from '@/types/meal';

const suggestions: Meal[] = [
  {
    id: 'sug-1',
    name: 'Roasted Tomato Soup',
    meal_type: 'Lunch',
    tags: ['vegetarian', 'soup'],
    ingredients: [{ name: 'Tomatoes', quantity: 4, unit: 'pcs' }],
  },
  {
    id: 'sug-2',
    name: 'Berry Overnight Oats',
    meal_type: 'Breakfast',
    tags: ['vegan', 'quick'],
    ingredients: [{ name: 'Rolled Oats', quantity: 1, unit: 'cup' }],
  },
];

const allMeals: Meal[] = [
  ...suggestions,
  {
    id: 'rep-3',
    name: 'Garlic Butter Salmon',
    meal_type: 'Dinner',
    tags: ['pescatarian', 'high-protein'],
    ingredients: [
      { name: 'Atlantic Salmon', quantity: 2, unit: 'fillets' },
      { name: 'Fresh Dill', quantity: 1, unit: 'tbsp' },
    ],
  },
  {
    id: 'rep-4',
    name: 'Crispy Chickpea Bowl',
    meal_type: 'Dinner',
    tags: ['vegan', 'mediterranean'],
    ingredients: [{ name: 'Chickpeas', quantity: 1, unit: 'can' }],
  },
];

function renderPanel(
  props: {
    suggestions?: Meal[];
    allMeals?: Meal[];
    isLoadingAllMeals?: boolean;
    selectedMeal?: Meal | null;
    selectMeal?: (meal: Meal | null) => void;
  } = {},
) {
  const selectMeal = props.selectMeal ?? vi.fn();
  render(
    <DndProvider backend={HTML5Backend}>
      <PlannerSelectionContext.Provider
        value={{
          selectedMeal: props.selectedMeal ?? null,
          selectMeal,
          placeSelected: vi.fn(),
        }}
      >
        <MealSuggestionPanel
          suggestions={props.suggestions ?? suggestions}
          allMeals={props.allMeals}
          isLoadingAllMeals={props.isLoadingAllMeals}
        />
      </PlannerSelectionContext.Provider>
    </DndProvider>,
  );
  return { selectMeal };
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('MealSuggestionPanel', () => {
  it('stays backwards-compatible when only suggestions prop is passed', () => {
    renderPanel({ suggestions });

    expect(screen.getByRole('tab', { name: 'Suggestions' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByText('Roasted Tomato Soup')).toBeInTheDocument();
    expect(screen.getByText('Berry Overnight Oats')).toBeInTheDocument();
  });

  it('deduplicates suggestions by id and shows empty message when none match', () => {
    renderPanel({ suggestions: [suggestions[0], suggestions[0]] });
    expect(screen.getAllByText('Roasted Tomato Soup')).toHaveLength(1);

    cleanup();
    renderPanel({ suggestions: [] });
    expect(
      screen.getByText(/No suggestions match these filters yet/i),
    ).toBeInTheDocument();
  });

  it('switches to All Meals tab and filters instantaneously by name, tag, and ingredient', async () => {
    const user = userEvent.setup();
    renderPanel({ suggestions, allMeals });

    await user.click(screen.getByRole('tab', { name: 'All Meals' }));

    expect(screen.getByText('Garlic Butter Salmon')).toBeInTheDocument();
    expect(screen.getByText('Crispy Chickpea Bowl')).toBeInTheDocument();

    const searchInput = screen.getByRole('searchbox', { name: 'Search meals' });

    // Filter by meal name
    await user.type(searchInput, 'salmon');
    expect(screen.getByText('Garlic Butter Salmon')).toBeInTheDocument();
    expect(screen.queryByText('Crispy Chickpea Bowl')).not.toBeInTheDocument();

    // Filter by tag
    await user.clear(searchInput);
    await user.type(searchInput, 'mediterranean');
    expect(screen.getByText('Crispy Chickpea Bowl')).toBeInTheDocument();
    expect(screen.queryByText('Garlic Butter Salmon')).not.toBeInTheDocument();

    // Filter by ingredient name
    await user.clear(searchInput);
    await user.type(searchInput, 'dill');
    expect(screen.getByText('Garlic Butter Salmon')).toBeInTheDocument();
    expect(screen.queryByText('Roasted Tomato Soup')).not.toBeInTheDocument();

    // Clear search restores full list
    await user.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(screen.getByText('Crispy Chickpea Bowl')).toBeInTheDocument();
    expect(screen.getByText('Berry Overnight Oats')).toBeInTheDocument();
  });

  it('supports meal-type filter pills in All Meals tab', async () => {
    const user = userEvent.setup();
    renderPanel({ suggestions, allMeals });

    await user.click(screen.getByRole('tab', { name: 'All Meals' }));

    const filterGroup = screen.getByRole('group', {
      name: 'Filter by meal type',
    });
    await user.click(within(filterGroup).getByRole('button', { name: 'Dinner' }));

    expect(screen.getByText('Garlic Butter Salmon')).toBeInTheDocument();
    expect(screen.getByText('Crispy Chickpea Bowl')).toBeInTheDocument();
    expect(screen.queryByText('Roasted Tomato Soup')).not.toBeInTheDocument();
    expect(screen.queryByText('Berry Overnight Oats')).not.toBeInTheDocument();
  });

  it('allows tap-to-place selection from the All Meals tab', async () => {
    const user = userEvent.setup();
    const { selectMeal } = renderPanel({ suggestions, allMeals });

    await user.click(screen.getByRole('tab', { name: 'All Meals' }));

    const salmonHeading = screen.getByText('Garlic Butter Salmon');
    const salmonCard = salmonHeading.closest('div.bg-card')!;
    const addButton = within(salmonCard as HTMLElement).getByRole('button', {
      name: 'Add to plan',
    });
    await user.click(addButton);

    expect(selectMeal).toHaveBeenCalledTimes(1);
    expect(selectMeal).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'rep-3', name: 'Garlic Butter Salmon' }),
    );
  });

  it('shows empty state and reset button when no meals match search', async () => {
    const user = userEvent.setup();
    renderPanel({ suggestions, allMeals });

    await user.click(screen.getByRole('tab', { name: 'All Meals' }));
    await user.type(
      screen.getByRole('searchbox', { name: 'Search meals' }),
      'nonexistent-dish',
    );

    expect(screen.getByText('No meals match your search.')).toBeInTheDocument();
    await user.click(
      screen.getByRole('button', { name: /Reset search & filter/i }),
    );
    expect(screen.getByText('Garlic Butter Salmon')).toBeInTheDocument();
  });
});

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import OnboardingWizard from '../OnboardingWizard';
import DietaryPreferencesStep from '../DietaryPreferencesStep';
import DislikedIngredientsStep from '../DislikedIngredientsStep';
import MealTypeStep from '../MealTypeStep';
import StarterMealsStep from '../StarterMealsStep';
import OnboardingComplete from '../OnboardingComplete';
import { STARTER_MEALS } from '@/lib/data/starter-meals';

// ---------------------------------------------------------------------------
// DietaryPreferencesStep
// ---------------------------------------------------------------------------
describe('DietaryPreferencesStep', () => {
  it('renders all dietary option cards', () => {
    render(<DietaryPreferencesStep selected={[]} onChange={vi.fn()} />);
    expect(screen.getByText('Vegan')).toBeInTheDocument();
    expect(screen.getByText('Vegetarian')).toBeInTheDocument();
    expect(screen.getByText('Keto')).toBeInTheDocument();
    expect(screen.getByText('Paleo')).toBeInTheDocument();
    expect(screen.getByText('Gluten-Free')).toBeInTheDocument();
    expect(screen.getByText('Dairy-Free')).toBeInTheDocument();
  });

  it('calls onChange with added id when unselected card is clicked', async () => {
    const onChange = vi.fn();
    render(<DietaryPreferencesStep selected={[]} onChange={onChange} />);
    await userEvent.click(screen.getByText('Vegan'));
    expect(onChange).toHaveBeenCalledWith(['vegan']);
  });

  it('calls onChange with id removed when selected card is clicked', async () => {
    const onChange = vi.fn();
    render(<DietaryPreferencesStep selected={['vegan', 'keto']} onChange={onChange} />);
    await userEvent.click(screen.getByText('Vegan'));
    expect(onChange).toHaveBeenCalledWith(['keto']);
  });

  it('shows checkmark for selected options', () => {
    render(
      <DietaryPreferencesStep selected={['vegan']} onChange={vi.fn()} />
    );
    // The vegan card is highlighted in the brand colour
    const veganCard = screen.getByText('Vegan').closest('button');
    expect(veganCard?.className).toContain('border-primary');
  });
});

// ---------------------------------------------------------------------------
// DislikedIngredientsStep
// ---------------------------------------------------------------------------
describe('DislikedIngredientsStep', () => {
  it('renders quick allergen buttons', () => {
    render(<DislikedIngredientsStep selected={[]} onChange={vi.fn()} />);
    expect(screen.getByText('+ peanuts')).toBeInTheDocument();
    expect(screen.getByText('+ shellfish')).toBeInTheDocument();
  });

  it('adds ingredient via quick-add button', async () => {
    const onChange = vi.fn();
    render(<DislikedIngredientsStep selected={[]} onChange={onChange} />);
    await userEvent.click(screen.getByText('+ peanuts'));
    expect(onChange).toHaveBeenCalledWith(['peanuts']);
  });

  it('does not show quick-add button for already-selected allergen', () => {
    render(<DislikedIngredientsStep selected={['peanuts']} onChange={vi.fn()} />);
    expect(screen.queryByText('+ peanuts')).not.toBeInTheDocument();
  });

  it('shows selected ingredients as tags', () => {
    render(<DislikedIngredientsStep selected={['mushrooms', 'tofu']} onChange={vi.fn()} />);
    expect(screen.getByText('mushrooms')).toBeInTheDocument();
    expect(screen.getByText('tofu')).toBeInTheDocument();
  });

  it('removes ingredient when x button is clicked', async () => {
    const onChange = vi.fn();
    render(<DislikedIngredientsStep selected={['mushrooms']} onChange={onChange} />);
    await userEvent.click(screen.getByLabelText('Remove mushrooms'));
    expect(onChange).toHaveBeenCalledWith([]);
  });

  it('filters autocomplete suggestions as user types', async () => {
    render(<DislikedIngredientsStep selected={[]} onChange={vi.fn()} />);
    const input = screen.getByPlaceholderText(/type an ingredient/i);
    await userEvent.type(input, 'mush');
    expect(screen.getByText('mushrooms')).toBeInTheDocument();
  });

  it('adds ingredient from autocomplete on click', async () => {
    const onChange = vi.fn();
    render(<DislikedIngredientsStep selected={[]} onChange={onChange} />);
    const input = screen.getByPlaceholderText(/type an ingredient/i);
    await userEvent.type(input, 'mush');
    fireEvent.mouseDown(screen.getByText('mushrooms'));
    expect(onChange).toHaveBeenCalledWith(['mushrooms']);
  });

  it('adds ingredient from input on Enter key', async () => {
    const onChange = vi.fn();
    render(<DislikedIngredientsStep selected={[]} onChange={onChange} />);
    const input = screen.getByPlaceholderText(/type an ingredient/i);
    await userEvent.type(input, 'olives{Enter}');
    expect(onChange).toHaveBeenCalledWith(['olives']);
  });
});

// ---------------------------------------------------------------------------
// MealTypeStep
// ---------------------------------------------------------------------------
describe('MealTypeStep', () => {
  const emptySelected = { breakfast: [], lunch: [], dinner: [] };

  it('renders all three meal sections', () => {
    render(<MealTypeStep selected={emptySelected} onChange={vi.fn()} />);
    expect(screen.getByText(/Breakfast/i)).toBeInTheDocument();
    expect(screen.getByText(/Lunch/i)).toBeInTheDocument();
    expect(screen.getByText(/Dinner/i)).toBeInTheDocument();
  });

  it('renders options within each section', () => {
    render(<MealTypeStep selected={emptySelected} onChange={vi.fn()} />);
    expect(screen.getByText('Continental')).toBeInTheDocument();
    expect(screen.getByText('Salad')).toBeInTheDocument();
    expect(screen.getByText('Italian')).toBeInTheDocument();
  });

  it('calls onChange with toggled breakfast option', async () => {
    const onChange = vi.fn();
    render(<MealTypeStep selected={emptySelected} onChange={onChange} />);
    await userEvent.click(screen.getByText('Continental'));
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ breakfast: ['continental'] })
    );
  });

  it('deselects already-selected option', async () => {
    const onChange = vi.fn();
    render(
      <MealTypeStep
        selected={{ breakfast: ['continental'], lunch: [], dinner: [] }}
        onChange={onChange}
      />
    );
    await userEvent.click(screen.getByText('Continental'));
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ breakfast: [] })
    );
  });

  it('highlights selected pills', () => {
    render(
      <MealTypeStep
        selected={{ breakfast: ['continental'], lunch: [], dinner: [] }}
        onChange={vi.fn()}
      />
    );
    const pill = screen.getByText('Continental');
    expect(pill.className).toContain('bg-primary');
  });
});

// ---------------------------------------------------------------------------
// StarterMealsStep
// ---------------------------------------------------------------------------
describe('StarterMealsStep', () => {
  it('renders starter meal cards filtered by dietary preferences and disliked ingredients', () => {
    render(
      <StarterMealsStep
        dietaryPreferences={['vegan']}
        dislikedIngredients={['peanuts']}
        selectedIds={[]}
        onChange={vi.fn()}
      />
    );
    expect(screen.getByText('Berry Chia Overnight Oats')).toBeInTheDocument();
    expect(screen.queryByText('Classic Beef Spaghetti Bolognese')).not.toBeInTheDocument();
    expect(screen.queryByText('Peanut Sesame Soba Noodles with Edamame')).not.toBeInTheDocument();
  });

  it('filters cards by category pills', async () => {
    render(
      <StarterMealsStep
        dietaryPreferences={[]}
        dislikedIngredients={[]}
        selectedIds={[]}
        onChange={vi.fn()}
      />
    );

    await userEvent.click(screen.getByRole('button', { name: 'Breakfast' }));
    expect(screen.getByText('Berry Chia Overnight Oats')).toBeInTheDocument();
    expect(screen.queryByText('Classic Beef Spaghetti Bolognese')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Dinner' }));
    expect(screen.getByText('Classic Beef Spaghetti Bolognese')).toBeInTheDocument();
    expect(screen.queryByText('Berry Chia Overnight Oats')).not.toBeInTheDocument();
  });

  it('shows narrow-results fallback notice and Show all toggle when < 3 meals match', async () => {
    render(
      <StarterMealsStep
        dietaryPreferences={['vegan', 'keto']}
        dislikedIngredients={[]}
        selectedIds={[]}
        onChange={vi.fn()}
      />
    );

    expect(screen.getByText(/only 1 starter meal matches your current filters/i)).toBeInTheDocument();
    const showAllBtn = screen.getByRole('button', { name: 'Show all' });
    await userEvent.click(showAllBtn);

    expect(screen.getByText('Classic Beef Spaghetti Bolognese')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show matching only' })).toBeInTheDocument();
  });

  it('supports Select recommended, Clear all, and toggling individual cards', async () => {
    const onChange = vi.fn();
    render(
      <StarterMealsStep
        dietaryPreferences={[]}
        dislikedIngredients={[]}
        selectedIds={[STARTER_MEALS[0].id]}
        onChange={onChange}
      />
    );

    await userEvent.click(screen.getByRole('button', { name: 'Select recommended' }));
    expect(onChange).toHaveBeenLastCalledWith(expect.arrayContaining([STARTER_MEALS[0].id]));
    expect(onChange.mock.calls[0][0]).toHaveLength(8);

    await userEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(onChange).toHaveBeenLastCalledWith([]);

    await userEvent.click(screen.getByText(STARTER_MEALS[1].name));
    expect(onChange).toHaveBeenLastCalledWith([STARTER_MEALS[0].id, STARTER_MEALS[1].id]);
  });
});

// ---------------------------------------------------------------------------
// OnboardingComplete
// ---------------------------------------------------------------------------
describe('OnboardingComplete', () => {
  it('renders success heading', () => {
    render(<OnboardingComplete onDone={vi.fn()} dietaryCount={2} ingredientCount={1} />);
    expect(screen.getByText(/you're all set/i)).toBeInTheDocument();
  });

  it('shows dietary count summary', () => {
    render(<OnboardingComplete onDone={vi.fn()} dietaryCount={3} ingredientCount={0} />);
    expect(screen.getByText(/3 dietary preferences saved/i)).toBeInTheDocument();
  });

  it('shows ingredient count summary', () => {
    render(<OnboardingComplete onDone={vi.fn()} dietaryCount={0} ingredientCount={2} />);
    expect(screen.getByText(/2 ingredients to avoid saved/i)).toBeInTheDocument();
  });

  it('shows starter meals added count when > 0', () => {
    render(
      <OnboardingComplete
        onDone={vi.fn()}
        dietaryCount={0}
        ingredientCount={0}
        starterMealsAddedCount={8}
      />
    );
    expect(screen.getByText(/8 starter meals added to your recipe box/i)).toBeInTheDocument();
  });

  it('shows fallback message when all counts are 0', () => {
    render(<OnboardingComplete onDone={vi.fn()} dietaryCount={0} ingredientCount={0} />);
    expect(screen.getByText(/update preferences any time/i)).toBeInTheDocument();
  });

  it('calls onDone when button is clicked', async () => {
    const onDone = vi.fn();
    render(<OnboardingComplete onDone={onDone} dietaryCount={0} ingredientCount={0} />);
    await userEvent.click(screen.getByText(/start planning meals/i));
    expect(onDone).toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// OnboardingWizard – navigation & integration
// ---------------------------------------------------------------------------
describe('OnboardingWizard', () => {
  beforeEach(() => {
    global.fetch = vi.fn().mockImplementation((url: string) => {
      if (url === '/api/meals/starter-pack') {
        return Promise.resolve({
          ok: true,
          json: async () => ({ createdCount: 8, skippedCount: 0, meals: [] }),
        });
      }
      return Promise.resolve({ ok: true, json: async () => ({ success: true }) });
    });
  });

  it('starts on step 1 (Dietary)', () => {
    render(<OnboardingWizard onComplete={vi.fn()} onSkip={vi.fn()} />);
    expect(screen.getByText('Dietary Preferences')).toBeInTheDocument();
  });

  it('shows all 4 progress step labels', () => {
    render(<OnboardingWizard onComplete={vi.fn()} onSkip={vi.fn()} />);
    expect(screen.getByText('Dietary')).toBeInTheDocument();
    expect(screen.getByText('Ingredients')).toBeInTheDocument();
    expect(screen.getByText('Meal Types')).toBeInTheDocument();
    expect(screen.getByText('Starter Meals')).toBeInTheDocument();
  });

  it('advances to step 2 on Next click', async () => {
    render(<OnboardingWizard onComplete={vi.fn()} onSkip={vi.fn()} />);
    await userEvent.click(screen.getByText('Next'));
    expect(screen.getByText('Disliked Ingredients')).toBeInTheDocument();
  });

  it('goes back to step 1 from step 2', async () => {
    render(<OnboardingWizard onComplete={vi.fn()} onSkip={vi.fn()} />);
    await userEvent.click(screen.getByText('Next'));
    await userEvent.click(screen.getByText('Back'));
    expect(screen.getByText('Dietary Preferences')).toBeInTheDocument();
  });

  it('pre-selects up to 8 matching starter meals upon entering step 4 and saves them on Finish', async () => {
    render(<OnboardingWizard onComplete={vi.fn()} onSkip={vi.fn()} />);
    await userEvent.click(screen.getByText('Next'));
    await userEvent.click(screen.getByText('Next'));
    await userEvent.click(screen.getByText('Next'));

    expect(screen.getByText('8 selected')).toBeInTheDocument();

    await userEvent.click(screen.getByText('Finish'));
    await waitFor(() => {
      expect(screen.getByText(/you're all set/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/8 starter meals added to your recipe box/i)).toBeInTheDocument();

    expect(global.fetch).toHaveBeenCalledWith(
      '/api/profile/preferences',
      expect.objectContaining({
        method: 'PUT',
        body: expect.stringContaining('"onboardingCompleted":true'),
      })
    );
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/meals/starter-pack',
      expect.objectContaining({
        method: 'POST',
        body: expect.stringContaining('"starterIds"'),
      })
    );
  });

  it('does not call POST /api/meals/starter-pack when starter meals are cleared before Finish', async () => {
    render(<OnboardingWizard onComplete={vi.fn()} onSkip={vi.fn()} />);
    await userEvent.click(screen.getByText('Next'));
    await userEvent.click(screen.getByText('Next'));
    await userEvent.click(screen.getByText('Next'));

    await userEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(screen.getByText('0 selected')).toBeInTheDocument();

    await userEvent.click(screen.getByText('Finish'));
    await waitFor(() => {
      expect(screen.getByText(/you're all set/i)).toBeInTheDocument();
    });

    expect(global.fetch).not.toHaveBeenCalledWith(
      '/api/meals/starter-pack',
      expect.anything()
    );
  });

  it('Skip saves what was picked, marks onboarding done and calls onSkip without importing starter meals', async () => {
    const onSkip = vi.fn();
    render(<OnboardingWizard onComplete={vi.fn()} onSkip={onSkip} />);
    await userEvent.click(screen.getByText('Skip for now'));

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        '/api/profile/preferences',
        expect.objectContaining({
          method: 'PUT',
          body: expect.stringContaining('"onboardingCompleted":true'),
        })
      );
      expect(onSkip).toHaveBeenCalled();
    });
    expect(global.fetch).not.toHaveBeenCalledWith(
      '/api/meals/starter-pack',
      expect.anything()
    );
  });

  it('does not claim success when saving preferences fails', async () => {
    global.fetch = vi.fn().mockImplementation((_url: string, init?: RequestInit) =>
      Promise.resolve(
        init?.method === 'PUT'
          ? { ok: false, json: async () => ({}) }
          : { ok: true, json: async () => ({}) },
      ),
    );
    render(<OnboardingWizard onComplete={vi.fn()} onSkip={vi.fn()} />);
    await userEvent.click(screen.getByText('Next'));
    await userEvent.click(screen.getByText('Next'));
    await userEvent.click(screen.getByText('Next'));
    await userEvent.click(screen.getByText('Finish'));

    await waitFor(() => {
      expect(screen.getByText(/could not save your preferences/i)).toBeInTheDocument();
    });
    expect(screen.queryByText(/you're all set/i)).not.toBeInTheDocument();
  });

  it('shows starter-pack API error and stays on step 4 when starter meal import fails', async () => {
    global.fetch = vi.fn().mockImplementation((url: string) => {
      if (url === '/api/meals/starter-pack') {
        return Promise.resolve({
          ok: false,
          json: async () => ({
            error: 'Free plan is limited to 42 meals.',
            code: 'MEAL_LIMIT_REACHED',
          }),
        });
      }
      return Promise.resolve({ ok: true, json: async () => ({ success: true }) });
    });

    render(<OnboardingWizard onComplete={vi.fn()} onSkip={vi.fn()} />);
    await userEvent.click(screen.getByText('Next'));
    await userEvent.click(screen.getByText('Next'));
    await userEvent.click(screen.getByText('Next'));
    await userEvent.click(screen.getByText('Finish'));

    await waitFor(() => {
      expect(screen.getByText(/free plan is limited to 42 meals/i)).toBeInTheDocument();
    });
    expect(screen.queryByText(/you're all set/i)).not.toBeInTheDocument();
  });

  it('starts from the preferences already saved', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ dietaryPreferences: ['Vegetarian'], dislikedIngredients: [], mealTypePreferences: {} }),
    });
    render(<OnboardingWizard onComplete={vi.fn()} onSkip={vi.fn()} />);
    await waitFor(() => {
      expect(screen.getByText('Vegetarian').closest('button')?.className).toContain('border-primary');
    });
  });

  it('shows Back button only from step 2 onwards', () => {
    render(<OnboardingWizard onComplete={vi.fn()} onSkip={vi.fn()} />);
    expect(screen.queryByText('Back')).not.toBeInTheDocument();
  });

  it('shows Finish label on last step instead of Next', async () => {
    render(<OnboardingWizard onComplete={vi.fn()} onSkip={vi.fn()} />);
    await userEvent.click(screen.getByText('Next'));
    await userEvent.click(screen.getByText('Next'));
    await userEvent.click(screen.getByText('Next'));
    expect(screen.getByText('Finish')).toBeInTheDocument();
    expect(screen.queryByText('Next')).not.toBeInTheDocument();
  });
});

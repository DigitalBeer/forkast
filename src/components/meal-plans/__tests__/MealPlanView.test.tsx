import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MealPlanView } from '../MealPlanView';
import type { MealPlanData } from '@/types/meal';

vi.mock('@/components/plan/ShareModal', () => ({
  ShareModal: ({ isOpen }: { isOpen: boolean }) => (
    <div data-testid="share-modal" data-open={String(isOpen)} />
  ),
}));

vi.mock('@/components/meal-plans/PrintableMealPlan', () => ({
  PrintableMealPlan: () => <div data-testid="printable-meal-plan" />,
}));

vi.mock('@/components/meals/MealImage', () => ({
  MealImage: ({ alt }: { alt: string }) => <div data-testid="meal-image">{alt}</div>,
}));

const samplePlan: MealPlanData = {
  id: '7',
  startDate: '2026-10-05',
  endDate: '2026-10-11',
  meals: {
    '2026-10-05': {
      breakfast: { id: 'meal-1', name: 'Oatmeal', type: 'Breakfast' },
      dinner: { id: 'meal-2', name: 'Tacos', type: 'Dinner' },
    },
  },
};

describe('MealPlanView', () => {
  it('renders title, formatted week range, clickable meal links, actions, and printable sibling', () => {
    render(
      <MealPlanView
        mealPlan={samplePlan}
        title="Your Meal Plan"
        actions={<button type="button">Custom Action</button>}
        isShareModalOpen={true}
        onCloseShareModal={() => {}}
        footer={<footer>Footer Link</footer>}
      />,
    );

    expect(screen.getByRole('heading', { name: 'Your Meal Plan' })).toBeInTheDocument();
    expect(screen.getByText('Oct 5 - Oct 11, 2026')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Custom Action' })).toBeInTheDocument();
    expect(screen.getByText('Footer Link')).toBeInTheDocument();

    const oatmealLink = screen.getByRole('link', { name: /Oatmeal/i });
    expect(oatmealLink).toHaveAttribute('href', '/meals/meal-1');

    const tacosLink = screen.getByRole('link', { name: /Tacos/i });
    expect(tacosLink).toHaveAttribute('href', '/meals/meal-2');

    expect(screen.getByTestId('share-modal')).toHaveAttribute('data-open', 'true');
    expect(screen.getByTestId('printable-meal-plan')).toBeInTheDocument();
  });

  it('renders empty state message when the week has no planned meals', () => {
    render(
      <MealPlanView
        mealPlan={{ ...samplePlan, meals: {} }}
        title="Meal Plan"
        actions={null}
        isShareModalOpen={false}
        onCloseShareModal={() => {}}
      />,
    );

    expect(screen.getByText('No meals planned for this week.')).toBeInTheDocument();
  });
});

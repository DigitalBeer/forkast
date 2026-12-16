import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { CurrentPlanCard } from '../CurrentPlanCard';
import { TimeSavedCard } from '../TimeSavedCard';
import { UpcomingWeeksCard } from '../UpcomingWeeksCard';

describe('Dashboard widgets', () => {
  describe('TimeSavedCard', () => {
    it('calculates hours from total planned meals (8 meals * 15 min = 2 hours)', () => {
      render(<TimeSavedCard totalMealsPlanned={8} />);
      expect(screen.getByText('2')).toBeInTheDocument();
      expect(screen.getByText('Based on 8 meals planned')).toBeInTheDocument();
    });
  });

  describe('UpcomingWeeksCard', () => {
    it('renders planned status, View/Edit links, and Plan now links for unplanned weeks', () => {
      render(
        <UpcomingWeeksCard
          weeks={[
            { start: '2026-10-05', end: '2026-10-11', label: 'Oct 5 - Oct 11', hasPlans: true, planId: '42' },
            { start: '2026-10-12', end: '2026-10-18', label: 'Oct 12 - Oct 18', hasPlans: false },
          ]}
        />,
      );

      expect(screen.getByText('This Week')).toBeInTheDocument();
      expect(screen.getByText('✓ Planned')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'View plan' })).toHaveAttribute('href', '/meal-plans/42');
      expect(screen.getByRole('link', { name: 'Edit' })).toHaveAttribute('href', '/planner?start=2026-10-05');
      expect(screen.getByText('Next Week')).toBeInTheDocument();
      expect(screen.getByText('No plan')).toBeInTheDocument();

      const planNow = screen.getByRole('link', { name: 'Plan now' });
      expect(planNow).toHaveAttribute('href', '/planner?start=2026-10-12');
    });
  });

  describe('CurrentPlanCard', () => {
    it('renders meal count, preview, links, and triggers onShare', () => {
      const onShare = vi.fn();
      render(
        <CurrentPlanCard
          mealPlanId="14"
          weekRange="Oct 5 - Oct 11, 2026"
          mealCount={5}
          sampleMeals={['Oatmeal', 'Tacos']}
          onShare={onShare}
        />,
      );

      expect(screen.getByText('5')).toBeInTheDocument();
      expect(screen.getByText(/Oatmeal, Tacos/)).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /Shopping list/i })).toHaveAttribute(
        'href',
        '/meal-plans/14/shopping-list',
      );

      fireEvent.click(screen.getByRole('button', { name: /Share/i }));
      expect(onShare).toHaveBeenCalledTimes(1);
    });
  });
});

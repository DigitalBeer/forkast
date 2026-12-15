import { test, expect } from '@playwright/test';

/**
 * Dashboard E2E Tests
 * 
 * Tests the main dashboard page functionality including:
 * - Current meal plan display
 * - Statistics (time saved, meal count)
 * - Empty state handling
 * - Navigation to planner
 * - Share functionality
 */

test.describe('Dashboard', () => {
  test.beforeEach(async ({ page }) => {
    // Navigate to dashboard
    await page.goto('/');
    await page.waitForLoadState('networkidle');
  });

  test('displays dashboard with current meal plan', async ({ page }) => {
    // Verify dashboard loads
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
    
    // Check for either active plan or empty state
    const currentPlanWidget = page.getByText('Current Plan');
    const emptyState = page.getByText('Aww, you have no plans');
    
    // One of these should be visible
    const hasActivePlan = await currentPlanWidget.isVisible();
    const hasEmptyState = await emptyState.isVisible();
    
    expect(hasActivePlan || hasEmptyState).toBeTruthy();
  });

  test('shows current plan stats when plan exists', async ({ page }) => {
    const currentPlanWidget = page.getByText('Current Plan');
    test.skip(!(await currentPlanWidget.isVisible()), 'Requires an active meal plan');

    // Verify stats are displayed
    await expect(page.getByText('Time Saved')).toBeVisible();
    await expect(page.getByText('hours')).toBeVisible();

    // Verify meal count is shown
    await expect(page.getByText('meals planned').first()).toBeVisible();

    // Verify "View Full Plan" link exists
    await expect(page.getByRole('link', { name: /view full plan/i })).toBeVisible();
  });

  test('shows empty state when no plans exist', async ({ page }) => {
    const emptyState = page.getByText('Aww, you have no plans');
    test.skip(!(await emptyState.isVisible()), 'Test user already has an active meal plan');

    // Verify call-to-action button
    await expect(page.getByRole('link', { name: 'Plan New Week' })).toBeVisible();

    // Verify empty state icon/message
    await expect(page.getByText('why not make one?')).toBeVisible();
  });

  test('can navigate to planner from dashboard', async ({ page }) => {
    // Empty-meal accounts show "Add a Meal"; otherwise "Plan New Week" links to /planner
    const planButton = page.getByRole('link', { name: 'Plan New Week' }).first();
    test.skip(!(await planButton.isVisible()), 'Requires at least one meal so Plan New Week is shown');

    await planButton.click();
    await expect(page).toHaveURL(/\/planner/);
  });

  test('displays upcoming weeks section', async ({ page }) => {
    const upcomingWeeks = page.getByText('Upcoming Weeks');
    test.skip(!(await upcomingWeeks.isVisible()), 'Requires an active meal plan');

    // Verify week labels are shown
    await expect(page.getByText('This Week')).toBeVisible();

    // Verify at least one week card is displayed
    const weekCards = page.locator('[class*="grid"] [class*="rounded-lg"]');
    const count = await weekCards.count();
    expect(count).toBeGreaterThan(0);
  });

  test('displays meal photos carousel when meals exist', async ({ page }) => {
    const yourMealsHeading = page.getByRole('heading', { name: 'Your Meals' });
    test.skip(!(await yourMealsHeading.isVisible()), 'Requires at least one meal with a photo');

    // Verify at least one meal image or fallback container renders inside the card
    const carouselCard = yourMealsHeading.locator('xpath=ancestor::div[contains(@class, "rounded-xl")]');
    const mealItems = carouselCard.locator('img');
    const imageCount = await mealItems.count();
    expect(imageCount).toBeGreaterThan(0);
  });

  test('can open share modal from dashboard', async ({ page }) => {
    const shareButton = page.getByRole('button', { name: /share/i }).first();
    test.skip(!(await shareButton.isVisible().catch(() => false)), 'Requires an active meal plan');

    await shareButton.click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible({ timeout: 5000 });
    await expect(dialog.getByText('Share Meal Plan')).toBeVisible();

    // Close modal
    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(dialog).not.toBeVisible();
  });

  test('displays recommended meals widget', async ({ page }) => {
    test.skip(!(await page.getByText('Current Plan').isVisible()), 'Requires an active meal plan');

    // Verify "Recommended Meals" section exists
    const recommendedSection = page.getByText('Recommended Meals');
    await expect(recommendedSection).toBeVisible();

    // The widget (and dashboard) should have no "Coming Soon" badges
    const badgeCount = await page.getByText('Coming Soon').count();
    expect(badgeCount).toBe(0);

    // Should have refresh button enabled once loading finishes
    const refreshButton = page.locator('[title="Refresh recommendations"]');
    await expect(refreshButton).toBeVisible();
    await refreshButton.locator('.animate-spin').waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});
    await expect(refreshButton).toBeEnabled();
  });

  test('recommendations widget shows empty state or recommendations', async ({ page }) => {
    test.skip(!(await page.getByText('Current Plan').isVisible()), 'Requires an active meal plan');

    // Wait for recommendations to load
    const recommendedSection = page.getByText('Recommended Meals');
    await expect(recommendedSection).toBeVisible();

    // Wait for loading spinner to disappear (recommendations may take a while from edge function)
    const spinner = page.locator('.animate-spin');
    await spinner.waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});

    // Should show either empty state message or recommendation cards
    const emptyState = page.getByText('No recommendations yet');
    const recommendationCards = page.locator('[class*="flex-shrink-0"][class*="w-40"]');

    const hasEmptyState = await emptyState.isVisible();
    const cardCount = await recommendationCards.count();

    // Either empty state or at least one card should be visible
    expect(hasEmptyState || cardCount > 0).toBeTruthy();
  });

  test('can navigate to full plan view', async ({ page }) => {
    const viewFullPlanLink = page.getByRole('link', { name: /view full plan/i });
    test.skip(!(await viewFullPlanLink.isVisible()), 'Requires an active meal plan');

    await viewFullPlanLink.click();

    // Verify navigation to plan page
    await expect(page).toHaveURL(/\/plan/);
  });

  test('dashboard renders without error banner', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
    await expect(page.getByText('Failed to load dashboard')).not.toBeVisible();
  });

  test('responsive layout on mobile viewport', async ({ page }) => {
    // Set mobile viewport
    await page.setViewportSize({ width: 375, height: 667 });

    await page.goto('/');

    // Verify dashboard is still accessible
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();

    // Verify widgets stack vertically (grid container is visible when a plan exists)
    const currentPlanWidget = page.getByText('Current Plan');
    if (await currentPlanWidget.isVisible()) {
      const widgets = page.locator('[class*="grid"]').first();
      await expect(widgets).toBeVisible();
    }
  });
});

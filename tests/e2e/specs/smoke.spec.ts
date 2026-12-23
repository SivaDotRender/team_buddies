import { test, expect } from '@playwright/test';

test('client loads with the correct title', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle(/Team Buddies/);
  await expect(page.getByTestId('menu-screen')).toBeVisible();
});

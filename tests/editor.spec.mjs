import { test, expect } from '@playwright/test'
test('blank editor', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('gridcell')).toHaveCount(225)
  if (test.info().project.name === 'chromium') await page.screenshot({ path: 'test-results/editor.png' })
})

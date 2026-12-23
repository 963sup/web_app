import { expect, test } from '@playwright/test'

test('renders the starter', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading')).toHaveText('開發環境已就緒')
})

import { expect, test } from '@playwright/test'

test('anonymous login has no authenticated navigation', async ({ page }) => {
  await page.route('**/api/identity', (route) => route.fulfill({ json: null }))
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '歡迎使用工作區' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: '行動主導航' })).toHaveCount(0)
  await expect(page.getByRole('navigation', { name: '桌面主導航' })).toHaveCount(0)
})
